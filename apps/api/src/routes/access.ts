import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import type {
  DashboardAccessLevelValue,
  GuildAccessListDTO,
} from "@central-dev/shared";
import { requireAuth } from "../plugins/auth.js";
import { getDiscordAccessToken } from "../services/discordTokenStore.js";

const SNOWFLAKE = /^\d{17,20}$/;
const LEVELS: readonly DashboardAccessLevelValue[] = ["VIEW", "FULL"];

async function syncCommandVisibility(
  guildId: string,
  sessionSub: string | undefined,
  log: FastifyInstance["log"],
): Promise<void> {
  const accessToken = getDiscordAccessToken(sessionSub ?? "");
  if (!accessToken) {
    log.warn(
      { guildId },
      "Sin token OAuth fresco: vuelve a iniciar sesion para sincronizar quien ve los comandos peligrosos",
    );
    return;
  }
  try {
    const { syncApplicationCommandPermissions } = await import(
      "@central-dev/bot/commandPermissions"
    );
    const sync = await syncApplicationCommandPermissions(guildId, accessToken);
    if (!sync.ok) {
      log.warn(
        { guildId, reason: sync.reason },
        "Acceso guardado pero no se sincronizaron permisos de comandos",
      );
    }
  } catch (err) {
    log.warn(
      { err, guildId },
      "Acceso guardado pero fallo el sync de permisos de comandos",
    );
  }
}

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
      await syncCommandVisibility(guildId, request.session?.sub, request.log);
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
      await syncCommandVisibility(guildId, request.session?.sub, request.log);
      return { ok: true };
    },
  );
}
