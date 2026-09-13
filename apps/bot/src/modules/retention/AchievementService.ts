import { prisma } from "@central-dev/db";
import type {
  Achievement,
  AchievementUnlock,
  EconomyUser,
  MemberStats,
} from "@central-dev/db";
import { ACHIEVEMENT_CATALOG } from "@central-dev/shared";
import type { EconomyService } from "../economy/EconomyService.js";
import { communityFeedService } from "../community/feed.js";

export interface AchievementCheckContext {
  memberStats: MemberStats | null;
  economyUser: EconomyUser | null;
  gamesPlayed: number;
  gamesWon: number;
  workCount: number;
  dailyClaims: number;
}

export class AchievementService {
  constructor(private readonly economyService: EconomyService) {}

  async seed(guildId: string): Promise<{ created: number }> {
    let created = 0;
    for (const definition of ACHIEVEMENT_CATALOG) {
      const existing = await prisma.achievement.findFirst({
        where: { guildId, key: definition.key },
      });
      if (existing) {
        continue;
      }
      await prisma.achievement.create({
        data: {
          guildId,
          key: definition.key,
          name: definition.name,
          description: definition.description,
          emoji: definition.emoji,
          rewardCoins: definition.rewardCoins,
          rewardGems: definition.rewardGems,
        },
      });
      created += 1;
    }
    return { created };
  }

  async list(guildId: string): Promise<Achievement[]> {
    return prisma.achievement.findMany({
      where: { guildId },
      orderBy: { createdAt: "asc" },
    });
  }

  async listWithUserState(
    guildId: string,
    userId: string,
  ): Promise<
    (Achievement & { unlocked: boolean; unlockedAt: Date | null })[]
  > {
    const catalog = await this.list(guildId);
    const unlocks = await prisma.achievementUnlock.findMany({
      where: { guildId, userId },
    });
    const unlockMap = new Map(
      unlocks.map((row) => [row.achievementId, row.unlockedAt]),
    );
    return catalog.map((achievement) => ({
      ...achievement,
      unlocked: unlockMap.has(achievement.id),
      unlockedAt: unlockMap.get(achievement.id) ?? null,
    }));
  }

  async buildContext(guildId: string, userId: string): Promise<AchievementCheckContext> {
    const [memberStats, economyUser, gamesPlayed, gamesWon, workCount, dailyClaims] =
      await Promise.all([
        prisma.memberStats.findUnique({
          where: { guildId_userId: { guildId, userId } },
        }),
        prisma.economyUser.findUnique({
          where: { guildId_userId: { guildId, userId } },
        }),
        prisma.gameRecord.count({ where: { guildId, userId } }),
        prisma.gameRecord.count({ where: { guildId, userId, net: { gt: 0 } } }),
        prisma.economyTransaction.count({
          where: { guildId, userId, type: "WORK" },
        }),
        prisma.economyTransaction.count({
          where: { guildId, userId, type: "DAILY" },
        }),
      ]);
    return { memberStats, economyUser, gamesPlayed, gamesWon, workCount, dailyClaims };
  }

  private conditionMet(
    key: string,
    ctx: AchievementCheckContext,
  ): boolean {
    switch (key) {
      case "first_message":
        return (ctx.memberStats?.totalMessages ?? 0) >= 1;
      case "messages_100":
        return (ctx.memberStats?.totalMessages ?? 0) >= 100;
      case "messages_1000":
        return (ctx.memberStats?.totalMessages ?? 0) >= 1000;
      case "streak_7":
        return (ctx.memberStats?.longestStreak ?? 0) >= 7;
      case "streak_30":
        return (ctx.memberStats?.longestStreak ?? 0) >= 30;
      case "game_10":
        return ctx.gamesPlayed >= 10;
      case "game_win_10":
        return ctx.gamesWon >= 10;
      case "work_10":
        return ctx.workCount >= 10;
      case "daily_claim_5":
        return ctx.dailyClaims >= 5;
      case "rich_500k":
        return (ctx.economyUser?.wallet ?? 0) >= 500_000;
      default:
        return false;
    }
  }

  async checkUnlocks(
    guildId: string,
    userId: string,
  ): Promise<AchievementUnlock[]> {
    await this.seed(guildId);
    const catalog = await this.list(guildId);
    const ctx = await this.buildContext(guildId, userId);
    const unlocked = await prisma.achievementUnlock.findMany({
      where: { guildId, userId },
      select: { achievementId: true },
    });
    const unlockedSet = new Set(unlocked.map((row) => row.achievementId));
    const fresh: AchievementUnlock[] = [];
    for (const achievement of catalog) {
      if (unlockedSet.has(achievement.id)) {
        continue;
      }
      if (!this.conditionMet(achievement.key, ctx)) {
        continue;
      }
      const row = await prisma.achievementUnlock.create({
        data: { guildId, userId, achievementId: achievement.id },
      });
      fresh.push(row);
      if (achievement.rewardCoins > 0) {
        await this.economyService
          .credit(guildId, userId, achievement.rewardCoins, "ACHIEVEMENT_REWARD", {
            achievementId: achievement.id,
          })
          .catch(() => undefined);
      }
      if (achievement.rewardGems > 0) {
        await this.economyService
          .grant(guildId, userId, achievement.rewardGems, "GEMS", "ACHIEVEMENT_REWARD", {
            achievementId: achievement.id,
          })
          .catch(() => undefined);
      }
      await communityFeedService
        .achievement(guildId, userId, {
          name: achievement.name,
          description: achievement.description,
          rewardCoins: achievement.rewardCoins,
          rewardGems: achievement.rewardGems,
        })
        .catch(() => undefined);
    }
    return fresh;
  }

  async profile(
    guildId: string,
    userId: string,
  ): Promise<{
    total: number;
    unlocked: number;
    achievements: (Achievement & { unlocked: boolean; unlockedAt: Date | null })[];
  }> {
    const achievements = await this.listWithUserState(guildId, userId);
    const unlockedCount = achievements.filter((item) => item.unlocked).length;
    return {
      total: achievements.length,
      unlocked: unlockedCount,
      achievements,
    };
  }
}