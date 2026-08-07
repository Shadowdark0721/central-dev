import { Prisma, prisma } from "@central-dev/db";
import type {
  EconomyConfig,
  EconomyGameConfig,
  EconomyTransactionType,
  EconomyCurrency,
  EconomyUser,
} from "@central-dev/db";
import { GAME_IDS, type GameId } from "@central-dev/shared";
import {
  defaultBusinesses,
  defaultFishCatalog,
  defaultGamesConfig,
  defaultItems,
  defaultJobs,
  defaultTriviaPack,
} from "@central-dev/shared";

export class EconomyError extends Error {}

interface MutationResult {
  balance: number;
  config: EconomyConfig;
}

type CurrencyField = "wallet" | "bank" | "gems";

export class EconomyService {
  private configCache = new Map<string, { config: EconomyConfig; at: number }>();

  async getConfig(guildId: string): Promise<EconomyConfig> {
    const cached = this.configCache.get(guildId);
    if (cached && Date.now() - cached.at < 60_000) {
      return cached.config;
    }
    let config = await prisma.economyConfig.findUnique({
      where: { guildId },
    });
    if (!config) {
      await prisma.guild
        .upsert({
          where: { id: guildId },
          update: {},
          create: { id: guildId },
        })
        .catch(() => undefined);
      config = await prisma.economyConfig.create({ data: { guildId } });
    }
    this.configCache.set(guildId, { config, at: Date.now() });
    return config;
  }

  invalidateConfig(guildId: string): void {
    this.configCache.delete(guildId);
  }

  async setConfig(
    guildId: string,
    patch: Partial<Pick<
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
    >>,
  ): Promise<EconomyConfig> {
    const config = await prisma.economyConfig.upsert({
      where: { guildId },
      update: patch,
      create: { guildId, ...patch },
    });
    this.invalidateConfig(guildId);
    return config;
  }

  async ensureUser(guildId: string, userId: string): Promise<EconomyUser> {
    const config = await this.getConfig(guildId);
    return prisma.economyUser.upsert({
      where: { guildId_userId: { guildId, userId } },
      update: {},
      create: {
        guildId,
        userId,
        wallet: config.startingBalance,
        gems: config.startingGems,
      },
    });
  }

  async getProfile(
    guildId: string,
    userId: string,
  ): Promise<{ config: EconomyConfig; user: EconomyUser; netWorth: number }> {
    const [config, user] = await Promise.all([
      this.getConfig(guildId),
      this.ensureUser(guildId, userId),
    ]);
    return { config, user, netWorth: user.wallet + user.bank };
  }

  private currencyField(currency: EconomyCurrency): CurrencyField {
    if (currency === "GEMS") return "gems";
    return "wallet";
  }

  private async touchUser(
    tx: Prisma.TransactionClient,
    guildId: string,
    userId: string,
    config: EconomyConfig,
  ): Promise<EconomyUser> {
    return tx.economyUser.upsert({
      where: { guildId_userId: { guildId, userId } },
      update: {},
      create: {
        guildId,
        userId,
        wallet: config.startingBalance,
        gems: config.startingGems,
      },
    });
  }

