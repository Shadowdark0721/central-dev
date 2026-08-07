import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  activityRoleCreateSchema,
  activityRoleUpdateSchema,
} from "@central-dev/shared";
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
    "/guilds/:guildId/activity/streaks",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const stats = await prisma.memberStats.findMany({
        where: { guildId },
        orderBy: [
          { currentStreak: "desc" },
          { totalMessages: "desc" },
        ],
        take: 25,
      });
      return {
        items: stats.map((stat, index) => ({
          userId: stat.userId,
          userName: null,
          userAvatarUrl: null,
          totalMessages: stat.totalMessages,
          currentStreak: stat.currentStreak,
          longestStreak: stat.longestStreak,
          rank: index + 1,
        })),
        total: stats.length,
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
        messagesRoles: messagesRoles.map((role) => ({
          roleId: role.roleId,
          threshold: role.threshold,
          reached: totalMessages >= role.threshold,
        })),
        streakRoles: streakRoles.map((role) => ({
          roleId: role.roleId,
          threshold: role.threshold,
          reached: currentStreak >= role.threshold,
        })),
      } as ActivityProfileDTO;
    },
  );

  app.post(
    "/guilds/:guildId/activity/weekly",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { runActivityWeekly } = await import(
          "@central-dev/bot/activity"
        );
        return await runActivityWeekly(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason, announced: 0 });
      }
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

  app.post(
    "/guilds/:guildId/activity/roles",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = activityRoleCreateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const duplicate = await prisma.activityRole.findUnique({
        where: {
          guildId_type_threshold: {
            guildId,
            type: parsed.data.type,
            threshold: parsed.data.threshold,
          },
        },
      });
      if (duplicate) {
        return reply
          .code(409)
          .send({ error: "Ya existe un rol con ese tipo y umbral" });
      }
      const created = await prisma.activityRole.create({
        data: {
          guildId,
          roleId: parsed.data.roleId,
          type: parsed.data.type,
          threshold: parsed.data.threshold,
        },
      });
      return toRoleDTO(created);
    },
  );

  app.post(
    "/guilds/:guildId/activity/recalc",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { runActivityRecalc } = await import(
          "@central-dev/bot/activity"
        );
        return await runActivityRecalc(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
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
      const parsed = activityRoleUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.activityRole.findFirst({
        where: { id: roleId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Rol de actividad no encontrado" });
      }
      await prisma.activityRole.update({
        where: { id: roleId },
        data: {
          threshold: parsed.data.threshold ?? existing.threshold,
          type: parsed.data.type ?? existing.type,
        },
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
