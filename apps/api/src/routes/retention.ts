import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { BACKUP_COMPONENTS } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

type RetentionBridge = typeof import("@central-dev/bot/retention");

async function withBot<T>(
  run: (bridge: RetentionBridge) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const bridge = await import("@central-dev/bot/retention");
    return { ok: true, value: await run(bridge) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "El bot no esta disponible",
    };
  }
}

function parsePrizeType(raw: string): "COINS" | "GEMS" | "ROLE" | null {
  if (raw === "COINS" || raw === "GEMS" || raw === "ROLE") {
    return raw;
  }
  return null;
}

export async function retentionRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/giveaways",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) =>
        bridge.retentionGiveawayList(guildId),
      );
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/giveaways",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        channelId?: string;
        prizeType?: string;
        prizeValue?: number;
        prizeRoleId?: string;
        winners?: number;
        durationMs?: number;
      };
      const prizeType = parsePrizeType(body.prizeType ?? "");
      if (!body.channelId || !prizeType) {
        return reply.code(400).send({ error: "Faltan channelId o prizeType" });
      }
      if (prizeType === "ROLE" && !body.prizeRoleId) {
        return reply.code(400).send({ error: "Falta el rol de premio" });
      }
      if (prizeType !== "ROLE" && (!body.prizeValue || body.prizeValue <= 0)) {
        return reply.code(400).send({ error: "El valor del premio debe ser mayor a 0" });
      }
      if (!body.durationMs || body.durationMs < 60_000) {
        return reply.code(400).send({ error: "Duracion minima: 1 minuto" });
      }
      const result = await withBot((bridge) =>
        bridge.retentionGiveawayCreate(guildId, {
          channelId: body.channelId!,
          prizeType,
          prizeValue: prizeType === "ROLE" ? undefined : body.prizeValue,
          prizeRoleId: prizeType === "ROLE" ? body.prizeRoleId : undefined,
          winners: body.winners ?? 1,
          durationMs: body.durationMs!,
        }),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return reply.code(201).send(result.value);
    },
  );

  app.post(
    "/guilds/:guildId/giveaways/:giveawayId/cancel",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, giveawayId } = request.params as {
        guildId: string;
        giveawayId: string;
      };
      const result = await withBot((bridge) =>
        bridge.retentionGiveawayCancel(guildId, giveawayId),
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
    "/guilds/:guildId/giveaways/:giveawayId/reroll",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, giveawayId } = request.params as {
        guildId: string;
        giveawayId: string;
      };
      const result = await withBot((bridge) =>
        bridge.retentionGiveawayReroll(guildId, giveawayId),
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
    "/guilds/:guildId/quests/today",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { userId?: string };
      if (!query.userId) {
        const rows = await prisma.guildDailyQuest.findMany({
          where: { guildId, date: dayKeyNow() },
          orderBy: { type: "asc" },
        });
        return { items: rows };
      }
      const result = await withBot((bridge) =>
        bridge.retentionQuestsToday(guildId, query.userId!),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/quests/:questId/claim",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, questId } = request.params as {
        guildId: string;
        questId: string;
      };
      const body = (request.body ?? {}) as { userId?: string };
      if (!body.userId) {
        return reply.code(400).send({ error: "Falta el userId" });
      }
      const result = await withBot((bridge) =>
        bridge.retentionQuestClaim(guildId, body.userId!, questId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/achievements",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { userId?: string };
      if (!query.userId) {
        const rows = await prisma.achievement.findMany({
          where: { guildId },
          orderBy: { createdAt: "asc" },
        });
        return { items: rows };
      }
      const result = await withBot((bridge) =>
        bridge.retentionAchievementsProfile(guildId, query.userId!),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.post(
    "/guilds/:guildId/achievements/seed",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) =>
        bridge.retentionAchievementsSeed(guildId),
      );
      if (!result.ok) {
        return { created: 0 };
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/events",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.retentionEventList(guildId));
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/events",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        name?: string;
        startsAt?: string;
        endsAt?: string;
        rewardRoleId?: string;
        leaderboardPeriod?: "WEEKLY" | "MONTHLY";
        maxPosition?: number;
      };
      if (!body.name || !body.startsAt || !body.endsAt) {
        return reply.code(400).send({ error: "Faltan name, startsAt o endsAt" });
      }
      const startsAt = new Date(body.startsAt);
      const endsAt = new Date(body.endsAt);
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
        return reply.code(400).send({ error: "Fechas invalidas" });
      }
      const result = await withBot((bridge) =>
        bridge.retentionEventCreate(guildId, {
          name: body.name!,
          startsAt,
          endsAt,
          rewardRoleId: body.rewardRoleId ?? undefined,
          leaderboardPeriod: body.leaderboardPeriod ?? "WEEKLY",
          maxPosition: body.maxPosition ?? 10,
        }),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return reply.code(201).send(result.value);
    },
  );

  app.post(
    "/guilds/:guildId/events/:eventId/cancel",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, eventId } = request.params as {
        guildId: string;
        eventId: string;
      };
      const result = await withBot((bridge) =>
        bridge.retentionEventCancel(guildId, eventId),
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
    "/guilds/:guildId/retention/components",
    { preHandler: [requireGuildAdmin] },
    async () => ({ components: BACKUP_COMPONENTS }),
  );
}

function dayKeyNow(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