  private async writeLedger(
    tx: Prisma.TransactionClient,
    entry: {
      guildId: string;
      userId: string | null;
      type: EconomyTransactionType;
      currency: EconomyCurrency;
      amount: number;
      balanceAfter: number;
      meta?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.economyTransaction.create({
      data: {
        guildId: entry.guildId,
        userId: entry.userId,
        type: entry.type,
        currency: entry.currency,
        amount: entry.amount,
        balanceAfter: entry.balanceAfter,
        meta: entry.meta ?? Prisma.JsonNull,
      },
    });
  }

  async credit(
    guildId: string,
    userId: string,
    amount: number,
    type: EconomyTransactionType,
    meta?: Prisma.InputJsonValue,
  ): Promise<MutationResult> {
    if (amount <= 0) {
      throw new EconomyError("El monto debe ser positivo.");
    }
    const config = await this.getConfig(guildId);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      let updated = await tx.economyUser.update({
        where: { id: existing.id },
        data: {
          wallet: { increment: amount },
          totalEarned: { increment: amount },
        },
      });
      if (updated.wallet > config.maxWallet) {
        updated = await tx.economyUser.update({
          where: { id: existing.id },
          data: { wallet: config.maxWallet },
        });
      }
      await this.writeLedger(tx, {
        guildId,
        userId,
        type,
        currency: "COINS",
        amount,
        balanceAfter: updated.wallet,
        meta,
      });
      return updated;
    });
    return { balance: user.wallet, config };
  }

  async debit(
    guildId: string,
    userId: string,
    amount: number,
    type: EconomyTransactionType,
    meta?: Prisma.InputJsonValue,
  ): Promise<MutationResult> {
    if (amount <= 0) {
      throw new EconomyError("El monto debe ser positivo.");
    }
    const config = await this.getConfig(guildId);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      const result = await tx.economyUser.updateMany({
        where: { id: existing.id, wallet: { gte: amount } },
        data: {
          wallet: { decrement: amount },
          totalSpent: { increment: amount },
        },
      });
      if (result.count === 0) {
        throw new EconomyError("No tenes saldo suficiente en la wallet.");
      }
      const updated = await tx.economyUser.findUniqueOrThrow({
        where: { id: existing.id },
      });
      await this.writeLedger(tx, {
        guildId,
        userId,
        type,
        currency: "COINS",
        amount: -amount,
        balanceAfter: updated.wallet,
        meta,
      });
      return updated;
    });
    return { balance: user.wallet, config };
  }

  async spend(
    guildId: string,
    userId: string,
    amount: number,
    currency: EconomyCurrency,
    type: EconomyTransactionType,
    meta?: Prisma.InputJsonValue,
  ): Promise<MutationResult> {
    if (amount <= 0) {
      throw new EconomyError("El monto debe ser positivo.");
    }
    const config = await this.getConfig(guildId);
    const field = this.currencyField(currency);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      const result = await tx.economyUser.updateMany({
        where: { id: existing.id, [field]: { gte: amount } },
        data: {
          [field]: { decrement: amount },
          ...(currency === "COINS" ? { totalSpent: { increment: amount } } : {}),
        },
      });
      if (result.count === 0) {
        throw new EconomyError(
          currency === "GEMS"
            ? "No tenes suficientes gemas."
            : "No tenes saldo suficiente en la wallet.",
        );
      }
      const updated = await tx.economyUser.findUniqueOrThrow({
        where: { id: existing.id },
      });
      await this.writeLedger(tx, {
        guildId,
        userId,
        type,
        currency,
        amount: -amount,
        balanceAfter: updated[field],
        meta,
      });
      return updated;
    });
    return { balance: user[field], config };
  }

  async grant(
    guildId: string,
    userId: string,
    amount: number,
    currency: EconomyCurrency,
    type: EconomyTransactionType,
    meta?: Prisma.InputJsonValue,
  ): Promise<MutationResult> {
    if (amount <= 0) {
      throw new EconomyError("El monto debe ser positivo.");
    }
    const config = await this.getConfig(guildId);
    const field = this.currencyField(currency);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      let updated = await tx.economyUser.update({
        where: { id: existing.id },
        data: { [field]: { increment: amount } },
      });
      if (currency === "COINS" && updated.wallet > config.maxWallet) {
        updated = await tx.economyUser.update({
          where: { id: existing.id },
          data: { wallet: config.maxWallet },
        });
      }
      await this.writeLedger(tx, {
        guildId,
        userId,
        type,
        currency,
        amount,
        balanceAfter: updated[field],
        meta,
      });
      return updated;
    });
    return { balance: user[field], config };
  }

  async canAfford(
    guildId: string,
    userId: string,
    amount: number,
    currency: EconomyCurrency = "COINS",
  ): Promise<boolean> {
    const user = await this.ensureUser(guildId, userId);
    const balance = user[this.currencyField(currency)];
    return balance >= amount;
  }

  async transfer(
    fromId: string,
    toId: string,
    guildId: string,
    amount: number,
  ): Promise<{ amount: number; tax: number; senderBalance: number }> {
    if (amount <= 0) {
      throw new EconomyError("El monto debe ser positivo.");
    }
    if (fromId === toId) {
      throw new EconomyError("No podes transferirte plata a vos mismo.");
    }
    const config = await this.getConfig(guildId);
    const tax = Math.floor((amount * config.transferTaxPercent) / 100);
    const totalDebit = amount + tax;
    return prisma.$transaction(async (tx) => {
      const sender = await this.touchUser(tx, guildId, fromId, config);
      const debitResult = await tx.economyUser.updateMany({
        where: { id: sender.id, wallet: { gte: totalDebit } },
        data: {
          wallet: { decrement: totalDebit },
          totalSpent: { increment: totalDebit },
        },
      });
      if (debitResult.count === 0) {
        throw new EconomyError(
          "No tenes saldo suficiente para la transferencia y el impuesto.",
        );
      }
      const senderAfter = await tx.economyUser.findUniqueOrThrow({
        where: { id: sender.id },
      });
      const receiver = await this.touchUser(tx, guildId, toId, config);
      let receiverAfter = await tx.economyUser.update({
        where: { id: receiver.id },
        data: { wallet: { increment: amount }, totalEarned: { increment: amount } },
      });
      if (receiverAfter.wallet > config.maxWallet) {
        receiverAfter = await tx.economyUser.update({
          where: { id: receiver.id },
          data: { wallet: config.maxWallet },
        });
      }
      const entries: Prisma.EconomyTransactionCreateManyInput[] = [
        {
          guildId,
          userId: fromId,
          type: "TRANSFER_OUT",
          currency: "COINS",
          amount: -amount,
          balanceAfter: senderAfter.wallet,
          meta: { to: toId },
        },
        {
          guildId,
          userId: toId,
          type: "TRANSFER_IN",
          currency: "COINS",
          amount,
          balanceAfter: receiverAfter.wallet,
          meta: { from: fromId },
        },
      ];
      if (tax > 0) {
        entries.push({
          guildId,
          userId: null,
          type: "TAX",
          currency: "COINS",
          amount: -tax,
          balanceAfter: 0,
          meta: { transferTax: true },
        });
      }
      await tx.economyTransaction.createMany({ data: entries });
      return { amount, tax, senderBalance: senderAfter.wallet };
    });
  }

  async adjustBalance(
    guildId: string,
    userId: string,
    input: {
      currency: EconomyCurrency;
      amount: number;
      reason?: string;
    },
  ): Promise<{ balance: number; user: EconomyUser }> {
    if (input.amount === 0) {
      throw new EconomyError("El monto no puede ser cero.");
    }
    const config = await this.getConfig(guildId);
    const field = this.currencyField(input.currency);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      let updated: EconomyUser;
      if (input.amount > 0) {
        updated = await tx.economyUser.update({
          where: { id: existing.id },
          data: {
            [field]: { increment: input.amount },
            ...(input.currency === "COINS"
              ? { totalEarned: { increment: input.amount } }
              : {}),
          },
        });
      } else {
        const abs = Math.abs(input.amount);
        const result = await tx.economyUser.updateMany({
          where: { id: existing.id, [field]: { gte: abs } },
          data: {
            [field]: { decrement: abs },
            ...(input.currency === "COINS"
              ? { totalSpent: { increment: abs } }
              : {}),
          },
        });
        if (result.count === 0) {
          throw new EconomyError(
            `El usuario no tiene suficiente ${
              input.currency === "GEMS" ? "gemas" : "saldo"
            }.`,
          );
        }
        updated = await tx.economyUser.findUniqueOrThrow({
          where: { id: existing.id },
        });
      }
      await this.writeLedger(tx, {
        guildId,
        userId,
        type: input.amount > 0 ? "ADMIN_GRANT" : "ADMIN_REVOKE",
        currency: input.currency,
        amount: input.amount,
        balanceAfter: updated[field],
        meta: input.reason ? { reason: input.reason } : undefined,
      });
      return updated;
    });
    return { balance: user[field], user };
  }

  async resetUser(guildId: string, userId: string): Promise<void> {
    const config = await this.getConfig(guildId);
    await prisma.$transaction(async (tx) => {
      const existing = await this.touchUser(tx, guildId, userId, config);
      if (existing.wallet > 0) {
        await this.writeLedger(tx, {
          guildId,
          userId,
          type: "ADMIN_RESET",
          currency: "COINS",
          amount: -existing.wallet,
          balanceAfter: 0,
          meta: { bucket: "wallet" },
        });
      }
      if (existing.bank > 0) {
        await this.writeLedger(tx, {
          guildId,
          userId,
          type: "ADMIN_RESET",
          currency: "COINS",
          amount: -existing.bank,
          balanceAfter: 0,
          meta: { bucket: "bank" },
        });
      }
      if (existing.gems > 0) {
        await this.writeLedger(tx, {
          guildId,
          userId,
          type: "ADMIN_RESET",
          currency: "GEMS",
          amount: -existing.gems,
          balanceAfter: 0,
          meta: { bucket: "gems" },
        });
      }
      await tx.economyUser.update({
        where: { id: existing.id },
        data: {
          wallet: 0,
          bank: 0,
          gems: 0,
          dailyStreak: 0,
          totalEarned: 0,
          totalSpent: 0,
          totalWagered: 0,
          totalWon: 0,
        },
      });
      await tx.economyInventory.deleteMany({ where: { guildId, userId } });
      await tx.gameSession.deleteMany({ where: { guildId, userId } });
      await tx.gameRecord.deleteMany({ where: { guildId, userId } });
      await tx.fishCatch.deleteMany({ where: { guildId, userId } });
    });
  }

  async getTransactions(
    guildId: string,
    userId: string,
    limit = 25,
  ): Promise<
    {
      id: string;
      type: EconomyTransactionType;
      currency: EconomyCurrency;
      amount: number;
      balanceAfter: number;
      meta: unknown;
      createdAt: Date;
    }[]
  > {
    return prisma.economyTransaction.findMany({
      where: { guildId, userId },
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 100),
    });
  }

  async getLeaderboard(
    guildId: string,
    by: "wallet" | "gems" | "netWorth" = "wallet",
    limit = 10,
  ): Promise<{ userId: string; total: number }[]> {
    const take = Math.min(limit, 100);
    if (by === "netWorth") {
      const users = await prisma.economyUser.findMany({
        where: { guildId },
      });
      return users
        .map((user) => ({
          userId: user.userId,
          total: user.wallet + user.bank,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, take);
    }
    const users = await prisma.economyUser.findMany({
      where: { guildId },
      orderBy: { [by]: "desc" },
      take,
    });
    return users.map((user) => ({ userId: user.userId, total: user[by] }));
  }

  async getGameConfig(
    guildId: string,
    game: GameId,
  ): Promise<EconomyGameConfig> {
    await this.getConfig(guildId);
    const config = await prisma.economyGameConfig.findUnique({
      where: { guildId_game: { guildId, game } },
    });
    if (!config) {
      throw new EconomyError("Juego no configurado en este servidor.");
    }
    return config;
  }

  async setGameConfig(
    guildId: string,
    game: GameId,
    patch: {
      enabled?: boolean;
      minBet?: number;
      maxBet?: number;
      houseEdgePercent?: number;
    },
  ): Promise<void> {
    await this.getConfig(guildId);
    await prisma.economyGameConfig.upsert({
      where: { guildId_game: { guildId, game } },
      update: patch,
      create: { guildId, game, ...patch },
    });
  }

  async seedDefaults(guildId: string): Promise<{
    ok: boolean;
    games: number;
    jobs: number;
    businesses: number;
    fish: number;
    items: number;
    trivia: number;
  }> {
    await this.getConfig(guildId);
    let games = 0;
    for (const game of defaultGamesConfig()) {
      await prisma.economyGameConfig
        .upsert({
          where: { guildId_game: { guildId, game: game.game } },
          update: {},
          create: { guildId, game: game.game, houseEdgePercent: game.houseEdgePercent },
        })
        .catch(() => undefined);
      games += 1;
    }
    let jobs = 0;
    for (const job of defaultJobs()) {
      await prisma.economyJob
        .upsert({
          where: { guildId_name: { guildId, name: job.name } },
          update: {},
          create: { guildId, ...job },
        })
        .catch(() => undefined);
      jobs += 1;
    }
    let businesses = 0;
    for (const business of defaultBusinesses()) {
      await prisma.economyBusinessDefinition
        .upsert({
          where: { guildId_name: { guildId, name: business.name } },
          update: {},
          create: { guildId, ...business },
        })
        .catch(() => undefined);
      businesses += 1;
    }
    let fish = 0;
    for (const fishEntry of defaultFishCatalog()) {
      await prisma.economyFish
        .upsert({
          where: { guildId_name: { guildId, name: fishEntry.name } },
          update: {},
          create: {
            guildId,
            name: fishEntry.name,
            rarity: fishEntry.rarity,
            minLength: fishEntry.minLength,
            maxLength: fishEntry.maxLength,
            baseValue: fishEntry.baseValue,
            weight: fishEntry.weight,
          },
        })
        .catch(() => undefined);
      fish += 1;
    }
    let items = 0;
    const existingItems = await prisma.economyItem.findMany({
      where: { guildId },
      select: { name: true },
    });
    const itemNames = new Set(existingItems.map((item) => item.name));
    for (const item of defaultItems()) {
      if (itemNames.has(item.name)) {
        continue;
      }
      await prisma.economyItem
        .create({
          data: {
            guildId,
            name: item.name,
            description: item.description,
            priceCoins: item.priceCoins,
            priceGems: item.priceGems,
            sellPrice: item.sellPrice,
            rarity: item.rarity,
            category: item.category,
            effect: item.effect ?? Prisma.DbNull,
            stock: item.stock,
            maxOwned: item.maxOwned,
          },
        })
        .catch(() => undefined);
      items += 1;
    }
    let trivia = 0;
    const existingTrivia = await prisma.economyTriviaQuestion.findMany({
      where: { guildId },
      select: { question: true },
    });
    const triviaQuestions = new Set(existingTrivia.map((entry) => entry.question));
    for (const question of defaultTriviaPack()) {
      if (triviaQuestions.has(question.question)) {
        continue;
      }
      await prisma.economyTriviaQuestion
        .create({
          data: {
            guildId,
            question: question.question,
            options: question.options.map((text, index) => ({ index, text })),
            answerIndex: question.answerIndex,
            category: question.category,
            difficulty: question.difficulty,
            reward: question.reward,
          },
        })
        .catch(() => undefined);
      trivia += 1;
    }
    return { ok: true, games, jobs, businesses, fish, items, trivia };
  }

  async seedGamesIfMissing(guildId: string): Promise<void> {
    await this.getConfig(guildId);
    const count = await prisma.economyGameConfig.count({ where: { guildId } });
    if (count > 0) {
      return;
    }
    for (const game of defaultGamesConfig()) {
      await prisma.economyGameConfig
        .create({
          data: { guildId, game: game.game, houseEdgePercent: game.houseEdgePercent },
        })
        .catch(() => undefined);
    }
  }

  static games(): GameId[] {
    return [...GAME_IDS];
  }
}
