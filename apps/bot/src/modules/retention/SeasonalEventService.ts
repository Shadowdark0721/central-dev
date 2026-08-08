import { prisma } from "@central-dev/db";
import type { GuildSeasonalEvent } from "@central-dev/db";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";
import type { LeaderboardService } from "../economy/LeaderboardService.js";

export class SeasonalEventService {
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(private readonly leaderboardService: LeaderboardService) {}

  start(): void {
    if (this.sweepTimer) {
      return;
    }
    this.sweepTimer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de eventos"),
      );
    }, 60_000);
  }

  async create(
    guildId: string,
    input: {
      name: string;
      startsAt: Date;
      endsAt: Date;
      rewardRoleId?: string;
      leaderboardPeriod?: "WEEKLY" | "MONTHLY";
      maxPosition?: number;
    },
  ): Promise<GuildSeasonalEvent> {
    if (input.endsAt.getTime() <= input.startsAt.getTime()) {
      throw new Error("La fecha de fin debe ser posterior al inicio.");
    }
    return prisma.guildSeasonalEvent.create({
      data: {
        guildId,
        name: input.name,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        rewardRoleId: input.rewardRoleId ?? null,
        leaderboardPeriod: input.leaderboardPeriod ?? "WEEKLY",
        maxPosition: input.maxPosition ?? 10,
      },
    });
  }

  async list(guildId: string): Promise<GuildSeasonalEvent[]> {
    return prisma.guildSeasonalEvent.findMany({
      where: { guildId },
      orderBy: { startsAt: "desc" },
    });
  }

  async cancel(
    guildId: string,
    eventId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const updated = await prisma.guildSeasonalEvent.updateMany({
      where: { id: eventId, guildId, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });
    if (updated.count === 0) {
      return { ok: false, error: "No encontre el evento activo." };
    }
    return { ok: true };
  }

  async sweep(): Promise<{ finished: number; winners: number }> {
    const due = await prisma.guildSeasonalEvent.findMany({
      where: { status: "ACTIVE", endsAt: { lte: new Date() } },
    });
    let winners = 0;
    for (const event of due) {
      await prisma.guildSeasonalEvent.update({
        where: { id: event.id },
        data: { status: "FINISHED" },
      });
      if (!event.rewardRoleId) {
        continue;
      }
      const period = event.leaderboardPeriod === "MONTHLY" ? "MONTHLY" : "WEEKLY";
      const top = await this.leaderboardService.top(
        event.guildId,
        period,
        "wallet",
        event.maxPosition,
      );
      for (const entry of top) {
        await this.assignRole(
          event.guildId,
          entry.userId,
          event.rewardRoleId,
        ).catch((err) =>
          logger.error(err, "Fallo asignando rol de evento"),
        );
        winners += 1;
      }
      await prisma.auditLog
        .create({
          data: {
            guildId: event.guildId,
            action: "SEASONAL_EVENT_FINISHED",
            targetType: "SEASONAL_EVENT",
            targetId: event.id,
            details: { name: event.name, winners: top.length },
          },
        })
        .catch(() => undefined);
    }
    return { finished: due.length, winners };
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
}
