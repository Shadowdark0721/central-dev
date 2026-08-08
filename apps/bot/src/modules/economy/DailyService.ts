import { prisma } from "@central-dev/db";
import { config } from "../../env.js";
import type { EconomyService } from "./EconomyService.js";

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export class DailyService {
  constructor(private readonly economyService: EconomyService) {}

  async claim(
    guildId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string; reward?: number; streak?: number; balance?: number }> {
    const config = await this.economyService.getConfig(guildId);
    const user = await this.economyService.ensureUser(guildId, userId);

    const today = startOfDay(new Date());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (user.lastDailyAt) {
      const lastDay = startOfDay(user.lastDailyAt);
      if (lastDay.getTime() === today.getTime()) {
        return { ok: false, message: "Ya reclamaste tu daily hoy. Vuelve manana." };
      }
    }

    let streak = 1;
    if (user.lastDailyAt) {
      const lastDay = startOfDay(user.lastDailyAt);
      streak =
        lastDay.getTime() === yesterday.getTime() ? user.dailyStreak + 1 : 1;
    }
    const reward = config.dailyCoins + (streak - 1) * config.dailyStreakBonus;
    const now = new Date();

    const guarded = await prisma.economyUser.updateMany({
      where: {
        guildId,
        userId,
        lastDailyAt: user.lastDailyAt,
      },
      data: { dailyStreak: streak, lastDailyAt: now },
    });
    if (guarded.count === 0) {
      return { ok: false, message: "Ya reclamaste tu daily hoy. Vuelve manana." };
    }

    try {
      const result = await this.economyService.credit(
        guildId,
        userId,
        reward,
        "DAILY",
        { streak },
      );
      await this.checkAchievements(guildId, userId);
      return {
        ok: true,
        message: `Daily reclamado: +${reward} ${config.currencyName}.`,
        reward,
        streak,
        balance: result.balance,
      };
    } catch (err) {
      await prisma.economyUser
        .updateMany({
          where: { guildId, userId, lastDailyAt: now },
          data: { lastDailyAt: user.lastDailyAt, dailyStreak: user.dailyStreak },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  private async checkAchievements(guildId: string, userId: string): Promise<void> {
    if (!config.retentionEnabled) {
      return;
    }
    const { achievementService } = await import("../../services.js");
    await achievementService.checkUnlocks(guildId, userId).catch(() => undefined);
  }
}
