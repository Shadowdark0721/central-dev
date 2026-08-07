import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type {
  ActivityLeaderboardDTO,
  ActivityProfileDTO,
  ActivityRoleDTO,
  ActivitySetupResultDTO,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

function toRoleDTO(role: {
  id: string;
  guildId: string;
  roleId: string;
  type: "MESSAGES" | "STREAK";
  threshold: number;
}): ActivityRoleDTO {
  return {
    ...role,
    roleName: null,
    roleColor: null,
  };
}

export async function activityRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/activity",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { page?: string; pageSize?: string };
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
      const [stats, total] = await Promise.all([
        prisma.memberStats.findMany({
          where: { guildId },
          orderBy: [{ totalMessages: "desc" }, { currentStreak: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.memberStats.count({ where: { guildId } }),
      ]);
      return {
        items: stats.map((stat, index) => ({
          userId: stat.userId,
          userName: null,
          userAvatarUrl: null,
          totalMessages: stat.totalMessages,
          currentStreak: stat.currentStreak,
          longestStreak: stat.longestStreak,
          rank: (page - 1) * pageSize + index + 1,
        })),
        total,
      } as ActivityLeaderboardDTO;
    },
  );

  app.get(
    "/guilds/:guildId/activity/:userId",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      const [stats, messagesRoles, streakRoles] = await Promise.all([
        prisma.memberStats.findUnique({
          where: { guildId_userId: { guildId, userId } },
        }),
        prisma.activityRole.findMany({
          where: { guildId, type: "MESSAGES" },
          orderBy: { threshold: "asc" },
        }),
        prisma.activityRole.findMany({
          where: { guildId, type: "STREAK" },
          orderBy: { threshold: "asc" },
        }),
      ]);
      const totalMessages = stats?.totalMessages ?? 0;
      const currentStreak = stats?.currentStreak ?? 0;
      return {
        userId,
        userName: null,
        userAvatarUrl: null,
        totalMessages,
        currentStreak,
        longestStreak: stats?.longestStreak ?? 0,
        lastActiveDay: stats?.lastActiveDay ?? null,
        nextMessagesRole:
          messagesRoles.find((role) => role.threshold > totalMessages)
            ?.threshold ?? null,
        nextStreakRole:
          streakRoles.find((role) => role.threshold > currentStreak)?.threshold ??
          null,
      } as ActivityProfileDTO;
    },
  );

  app.get(
    "/guilds/:guildId/activity/roles",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const roles = await prisma.activityRole.findMany({
        where: { guildId },
        orderBy: [{ type: "asc" }, { threshold: "asc" }],
      });
      return roles.map(toRoleDTO);
    },
  );

  app.put(
    "/guilds/:guildId/activity/roles/:roleId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, roleId } = request.params as {
        guildId: string;
        roleId: string;
      };
      const body = request.body as {
        threshold?: number;
        type?: "MESSAGES" | "STREAK";
      };
      const existing = await prisma.activityRole.findFirst({
        where: { id: roleId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Rol de actividad no encontrado" });
      }
      const threshold =
        body.threshold !== undefined && Number.isInteger(body.threshold)
          ? Math.max(0, body.threshold)
          : existing.threshold;
      const type = body.type === "STREAK" || body.type === "MESSAGES"
        ? body.type
        : existing.type;
      await prisma.activityRole.update({
        where: { id: roleId },
        data: { threshold, type },
      });
      return reply.code(200).send({ ok: true });
    },
  );

  app.delete(
    "/guilds/:guildId/activity/roles/:roleId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, roleId } = request.params as {
        guildId: string;
        roleId: string;
      };
      const existing = await prisma.activityRole.findFirst({
        where: { id: roleId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Rol de actividad no encontrado" });
      }
      await prisma.activityRole.delete({ where: { id: roleId } });
      return reply.code(200).send({ ok: true });
    },
  );

  app.post(
    "/guilds/:guildId/activity/setup",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { runActivitySetup } = await import("@central-dev/bot/activity");
        const result = await runActivitySetup(guildId);
        return result as ActivitySetupResultDTO;
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({
          ok: false,
          reason,
          created: [],
          existing: [],
          registered: 0,
          assigned: 0,
        });
      }
    },
  );
}
