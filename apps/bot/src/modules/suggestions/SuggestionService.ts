import { prisma, Prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type Guild,
  type Message,
  type TextChannel,
  type User,
} from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

interface SuggestionRow {
  id: string;
  guildId: string;
  authorId: string;
  authorName: string | null;
  authorAvatarUrl: string | null;
  channelId: string;
  messageId: string;
  title: string;
  description: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  upvotes: number;
  downvotes: number;
  decidedById: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function statusLabel(status: SuggestionRow["status"]): string {
  if (status === "APPROVED") return "Aprobada";
  if (status === "REJECTED") return "Rechazada";
  return "Pendiente";
}

function embedColor(status: SuggestionRow["status"]): number {
  if (status === "APPROVED") return SUCCESS_COLOR;
  if (status === "REJECTED") return DANGER_COLOR;
  return EMBED_COLOR;
}

export class SuggestionService {
  buildEmbed(suggestion: SuggestionRow): EmbedBuilder {
    const descriptionParts = [
      suggestion.description || "(sin descripcion)",
      "",
      `Votos: ${suggestion.upvotes} a favor / ${suggestion.downvotes} en contra`,
    ];
    const embed = new EmbedBuilder()
      .setColor(embedColor(suggestion.status))
      .setAuthor({
        name: suggestion.authorName
          ? `Sugerencia de ${suggestion.authorName}`
          : "Sugerencia de la comunidad",
        iconURL: suggestion.authorAvatarUrl ?? undefined,
      })
      .setTitle(suggestion.title)
      .setDescription(descriptionParts.join("\n"))
      .addFields({ name: "Estado", value: statusLabel(suggestion.status) });
    if (suggestion.status !== "PENDING" && suggestion.decidedAt) {
      embed.setFooter({
        text: `${statusLabel(suggestion.status)} · ${suggestion.decidedAt.toLocaleString("es")}`,
      });
    }
    return embed;
  }

