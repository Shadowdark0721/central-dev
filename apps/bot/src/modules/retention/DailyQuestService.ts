import { prisma } from "@central-dev/db";
import type {
  DailyQuestType,
  GuildDailyQuest,
} from "@central-dev/db";
import { QUEST_REWARD_CONFIG, type RetentionQuestType } from "@central-dev/shared";
import type { EconomyService } from "../economy/EconomyService.js";
import { communityFeedService } from "../community/feed.js";

const QUEST_TYPES: RetentionQuestType[] = [
  "MESSAGES",
  "GAMES_PLAYED",
  "GAMES_WON",
  "DAILY_CLAIM",
  "WORK",
];

const PERFECT_DAY_BONUS_COINS = 750;

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayBounds(): { start: Date; end: Date } {
  const [, month, rawDay] = dayKey(new Date()).split("-").map(Number);
  const start = new Date(new Date().getFullYear(), month - 1, rawDay);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

export class DailyQuestService {
  constructor(private readonly economyService: EconomyService) {}

  async ensureToday(guildId: string): Promise<GuildDailyQuest[]> {
    const today = dayKey(new Date());
    const existing = await prisma.guildDailyQuest.findMany({
      where: { guildId, date: today },
    });
    const existingTypes = new Set(existing.map((quest) => quest.type));
    const toCreate = QUEST_TYPES.filter((type) => !existingTypes.has(type));
    for (const type of toCreate) {
      const template = QUEST_REWARD_CONFIG.find((item) => item.type === type);
      if (!template) {
        continue;
      }
      await prisma.guildDailyQuest.create({
        data: {
          guildId,
          date: today,
          type,
          target: template.target,
          rewardCoins: template.rewardCoins,
          rewardGems: template.rewardGems,
        },
      });
    }
    return prisma.guildDailyQuest.findMany({
      where: { guildId, date: today },
      orderBy: { type: "asc" },
    });
  }

  async progressFor(
    guildId: string,
    userId: string,
  ): Promise<Record<DailyQuestType, number>> {
    const today = dayKey(new Date());
    const day = await prisma.memberActivityDay.findUnique({
      where: {
        guildId_userId_dayKey: { guildId, userId, dayKey: today },
      },
    });
    const [, month, rawDay] = today.split("-").map(Number);
    const dayStartDate = new Date(new Date().getFullYear(), month - 1, rawDay);
    const nextDay = new Date(dayStartDate);
    nextDay.setDate(nextDay.getDate() + 1);

    const played = await prisma.gameRecord.count({
      where: { guildId, userId, createdAt: { gte: dayStartDate, lt: nextDay } },
    });
    const won = await prisma.gameRecord.count({
      where: {
        guildId,
        userId,
        net: { gt: 0 },
        createdAt: { gte: dayStartDate, lt: nextDay },
      },
    });
    const dailyClaim = await prisma.economyTransaction.count({
      where: {
        guildId,
        userId,
        type: "DAILY",
        createdAt: { gte: dayStartDate, lt: nextDay },
      },
    });
    const work = await prisma.economyTransaction.count({
      where: {
        guildId,
        userId,
        type: "WORK",
        createdAt: { gte: dayStartDate, lt: nextDay },
      },
    });
    return {
      MESSAGES: day?.messageCount ?? 0,
      GAMES_PLAYED: played,
      GAMES_WON: won,
      DAILY_CLAIM: dailyClaim,
      WORK: work,
    };
  }

  async listWithProgress(
    guildId: string,
    userId: string,
  ): Promise<
    (GuildDailyQuest & {
      progress: number;
      claimed: boolean;
    })[]
  > {
    const quests = await this.ensureToday(guildId);
    const progress = await this.progressFor(guildId, userId);
    const claimed = await prisma.guildDailyQuestCompletion.findMany({
      where: {
        quest: { guildId, date: dayKey(new Date()) },
        userId,
      },
      select: { questId: true },
    });
    const claimedSet = new Set(claimed.map((row) => row.questId));
    return quests
      .map((quest) => ({
        ...quest,
        progress: progress[quest.type],
        claimed: claimedSet.has(quest.id),
      }))
      .sort((a, b) => a.type.localeCompare(b.type));
  }

  async claim(
    guildId: string,
    userId: string,
    questId: string,
  ): Promise<{ ok: boolean; message: string; rewardCoins?: number; rewardGems?: number }> {
    const today = dayKey(new Date());
    const quest = await prisma.guildDailyQuest.findFirst({
      where: { id: questId, guildId, date: today },
    });
    if (!quest) {
      return { ok: false, message: "Esa mision no existe para hoy." };
    }
    const progress = await this.progressFor(guildId, userId);
    if ((progress[quest.type] ?? 0) < quest.target) {
      return {
        ok: false,
        message: `Mision sin completar: llevas ${progress[quest.type] ?? 0}/${quest.target}.`,
      };
    }
    let fresh = false;
    try {
      await prisma.guildDailyQuestCompletion.create({
        data: { guildId, questId, userId },
      });
      fresh = true;
    } catch {
      fresh = false;
    }
    if (!fresh) {
      return { ok: false, message: "Ya reclamaste esta mision hoy." };
    }
    if (quest.rewardCoins > 0) {
      await this.economyService.credit(
        guildId,
        userId,
        quest.rewardCoins,
        "QUEST_REWARD",
        { questId: quest.id, date: today },
      );
    }
    if (quest.rewardGems > 0) {
      await this.economyService.grant(
        guildId,
        userId,
        quest.rewardGems,
        "GEMS",
        "QUEST_REWARD",
        { questId: quest.id, date: today },
      );
    }
    const perfectDay = await this.claimPerfectDay(guildId, userId).catch(
      () => null,
    );
    if (perfectDay?.ok) {
      return {
        ok: true,
        message: `Mision completada. ${perfectDay.message}`,
        rewardCoins: quest.rewardCoins + perfectDay.bonusCoins,
        rewardGems: quest.rewardGems,
      };
    }
    return {
      ok: true,
      message: "Mision completada, recompensa entregada.",
      rewardCoins: quest.rewardCoins,
      rewardGems: quest.rewardGems,
    };
  }

  async claimPerfectDay(
    guildId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string; bonusCoins: number; quests: number }> {
    const quests = await this.listWithProgress(guildId, userId);
    if (quests.length === 0 || !quests.every((row) => row.claimed)) {
      const pending = quests.filter((row) => !row.claimed).length;
      return {
        ok: false,
        message: `Faltan ${pending} misiones para el dia perfecto.`,
        bonusCoins: 0,
        quests: quests.length,
      };
    }
    const { start, end } = dayBounds();
    const paid = await prisma.economyTransaction.findFirst({
      where: {
        guildId,
        userId,
        type: "QUEST_REWARD",
        currency: "COINS",
        amount: PERFECT_DAY_BONUS_COINS,
        createdAt: { gte: start, lt: end },
      },
    });
    if (paid) {
      return {
        ok: false,
        message: "Ya cobraste el bonus de dia perfecto hoy.",
        bonusCoins: 0,
        quests: quests.length,
      };
    }
    await this.economyService.grant(
      guildId,
      userId,
      PERFECT_DAY_BONUS_COINS,
      "COINS",
      "QUEST_REWARD",
      {
        reason: "bonus-dia-perfecto",
        date: dayKey(new Date()),
        quests: quests.length,
      },
    );
    const coins =
      quests.reduce((sum, row) => sum + row.rewardCoins, 0) +
      PERFECT_DAY_BONUS_COINS;
    const gems = quests.reduce((sum, row) => sum + row.rewardGems, 0);
    await communityFeedService
      .perfectDay(guildId, userId, { quests: quests.length, coins, gems })
      .catch(() => undefined);
    return {
      ok: true,
      message: `Dia perfecto: ${quests.length} misiones completas y ${PERFECT_DAY_BONUS_COINS} monedas extra.`,
      bonusCoins: PERFECT_DAY_BONUS_COINS,
      quests: quests.length,
    };
  }
}
