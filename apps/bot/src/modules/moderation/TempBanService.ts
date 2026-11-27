import { prisma } from "@central-dev/db";
import type { Guild } from "discord.js";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

const TICK_MS = 60_000;
const RECONCILE_LIMIT = 300;
const END_ACTION = "MOD_TEMP_BAN_END";

export type TempBanEntry = {
  guildId: string;
  userId: string;
  actorId: string;
  reason: string;
  expiresAt: number;
  createdAt: number;
};

type BanDetails = {
  durationMinutes?: number | null;
  expiresAt?: string | null;
  reason?: string | null;
};

export class TempBanService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private pending = new Map<string, TempBanEntry>();

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  start(): void {
    if (this.timer) {
      return;
    }
    void this.reconcile().catch((err) =>
      logger.error(err, "Fallo el reconcile de bans temporales"),
    );
    this.timer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de bans temporales"),
      );
    }, TICK_MS);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  schedule(entry: TempBanEntry): void {
    this.pending.set(this.key(entry.guildId, entry.userId), entry);
  }

  cancel(guildId: string, userId: string): void {
    this.pending.delete(this.key(guildId, userId));
  }

  list(guildId: string): TempBanEntry[] {
    return [...this.pending.values()]
      .filter((entry) => entry.guildId === guildId)
      .sort((a, b) => a.expiresAt - b.expiresAt);
  }

  private async reconcile(): Promise<void> {
    const rows = await prisma.auditLog.findMany({
      where: { action: { in: ["MOD_BAN", END_ACTION] } },
      orderBy: { createdAt: "desc" },
      take: RECONCILE_LIMIT,
      select: {
        action: true,
        guildId: true,
        actorId: true,
        targetId: true,
        details: true,
        createdAt: true,
      },
    });
    const endedAt = new Map<string, number>();
    for (const row of rows) {
      if (row.action !== END_ACTION || !row.guildId || !row.targetId) {
        continue;
      }
      const key = this.key(row.guildId, row.targetId);
      const at = row.createdAt.getTime();
      if ((endedAt.get(key) ?? 0) < at) {
        endedAt.set(key, at);
      }
    }
    for (const row of rows) {
      if (row.action !== "MOD_BAN" || !row.guildId || !row.targetId) {
        continue;
      }
      const details = (row.details ?? {}) as unknown as BanDetails;
      if (!details.durationMinutes || !details.expiresAt) {
        continue;
      }
      const key = this.key(row.guildId, row.targetId);
      const startedAt = row.createdAt.getTime();
      if ((endedAt.get(key) ?? 0) >= startedAt) {
        continue;
      }
      if (this.pending.has(key)) {
        continue;
      }
      this.pending.set(key, {
        guildId: row.guildId,
        userId: row.targetId,
        actorId: row.actorId ?? "desconocido",
        reason: details.reason ?? "Sin razon",
        expiresAt: new Date(details.expiresAt).getTime(),
        createdAt: startedAt,
      });
    }
    if (this.pending.size > 0) {
      logger.info(
        { count: this.pending.size },
        "Bans temporales pendientes restaurados",
      );
    }
  }

  private async sweep(): Promise<void> {
    const now = Date.now();
    for (const entry of [...this.pending.values()]) {
      if (entry.expiresAt > now) {
        continue;
      }
      await this.lift(entry);
    }
  }

  private async lift(entry: TempBanEntry): Promise<void> {
    this.pending.delete(this.key(entry.guildId, entry.userId));
    const newer = await prisma.auditLog
      .findFirst({
        where: {
          guildId: entry.guildId,
          targetId: entry.userId,
          action: "MOD_BAN",
          createdAt: { gt: new Date(entry.createdAt) },
        },
        select: { id: true },
      })
      .catch(() => null);
    if (newer) {
      return;
    }
    let guild: Guild | null = null;
    try {
      guild = await getClient().guilds.fetch(entry.guildId);
    } catch (err) {
      logger.warn(
        { err, guildId: entry.guildId },
        "No pude buscar el guild para levantar el ban temporal",
      );
      return;
    }
    let lifted = false;
    try {
      await guild.members.unban(
        entry.userId,
        `Ban temporal vencido: ${entry.reason}`,
      );
      lifted = true;
    } catch {
      lifted = false;
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: entry.guildId,
          actorId: entry.actorId,
          action: END_ACTION,
          targetType: "USER",
          targetId: entry.userId,
          details: {
            lifted,
            reason: entry.reason,
            expiresAt: new Date(entry.expiresAt).toISOString(),
          },
        },
      })
      .catch(() => undefined);
    logger.info(
      { guildId: entry.guildId, userId: entry.userId, lifted },
      "Ban temporal procesado",
    );
  }
}

export const tempBanService = new TempBanService();
