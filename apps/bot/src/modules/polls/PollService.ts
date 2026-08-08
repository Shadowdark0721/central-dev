import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type ButtonInteraction,
  type Guild,
  type TextChannel,
} from "discord.js";
import type { Poll } from "@central-dev/db";
import { EMBED_COLOR } from "@central-dev/shared";
import { logger } from "../../logger.js";

const LETTERS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];

interface CreatePollInput {
  channelId: string;
  question: string;
  options: string[];
  durationMinutes: number;
  createdById: string;
}

export class PollService {
  private sweepTimer: NodeJS.Timeout | null = null;

  start(): void {
    if (this.sweepTimer) {
      return;
    }
    this.sweepTimer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de encuestas"),
      );
    }, 30_000);
  }

  private buildButtons(pollId: string, optionCount: number) {
    const buttons = LETTERS.slice(0, optionCount).map((label, index) =>
      new ButtonBuilder()
        .setCustomId(`poll-vote:${pollId}:${index}`)
        .setLabel(label)
        .setStyle(ButtonStyle.Secondary),
    );
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let index = 0; index < buttons.length; index += 5) {
      rows.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          ...buttons.slice(index, index + 5),
        ),
      );
    }
    return rows;
  }

  async create(
    guild: Guild,
    input: CreatePollInput,
  ): Promise<{ ok: boolean; error?: string; poll?: Poll }> {
    const options = input.options
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (options.length < 2) {
      return { ok: false, error: "La encuesta necesita al menos 2 opciones." };
    }
    if (input.durationMinutes < 1 || input.durationMinutes > 10080) {
      return {
        ok: false,
        error: "La duracion debe estar entre 1 minuto y 7 dias.",
      };
    }
    const channel = await guild.channels
      .fetch(input.channelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return { ok: false, error: "No encontre ese canal." };
    }
    const endsAt = new Date(Date.now() + input.durationMinutes * 60_000);
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(input.question)
      .setDescription(
        options.map((option, index) => `${LETTERS[index]} - ${option}`).join("\n"),
      )
      .addFields(
        { name: "Cierra", value: endsAt.toLocaleString("es-AR"), inline: true },
        { name: "Creada por", value: `<@${input.createdById}>`, inline: true },
      );
    const sendable = channel as unknown as {
      send: (payload: unknown) => Promise<{ id: string; edit: (payload: unknown) => Promise<unknown> }>;
    };
    const message = await sendable.send({
      embeds: [embed],
      components: this.buildButtons("placeholder", options.length),
    });
    const poll = await prisma.poll.create({
      data: {
        guildId: guild.id,
        channelId: input.channelId,
        messageId: message.id,
        question: input.question,
        options,
        endsAt,
        createdById: input.createdById,
        status: "ACTIVE",
      },
    });
    await message
      .edit({ components: this.buildButtons(poll.id, options.length) })
      .catch(() => undefined);
    return { ok: true, poll };
  }

  async vote(
    pollId: string,
    userId: string,
    choiceIndex: number,
  ): Promise<{ ok: boolean; message: string }> {
    const poll = await prisma.poll.findFirst({
      where: { id: pollId, status: "ACTIVE" },
    });
    if (!poll) {
      return { ok: false, message: "La encuesta ya cerro." };
    }
    const options = poll.options as string[];
    if (choiceIndex < 0 || choiceIndex >= options.length) {
      return { ok: false, message: "Opcion invalida." };
    }
    if (new Date(poll.endsAt).getTime() < Date.now()) {
      return { ok: false, message: "La encuesta ya termino." };
    }
    let fresh = false;
    try {
      await prisma.pollVote.upsert({
        where: { pollId_userId: { pollId, userId } },
        update: { choiceIndex },
        create: { pollId, userId, choiceIndex },
      });
      fresh = true;
    } catch {
      fresh = false;
    }
    if (!fresh) {
      return { ok: false, message: "Ya votaste." };
    }
    return { ok: true, message: "Voto registrado." };
  }

  async onButton(interaction: ButtonInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const [, pollId, rawIndex] = interaction.customId.split(":");
    if (!pollId || rawIndex === undefined) {
      return;
    }
    await interaction.deferReply({ flags: "Ephemeral" });
    const result = await this.vote(
      pollId,
      interaction.member.user.id,
      Number(rawIndex),
    );
    await interaction.editReply({ content: result.message });
  }

  private async closePoll(poll: Poll): Promise<void> {
    await prisma.poll
      .update({ where: { id: poll.id }, data: { status: "CLOSED" } })
      .catch(() => undefined);
    const votes = await prisma.pollVote.findMany({
      where: { pollId: poll.id },
    });
    const options = poll.options as string[];
    const counts = options.map((_, index) => ({
      index,
      count: votes.filter((vote) => vote.choiceIndex === index).length,
    }));
    counts.sort((a, b) => b.count - a.count);
    const total = votes.length;
    const lines =
      total === 0
        ? "Nadie voto."
        : counts
            .map(
              (entry) =>
                `${LETTERS[entry.index]} - ${options[entry.index]} - ${entry.count} votos (${Math.round((entry.count / total) * 100)}%)`,
            )
            .join("\n");
    const channel = await (await import("../../clientStore.js"))
      .getClient()
      .channels.fetch(poll.channelId)
      .catch(() => null);
    if (channel?.isTextBased()) {
      const sendable = channel as unknown as {
        send: (payload: unknown) => Promise<unknown>;
      };
      await sendable
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(EMBED_COLOR)
              .setTitle(`Resultados: ${poll.question}`)
              .setDescription(lines),
          ],
        })
        .catch(() => undefined);
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: poll.guildId,
          actorId: poll.createdById,
          action: "POLL_CLOSED",
          targetType: "POLL",
          targetId: poll.id,
        },
      })
      .catch(() => undefined);
  }

  async sweep(): Promise<{ closed: number }> {
    const due = await prisma.poll.findMany({
      where: { status: "ACTIVE", endsAt: { lte: new Date() } },
    });
    for (const poll of due) {
      await this.closePoll(poll);
    }
    return { closed: due.length };
  }

  async list(guildId: string): Promise<Poll[]> {
    return prisma.poll.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      include: { votes: true },
    });
  }
}
