import type {
  EconomyConfig,
  EconomyCurrency,
  EconomyGameConfig,
} from "@central-dev/db";
import type { GameId } from "@central-dev/shared";
import { businessService, economyService, leaderboardService } from "./services.js";
import type { LeaderboardPeriod } from "./modules/economy/LeaderboardService.js";

export async function economyGetConfig(guildId: string): Promise<EconomyConfig> {
  return economyService.getConfig(guildId);
}

export async function economySetConfig(
  guildId: string,
  patch: Partial<
    Pick<
      EconomyConfig,
      | "currencyName"
      | "currencyEmoji"
      | "gemName"
      | "gemEmoji"
      | "dailyCoins"
      | "dailyStreakBonus"
      | "workCooldownMs"
      | "workMin"
      | "workMax"
      | "startingBalance"
      | "startingGems"
      | "transferTaxPercent"
      | "maxWallet"
      | "maxBank"
      | "leaderboardPeriod"
    >
  >,
): Promise<EconomyConfig> {
  return economyService.setConfig(guildId, patch);
}

export async function economyProfile(
  guildId: string,
  userId: string,
): Promise<{
  config: EconomyConfig;
  user: {
    id: string;
    userId: string;
    wallet: number;
    bank: number;
    gems: number;
    totalEarned: number;
    totalSpent: number;
    totalWagered: number;
    totalWon: number;
    dailyStreak: number;
    level: number;
    dungeonLevel: number;
  };
  netWorth: number;
}> {
  const { config, user, netWorth } = await economyService.getProfile(
    guildId,
    userId,
  );
  return { config, user, netWorth };
}

export async function economyLeaderboard(
  guildId: string,
  by: "wallet" | "gems" | "netWorth" = "wallet",
  limit = 10,
): Promise<{ userId: string; total: number }[]> {
  return economyService.getLeaderboard(guildId, by, limit);
}

export async function economyLeaderboardPeriod(
  guildId: string,
  period: LeaderboardPeriod = "WEEKLY",
  by: "wallet" | "gems" | "netWorth" = "wallet",
  limit = 10,
): Promise<{ userId: string; total: number }[]> {
  return leaderboardService.top(guildId, period, by, limit);
}

export async function economyAdjust(
  guildId: string,
  userId: string,
  input: { currency: EconomyCurrency; amount: number; reason?: string },
): Promise<{ ok: boolean; balance: number; error?: string }> {
  try {
    const result = await economyService.adjustBalance(guildId, userId, input);
    return { ok: true, balance: result.balance };
  } catch (err) {
    return {
      ok: false,
      balance: 0,
      error: err instanceof Error ? err.message : "Error ajustando el balance",
    };
  }
}

export async function economyReset(
  guildId: string,
  userId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await economyService.resetUser(guildId, userId);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error reseteando el usuario",
    };
  }
}

export async function economySeed(guildId: string): Promise<{
  ok: boolean;
  games: number;
  jobs: number;
  businesses: number;
  fish: number;
  items: number;
  trivia: number;
}> {
  return economyService.seedDefaults(guildId);
}

export async function economySetGameConfig(
  guildId: string,
  game: GameId,
  patch: {
    enabled?: boolean;
    minBet?: number;
    maxBet?: number;
    houseEdgePercent?: number;
  },
): Promise<EconomyGameConfig> {
  await economyService.setGameConfig(guildId, game, patch);
  return economyService.getGameConfig(guildId, game);
}

export async function economyBusinessList(
  guildId: string,
  ownerId: string,
): Promise<Awaited<ReturnType<typeof businessService.list>>> {
  return businessService.list(guildId, ownerId);
}

export async function economyBusinessBuy(
  guildId: string,
  ownerId: string,
  definitionId: string,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const message = await businessService.buy(guildId, ownerId, definitionId);
    return { ok: true, message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo comprar el negocio",
    };
  }
}

export async function economyBusinessUpgrade(
  guildId: string,
  ownerId: string,
  definitionId: string,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const message = await businessService.upgrade(guildId, ownerId, definitionId);
    return { ok: true, message };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo mejorar el negocio",
    };
  }
}
