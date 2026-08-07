import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  economyAdjustBalanceSchema,
  economyBusinessDefinitionSchema,
  economyBusinessDefinitionUpdateSchema,
  economyConfigSchema,
  economyFishSchema,
  economyFishUpdateSchema,
  economyGameConfigSchema,
  economyItemSchema,
  economyItemUpdateSchema,
  economyJobSchema,
  economyTriviaQuestionSchema,
  GAME_IDS,
  type GameId,
} from "@central-dev/shared";
import type { EconomyTransactionType } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

type EconomyBridge = typeof import("@central-dev/bot/economy");

async function withBot<T>(
  run: (bridge: EconomyBridge) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const bridge = await import("@central-dev/bot/economy");
    return { ok: true, value: await run(bridge) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "El bot no esta disponible",
    };
  }
}

export async function economyRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/economy/config",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) =>
        bridge.economyGetConfig(guildId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.put(
    "/guilds/:guildId/economy/config",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = economyConfigSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const result = await withBot((bridge) =>
        bridge.economySetConfig(guildId, parsed.data),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/economy/leaderboard",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        period?: string;
        by?: string;
        limit?: string;
      };
      const by = query.by === "gems" || query.by === "netWorth" ? query.by : "wallet";
      const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
      const result = query.period === "WEEKLY" || query.period === "MONTHLY"
        ? await withBot((bridge) =>
            bridge.economyLeaderboardPeriod(
              guildId,
              query.period as "WEEKLY" | "MONTHLY",
              by,
              limit,
            ),
          )
        : await withBot((bridge) =>
            bridge.economyLeaderboard(guildId, by, limit),
          );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return { items: result.value, total: result.value.length };
    },
  );

  app.get(
    "/guilds/:guildId/economy/transactions",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        userId?: string;
        type?: string;
        page?: string;
        pageSize?: string;
      };
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
      const where = {
        guildId,
        ...(query.userId ? { userId: query.userId } : {}),
        ...(query.type
          ? { type: query.type as EconomyTransactionType }
          : {}),
      };
      const [items, total] = await Promise.all([
        prisma.economyTransaction.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.economyTransaction.count({ where }),
      ]);
      return { items, total, page, pageSize };
    },
  );

  app.get(
    "/guilds/:guildId/economy/items",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.economyItem.findMany({
        where: { guildId },
        orderBy: { createdAt: "asc" },
      });
    },
  );

  app.post(
    "/guilds/:guildId/economy/items",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = economyItemSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const data = parsed.data;
      const item = await prisma.economyItem.create({
        data: {
          guildId,
          name: data.name,
          description: data.description ?? null,
          priceCoins: data.priceCoins ?? 0,
          priceGems: data.priceGems ?? 0,
          sellPrice: data.sellPrice ?? 0,
          rarity: data.rarity ?? "COMMON",
          category: data.category ?? "CONSUMABLE",
          roleId: data.roleId ?? null,
          effect: (data.effect ?? null) as never,
          stock: data.stock ?? null,
          maxOwned: data.maxOwned ?? 1,
          enabled: data.enabled ?? true,
        },
      });
      return reply.code(201).send(item);
    },
  );

  app.put(
    "/guilds/:guildId/economy/items/:itemId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, itemId } = request.params as {
        guildId: string;
        itemId: string;
      };
      const parsed = economyItemUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.economyItem.findFirst({
        where: { id: itemId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Item no encontrado" });
      }
      const data = parsed.data;
      const update: Record<string, unknown> = {};
      if (data.name !== undefined) update.name = data.name;
      if (data.description !== undefined) update.description = data.description;
      if (data.priceCoins !== undefined) update.priceCoins = data.priceCoins;
      if (data.priceGems !== undefined) update.priceGems = data.priceGems;
      if (data.sellPrice !== undefined) update.sellPrice = data.sellPrice;
      if (data.rarity !== undefined) update.rarity = data.rarity;
      if (data.category !== undefined) update.category = data.category;
      if (data.roleId !== undefined) update.roleId = data.roleId;
      if (data.effect !== undefined) update.effect = data.effect as never;
      if (data.stock !== undefined) update.stock = data.stock;
      if (data.maxOwned !== undefined) update.maxOwned = data.maxOwned;
      if (data.enabled !== undefined) update.enabled = data.enabled;
      return prisma.economyItem.update({ where: { id: itemId }, data: update });
    },
  );

  app.delete(
    "/guilds/:guildId/economy/items/:itemId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, itemId } = request.params as {
        guildId: string;
        itemId: string;
      };
      const deleted = await prisma.economyItem.deleteMany({
        where: { id: itemId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Item no encontrado" });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/economy/games",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.economyGameConfig.findMany({
        where: { guildId },
        orderBy: { game: "asc" },
      });
    },
  );

  app.put(
    "/guilds/:guildId/economy/games/:game",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, game } = request.params as {
        guildId: string;
        game: string;
      };
      if (!(GAME_IDS as readonly string[]).includes(game)) {
        return reply.code(400).send({ error: "Juego invalido" });
      }
      const parsed = economyGameConfigSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const result = await withBot((bridge) =>
        bridge.economySetGameConfig(guildId, game as GameId, parsed.data),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/economy/jobs",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.economyJob.findMany({
        where: { guildId },
        orderBy: { minLevel: "asc" },
      });
    },
  );

  app.post(
    "/guilds/:guildId/economy/jobs",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = economyJobSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const data = parsed.data;
      const job = await prisma.economyJob.create({
        data: {
          guildId,
          name: data.name,
          minPay: data.minPay,
          maxPay: data.maxPay,
          minLevel: data.minLevel ?? 1,
          cooldownMs: data.cooldownMs ?? 3600_000,
          enabled: data.enabled ?? true,
        },
      });
      return reply.code(201).send(job);
    },
  );

  app.put(
    "/guilds/:guildId/economy/jobs/:jobId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, jobId } = request.params as {
        guildId: string;
        jobId: string;
      };
      const parsed = economyJobSchema.partial().safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.economyJob.findFirst({
        where: { id: jobId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Trabajo no encontrado" });
      }
      return prisma.economyJob.update({
        where: { id: jobId },
        data: parsed.data,
      });
    },
  );

  app.delete(
    "/guilds/:guildId/economy/jobs/:jobId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, jobId } = request.params as {
        guildId: string;
        jobId: string;
      };
      const deleted = await prisma.economyJob.deleteMany({
        where: { id: jobId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Trabajo no encontrado" });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/economy/businesses",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { ownerId?: string };
      if (!query.ownerId) {
        const definitions = await prisma.economyBusinessDefinition.findMany({
          where: { guildId },
          orderBy: { baseCost: "asc" },
        });
        return { definitions, owned: [] };
      }
      const result = await withBot((bridge) =>
        bridge.economyBusinessList(guildId, query.ownerId!),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return {
        definitions: result.value.definitions,
        owned: result.value.owned,
      };
    },
  );

  app.post(
    "/guilds/:guildId/economy/businesses/:definitionId/buy",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, definitionId } = request.params as {
        guildId: string;
        definitionId: string;
      };
      const body = (request.body ?? {}) as { ownerId?: string };
      if (!body.ownerId) {
        return reply.code(400).send({ error: "Falta el ownerId" });
      }
      const result = await withBot((bridge) =>
        bridge.economyBusinessBuy(guildId, body.ownerId!, definitionId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.post(
    "/guilds/:guildId/economy/businesses/:definitionId/upgrade",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, definitionId } = request.params as {
        guildId: string;
        definitionId: string;
      };
      const body = (request.body ?? {}) as { ownerId?: string };
      if (!body.ownerId) {
        return reply.code(400).send({ error: "Falta el ownerId" });
      }
      const result = await withBot((bridge) =>
        bridge.economyBusinessUpgrade(guildId, body.ownerId!, definitionId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/economy/fish",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.economyFish.findMany({
        where: { guildId },
        orderBy: { baseValue: "asc" },
      });
    },
  );

  app.get(
    "/guilds/:guildId/economy/fish/catches",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.fishCatch.findMany({
        where: { guildId },
        include: { fish: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
    },
  );

  app.post(
    "/guilds/:guildId/economy/fish",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = economyFishSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const data = parsed.data;
      const fish = await prisma.economyFish.create({
        data: {
          guildId,
          name: data.name,
          rarity: data.rarity,
          minLength: data.minLength,
          maxLength: data.maxLength,
          baseValue: data.baseValue,
          weight: (data.weight ?? null) as never,
          enabled: data.enabled ?? true,
        },
      });
      return reply.code(201).send(fish);
    },
  );

  app.put(
    "/guilds/:guildId/economy/fish/:fishId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, fishId } = request.params as {
        guildId: string;
        fishId: string;
      };
      const parsed = economyFishUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.economyFish.findFirst({
        where: { id: fishId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Pez no encontrado" });
      }
      return prisma.economyFish.update({
        where: { id: fishId },
        data: parsed.data as never,
      });
    },
  );

  app.delete(
    "/guilds/:guildId/economy/fish/:fishId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, fishId } = request.params as {
        guildId: string;
        fishId: string;
      };
      const deleted = await prisma.economyFish.deleteMany({
        where: { id: fishId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Pez no encontrado" });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/economy/trivia/questions",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.economyTriviaQuestion.findMany({
        where: { guildId },
        orderBy: [{ category: "asc" }, { question: "asc" }],
      });
    },
  );

  app.post(
    "/guilds/:guildId/economy/trivia/questions",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = economyTriviaQuestionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const data = parsed.data;
      const question = await prisma.economyTriviaQuestion.create({
        data: {
          guildId,
          question: data.question,
          options: data.options as never,
          answerIndex: data.answerIndex,
          category: data.category,
          difficulty: data.difficulty ?? "MEDIUM",
          reward: data.reward ?? 0,
          enabled: data.enabled ?? true,
        },
      });
      return reply.code(201).send(question);
    },
  );

  app.put(
    "/guilds/:guildId/economy/trivia/questions/:questionId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, questionId } = request.params as {
        guildId: string;
        questionId: string;
      };
      const parsed = economyTriviaQuestionSchema.partial().safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.economyTriviaQuestion.findFirst({
        where: { id: questionId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Pregunta no encontrada" });
      }
      return prisma.economyTriviaQuestion.update({
        where: { id: questionId },
        data: parsed.data as never,
      });
    },
  );

  app.delete(
    "/guilds/:guildId/economy/trivia/questions/:questionId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, questionId } = request.params as {
        guildId: string;
        questionId: string;
      };
      const deleted = await prisma.economyTriviaQuestion.deleteMany({
        where: { id: questionId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Pregunta no encontrada" });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/economy/players/:userId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      const result = await withBot((bridge) =>
        bridge.economyProfile(guildId, userId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      const inventory = await prisma.economyInventory.findMany({
        where: { guildId, userId, quantity: { gt: 0 } },
        include: { item: true },
        orderBy: { quantity: "desc" },
      });
      const transactions = await prisma.economyTransaction.findMany({
        where: { guildId, userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      });
      return {
        ...result.value,
        inventory: inventory.map((entry) => ({
          itemId: entry.itemId,
          name: entry.item.name,
          rarity: entry.item.rarity,
          category: entry.item.category,
          quantity: entry.quantity,
        })),
        transactions,
      };
    },
  );

  app.post(
    "/guilds/:guildId/economy/players/:userId/adjust",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      const parsed = economyAdjustBalanceSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const result = await withBot((bridge) =>
        bridge.economyAdjust(guildId, userId, parsed.data),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.post(
    "/guilds/:guildId/economy/players/:userId/reset",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      const result = await withBot((bridge) =>
        bridge.economyReset(guildId, userId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.post(
    "/guilds/:guildId/economy/seed",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.economySeed(guildId));
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );
}
