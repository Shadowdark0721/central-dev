import { prisma } from "@central-dev/db";
import type { EconomyService } from "./EconomyService.js";

export type LeaderboardPeriod = "WEEKLY" | "MONTHLY";
export type LeaderboardBy = "wallet" | "gems" | "netWorth";

const PERIOD_MS: Record<LeaderboardPeriod, number> = {
  WEEKLY: 7 * 24 * 3600 * 1000,
  MONTHLY: 30 * 24 * 3600 * 1000,
};

export class LeaderboardService {
  constructor(private readonly economy: EconomyService) {}

  async top(
    guildId: string,
    period: LeaderboardPeriod = "WEEKLY",
    by: LeaderboardBy = "wallet",
    limit = 10,
  ): Promise<{ userId: string; total: number }[]> {
    const since = new Date(Date.now() - PERIOD_MS[period]);
    const active = await prisma.economyTransaction.findMany({
      where: { guildId, createdAt: { gte: since } },
      select: { userId: true },
      distinct: ["userId"],
    });
    const activeIds = new Set(
      active.map((entry) => entry.userId).filter((id): id is string => Boolean(id)),
    );
    const all = await this.economy.getLeaderboard(guildId, by, limit * 3);
    return all.filter((entry) => activeIds.has(entry.userId)).slice(0, limit);
  }
}
