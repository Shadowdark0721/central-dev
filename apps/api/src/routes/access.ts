import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import type {
  DashboardAccessLevelValue,
  GuildAccessListDTO,
} from "@central-dev/shared";
import { requireAuth } from "../plugins/auth.js";

const SNOWFLAKE = /^\d{17,20}$/;
const LEVELS: readonly DashboardAccessLevelValue[] = ["VIEW", "FULL"];

export async function accessRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/access",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      if (!SNOWFLAKE.test(guildId)) {
        return reply.code(400).send({ error: "Id de servidor invalido" });
      }
      const items = await prisma.dashboardAccess.findMany({
        where: { guildId },
        orderBy: { createdAt: "asc" },
      });
      const userIds = items.map((item) => item.userId);
      const users = userIds.length
        ? await prisma.dashboardUser.findMany({
            where: { discordId: { in: userIds } },
          })
        : [];
      const userByDiscord = new Map(users.map((u) => [u.discordId, u]));
      const payload: GuildAccessListDTO = {
        items: items.map((item) => {
          const user = userByDiscord.get(item.userId);
          return {
            userId: item.userId,
            username: user?.username ?? null,
            avatar: user?.avatar ?? null,
            level: item.level,
            createdAt: item.createdAt.toISOString(),
          };
        }),
      };
      return payload;
    },
  );

  app.put(
    "/guilds/:guildId/access",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      if (!SNOWFLAKE.test(guildId)) {
        return reply.code(400).send({ error: "Id de servidor invalido" });
      }
      const body = (request.body ?? {}) as {
        userId?: unknown;
        level?: unknown;
      };
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      const level = typeof body.level === "string" ? body.level.toUpperCase() : "";
      if (!SNOWFLAKE.test(userId)) {
        return reply.code(400).send({ error: "Id de usuario invalido" });
      }
      if (!LEVELS.includes(level as DashboardAccessLevelValue)) {
        return reply.code(400).send({ error: "Nivel invalido (VIEW o FULL)" });
      }
      if (OWNER_DISCORD_USER_IDS.includes(userId)) {
        return reply
          .code(400)
          .send({ error: "El dueno siempre tiene acceso total" });
      }
      await prisma.dashboardAccess.upsert({
        where: { guildId_userId: { guildId, userId } },
        update: { level: level as DashboardAccessLevelValue },
        create: {
          guildId,
          userId,
          level: level as DashboardAccessLevelValue,
        },
      });
      return { ok: true };
    },
  );

  app.delete(
    "/guilds/:guildId/access/:userId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      if (!SNOWFLAKE.test(guildId) || !SNOWFLAKE.test(userId)) {
        return reply.code(400).send({ error: "Id de servidor o usuario invalido" });
      }
      await prisma.dashboardAccess.deleteMany({ where: { guildId, userId } });
      return { ok: true };
    },
  );
}