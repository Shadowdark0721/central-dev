import { prisma } from "@central-dev/db";
import type {
  EconomyCurrency,
  EconomyTransactionType,
  GiveawayPrizeType,
  GuildGiveaway,
  GuildGiveawayEntry,
} from "@central-dev/db";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";
import type { EconomyService } from "../economy/EconomyService.js";

export const GIVEAWAY_EMOJI = "\u{1F389}";
export const GIVEAWAY_REACTION_EMOJI = "\u{1F389}";

export function isGiveawayEmoji(emoji: string | null | undefined): boolean {
  return emoji === "\u{1F389}" || emoji === "\u2705";
}

interface CreateGiveawayInput {
  channelId: string;
  prizeType: GiveawayPrizeType;
  prizeValue?: number;
  prizeRoleId?: string;
  winners?: number;
  durationMs: number;
  requiredRoleId?: string;
  minLevel?: number;
}

export class GiveawayService {
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(private readonly economyService: EconomyService) {}

  start(): void {
    if (this.sweepTimer) {
      return;
    }
    this.sweepTimer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de sorteos"),
      );
    }, 30_000);
  }

  async create(
    guildId: string,
    input: CreateGiveawayInput,
  ): Promise<{ ok: boolean; giveaway?: GuildGiveaway; error?: string }> {
    if (input.durationMs < 60_000) {
      return { ok: false, error: "La duracion minima es 1 minuto." };
    }
    if (input.prizeType === "COINS" || input.prizeType === "GEMS") {
      if (!input.prizeValue || input.prizeValue <= 0) {
        return { ok: false, error: "El premio debe ser mayor a 0." };
      }
    } else if (!input.prizeRoleId) {
      return { ok: false, error: "Indica un rol de premio." };
    }
    if (input.minLevel !== undefined && input.minLevel < 1) {
      return { ok: false, error: "El nivel minimo debe ser mayor a 0." };
    }
    const endsAt = new Date(Date.now() + input.durationMs);
    const giveaway = await prisma.guildGiveaway.create({
      data: {
        guildId,
        channelId: input.channelId,
        prizeType: input.prizeType,
        prizeValue: input.prizeValue ?? null,
        prizeRoleId: input.prizeRoleId ?? null,
        winners: input.winners ?? 1,
        requiredRoleId: input.requiredRoleId ?? null,
        minLevel: input.minLevel ?? null,
        endsAt,
      },
    });
    const published = await this.publish(giveaway).catch((err) => {
      logger.error(err, "Fallo publicando el sorteo");
      return false;
    });
    if (!published) {
      await prisma.guildGiveaway
        .delete({ where: { id: giveaway.id } })
        .catch(() => undefined);
      return { ok: false, error: "No se pudo publicar el sorteo." };
    }
    return { ok: true, giveaway };
  }

  async publish(giveaway: GuildGiveaway): Promise<boolean> {
    const channel = await getClient()
      .channels.fetch(giveaway.channelId)
      .catch(() => null);
    if (!channel) {
      return false;
    }
    if (!channel.isTextBased()) {
      return false;
    }
    const prizeLabel = this.prizeLabel(giveaway);
    const endsLabel = new Date(giveaway.endsAt).toLocaleString("es-AR");
    const sendable = channel as unknown as {
      send: (payload: unknown) => Promise<{ id: string; react: (emoji: string) => Promise<unknown> }>;
    };
    const message = await sendable.send({
      embeds: [
        {
          title: "Sorteo abierto",
          description:
            `${prizeLabel}` +
            `\nGanadores: ${giveaway.winners}` +
            `\nTermina: ${endsLabel}` +
            `\nReacciona con ${GIVEAWAY_EMOJI} para participar.` +
            (giveaway.requiredRoleId || giveaway.minLevel
              ? `\nRequisitos: ${[
                  giveaway.requiredRoleId ? `<@&${giveaway.requiredRoleId}>` : null,
                  giveaway.minLevel ? `nivel ${giveaway.minLevel}+` : null,
                ]
                  .filter(Boolean)
                  .join(" y ")}`
              : ""),
          color: 0x6c5ce7,
        },
      ],
    });
    await message.react(GIVEAWAY_EMOJI).catch(() => undefined);
    await prisma.guildGiveaway
      .update({ where: { id: giveaway.id }, data: { messageId: message.id } })
      .catch(() => undefined);
    return true;
  }

  prizeLabel(giveaway: GuildGiveaway, configName = "monedas"): string {
    if (giveaway.prizeType === "COINS") {
      return `${giveaway.prizeValue} ${configName}`;
    }
    if (giveaway.prizeType === "GEMS") {
      return `${giveaway.prizeValue} gemas`;
    }
    return `<@&${giveaway.prizeRoleId}>`;
  }

  async join(
    guildId: string,
    giveawayId: string,
    userId: string,
  ): Promise<{ ok: boolean; error?: string; entry?: GuildGiveawayEntry }> {
    const giveaway = await prisma.guildGiveaway.findFirst({
      where: { id: giveawayId, guildId, status: "ACTIVE" },
    });
    if (!giveaway) {
      return { ok: false, error: "El sorteo ya no esta activo." };
    }
    if (new Date(giveaway.endsAt).getTime() < Date.now()) {
      return { ok: false, error: "El sorteo ya termino." };
    }
    if (giveaway.requiredRoleId) {
      const client = getClient();
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const member = guild
        ? await guild.members.fetch(userId).catch(() => null)
        : null;
      if (!member || !member.roles.cache.has(giveaway.requiredRoleId)) {
        return {
          ok: false,
          error: "Necesitas el rol requerido para participar en este sorteo.",
        };
      }
    }
    if (giveaway.minLevel && giveaway.minLevel > 1) {
      const stats = await prisma.memberStats
        .findUnique({
          where: { guildId_userId: { guildId, userId } },
        })
        .catch(() => null);
      const level = stats?.level ?? 1;
      if (level < giveaway.minLevel) {
        return {
          ok: false,
          error: `Necesitas nivel ${giveaway.minLevel}+ para participar en este sorteo.`,
        };
      }
    }
    const entry = await prisma.guildGiveawayEntry.upsert({
      where: {
        giveawayId_userId: { giveawayId, userId },
      },
      create: { giveawayId, userId },
      update: {},
    });
    return { ok: true, entry };
  }

  async onReactionAdd(
    reaction: { message: { id: string }; emoji: { name?: string | null } },
    user: { id: string; bot: boolean },
  ): Promise<void> {
    if (user.bot) {
      return;
    }
    if (!isGiveawayEmoji(reaction.emoji.name)) {
      return;
    }
    const giveaway = await prisma.guildGiveaway.findFirst({
      where: {
        messageId: reaction.message.id,
        status: "ACTIVE",
      },
    });
    if (!giveaway) {
      return;
    }
    await this.join(giveaway.guildId, giveaway.id, user.id).catch((err) =>
      logger.error(err, "Fallo uniendo al sorteo por reaccion"),
    );
  }

  async cancel(
    guildId: string,
    giveawayId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const updated = await prisma.guildGiveaway.updateMany({
      where: { id: giveawayId, guildId, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });
    if (updated.count === 0) {
      return { ok: false, error: "No encontre el sorteo activo." };
    }
    return { ok: true };
  }

  async reroll(
    guildId: string,
    giveawayId: string,
  ): Promise<{ ok: boolean; error?: string; winners?: string[] }> {
    const giveaway = await prisma.guildGiveaway.findFirst({
      where: { id: giveawayId, guildId },
      include: { entries: true },
    });
    if (!giveaway || giveaway.status !== "DRAWN") {
      return { ok: false, error: "Solo se puede rerroll de un sorteo sorteado." };
    }
    const winners = await this.drawWinners(giveaway);
    if (winners.length > 0) {
      await this.payWinners(giveaway, winners).catch((err) =>
        logger.error(err, "Fallo pagando premios del reroll"),
      );
    }
    await this.announceWinners(giveaway, winners).catch(() => undefined);
    return { ok: true, winners };
  }

  private async drawWinners(
    giveaway: GuildGiveaway & { entries: GuildGiveawayEntry[] },
  ): Promise<string[]> {
    const pool = giveaway.entries.map((entry) => entry.userId);
    if (pool.length === 0) {
      return [];
    }
    const count = Math.min(giveaway.winners, pool.length);
    const picked: string[] = [];
    const copy = [...pool];
    while (picked.length < count && copy.length > 0) {
      const index = Math.floor(Math.random() * copy.length);
      picked.push(copy.splice(index, 1)[0]);
    }
    return picked;
  }

  async sweep(): Promise<{ drawn: number; winners: string[] }> {
    const due = await prisma.guildGiveaway.findMany({
      where: { status: "ACTIVE", endsAt: { lte: new Date() } },
      include: { entries: true },
    });
    const winners: string[] = [];
    for (const giveaway of due) {
      const picked = await this.drawWinners(giveaway);
      await prisma.guildGiveaway.update({
        where: { id: giveaway.id },
        data: { status: "DRAWN" },
      });
      if (picked.length === 0) {
        continue;
      }
      winners.push(...picked);
      await this.payWinners(giveaway, picked).catch((err) =>
        logger.error(err, "Fallo pagando premios del sorteo"),
      );
      await this.announceWinners(giveaway, picked).catch(() => undefined);
    }
    return { drawn: due.length, winners };
  }

  private async payWinners(
    giveaway: GuildGiveaway,
    winners: string[],
  ): Promise<void> {
    if (giveaway.prizeType === "ROLE") {
      const roleId = giveaway.prizeRoleId!;
      for (const userId of winners) {
        await this.assignRole(giveaway.guildId, userId, roleId).catch((err) =>
          logger.error(err, "Fallo asignando rol de premio"),
        );
      }
      return;
    }
    const type = "GIVEAWAY_PRIZE" as EconomyTransactionType;
    const currency: EconomyCurrency =
      giveaway.prizeType === "GEMS" ? "GEMS" : "COINS";
    const amount = giveaway.prizeValue ?? 0;
    for (const userId of winners) {
      await this.economyService.grant(
        giveaway.guildId,
        userId,
        amount,
        currency,
        type,
        { giveawayId: giveaway.id },
      );
    }
  }

  private async assignRole(
    guildId: string,
    userId: string,
    roleId: string,
  ): Promise<void> {
    const guild = await getClient().guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return;
    }
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      return;
    }
    await member.roles.add(roleId);
  }

  private async announceWinners(
    giveaway: GuildGiveaway,
    winners: string[],
  ): Promise<void> {
    const channel = await getClient()
      .channels.fetch(giveaway.channelId)
      .catch(() => null);
    if (!channel) {
      return;
    }
    if (!channel.isTextBased()) {
      return;
    }
    const mentions =
      winners.length > 0
        ? winners.map((id) => `<@${id}>`).join(", ")
        : "Nadie participo.";
    const prizeLabel = this.prizeLabel(giveaway);
    const sendable = channel as unknown as {
      send: (payload: unknown) => Promise<unknown>;
    };
    await sendable.send({
      content: `Sorteo cerrado. Ganadores: ${mentions} por ${prizeLabel}.`,
    });
  }

  async list(
    guildId: string,
  ): Promise<(GuildGiveaway & { entries: GuildGiveawayEntry[] })[]> {
    return prisma.guildGiveaway.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      include: { entries: true },
    });
  }

  async detail(
    guildId: string,
    giveawayId: string,
  ): Promise<GuildGiveaway | null> {
    return prisma.guildGiveaway.findFirst({
      where: { id: giveawayId, guildId },
      include: { entries: true },
    });
  }
}