  private buildRows(
    suggestion: SuggestionRow,
  ): Array<ActionRowBuilder<ButtonBuilder>> {
    const decided = suggestion.status !== "PENDING";
    const voteRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`sugerencia-vote:up:${suggestion.id}`)
        .setLabel(`A favor (${suggestion.upvotes})`)
        .setEmoji("👍")
        .setStyle(ButtonStyle.Success)
        .setDisabled(decided),
      new ButtonBuilder()
        .setCustomId(`sugerencia-vote:down:${suggestion.id}`)
        .setLabel(`En contra (${suggestion.downvotes})`)
        .setEmoji("👎")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(decided),
    );
    const decideRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`sugerencia-approve:${suggestion.id}`)
        .setLabel("Aprobar")
        .setStyle(ButtonStyle.Success)
        .setDisabled(decided),
      new ButtonBuilder()
        .setCustomId(`sugerencia-reject:${suggestion.id}`)
        .setLabel("Rechazar")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(decided),
    );
    return [voteRow, decideRow];
  }

  async create(
    guild: Guild,
    channel: TextChannel,
    author: User,
    title: string,
    description: string,
  ): Promise<Message> {
    const suggestion = await prisma.suggestion.create({
      data: {
        guildId: guild.id,
        authorId: author.id,
        authorName: author.displayName,
        authorAvatarUrl: author.displayAvatarURL(),
        channelId: channel.id,
        messageId: "pending",
        title,
        description,
      },
    });
    const embed = this.buildEmbed(suggestion);
    const message = await channel.send({
      embeds: [embed],
      components: this.buildRows(suggestion),
    });
    await prisma.suggestion.update({
      where: { id: suggestion.id },
      data: { messageId: message.id },
    });
    return message;
  }

  private async fetchMessage(
    suggestion: SuggestionRow,
  ): Promise<Message | null> {
    const channel = await getClient().channels.fetch(suggestion.channelId);
    if (!channel?.isTextBased()) return null;
    return channel.messages.fetch(suggestion.messageId).catch(() => null);
  }

  async refreshEmbed(suggestion: SuggestionRow): Promise<void> {
    const message = await this.fetchMessage(suggestion);
    if (!message) return;
    await message.edit({
      embeds: [this.buildEmbed(suggestion)],
      components: this.buildRows(suggestion),
    });
  }

  async vote(
    suggestionId: string,
    userId: string,
    value: "UP" | "DOWN",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (!suggestion) {
      return { ok: false, message: "Esa sugerencia ya no existe." };
    }
    if (suggestion.status !== "PENDING") {
      return { ok: false, message: "Esa sugerencia ya fue decidida." };
    }
    if (suggestion.authorId === userId) {
      return { ok: false, message: "No puedes votar tu propia sugerencia." };
    }

    const existing = await prisma.suggestionVote.findUnique({
      where: { suggestionId_userId: { suggestionId, userId } },
    });

    if (existing && existing.value === value) {
      await prisma.$transaction([
        prisma.suggestionVote.delete({ where: { id: existing.id } }),
        prisma.suggestion.update({
          where: { id: suggestionId },
          data: {
            [existing.value === "UP" ? "upvotes" : "downvotes"]: {
              decrement: 1,
            },
          },
        }),
      ]);
    } else if (existing) {
      await prisma.$transaction([
        prisma.suggestionVote.update({
          where: { id: existing.id },
          data: { value },
        }),
        prisma.suggestion.update({
          where: { id: suggestionId },
          data: {
            upvotes: { increment: value === "UP" ? 1 : -1 },
            downvotes: { increment: value === "DOWN" ? 1 : -1 },
          },
        }),
      ]);
    } else {
      try {
        await prisma.$transaction([
          prisma.suggestionVote.create({
            data: { suggestionId, userId, value },
          }),
          prisma.suggestion.update({
            where: { id: suggestionId },
            data: {
              [value === "UP" ? "upvotes" : "downvotes"]: {
                increment: 1,
              },
            },
          }),
        ]);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          const conflict = await prisma.suggestionVote.findUnique({
            where: { suggestionId_userId: { suggestionId, userId } },
          });
          if (conflict) {
            await prisma.$transaction([
              prisma.suggestionVote.delete({ where: { id: conflict.id } }),
              prisma.suggestion.update({
                where: { id: suggestionId },
                data: {
                  [conflict.value === "UP" ? "upvotes" : "downvotes"]: {
                    decrement: 1,
                  },
                },
              }),
            ]);
          }
        } else {
          throw err;
        }
      }
    }

    const updated = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (updated) {
      await this.refreshEmbed(updated);
    }
    return { ok: true, message: "Voto registrado." };
  }

  async decide(
    suggestionId: string,
    actorId: string,
    decision: "approve" | "reject",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (!suggestion) {
      return { ok: false, message: "Esa sugerencia ya no existe." };
    }
    if (suggestion.status !== "PENDING") {
      return { ok: false, message: "Esa sugerencia ya fue decidida." };
    }
    const status = decision === "approve" ? "APPROVED" : "REJECTED";
    const updated = await prisma.suggestion.update({
      where: { id: suggestionId },
      data: { status, decidedById: actorId, decidedAt: new Date() },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: suggestion.guildId,
          actorId,
          action:
            decision === "approve"
              ? "SUGGESTION_APPROVED"
              : "SUGGESTION_REJECTED",
          targetType: "SUGGESTION",
          targetId: suggestion.id,
        },
      })
      .catch(() => undefined);

    await this.refreshEmbed(updated);

    const author = await getClient()
      .users.fetch(suggestion.authorId)
      .catch(() => null);
    if (author) {
      await author
        .send(
          `Tu sugerencia "${suggestion.title}" fue ${decision === "approve" ? "aprobada" : "rechazada"}.`,
        )
        .catch(() => undefined);
    }

    return {
      ok: true,
      message: `Sugerencia ${decision === "approve" ? "aprobada" : "rechazada"}.`,
    };
  }

  async listForAuthor(
    guildId: string,
    authorId: string,
    page: number,
    pageSize = 5,
  ): Promise<{ items: SuggestionRow[]; total: number; page: number }> {
    const [items, total] = await Promise.all([
      prisma.suggestion.findMany({
        where: { guildId, authorId },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.suggestion.count({ where: { guildId, authorId } }),
    ]);
    return { items, total, page };
  }
}
