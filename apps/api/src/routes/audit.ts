import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function auditRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/audit",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        page?: string;
        pageSize?: string;
        category?: string;
        userId?: string;
      };
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
      const where: Prisma.AuditLogWhereInput = { guildId };
      if (query.category) {
        where.action = { startsWith: `${query.category}_` };
      }
      if (query.userId) {
        where.actorId = query.userId;
      }
      const [items, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.auditLog.count({ where }),
      ]);
      return {
        items: items.map((entry) => ({
          id: entry.id,
          guildId: entry.guildId,
          actorId: entry.actorId,
          action: entry.action,
          targetType: entry.targetType,
          targetId: entry.targetId,
          details:
            entry.details as Record<string, unknown> | null,
          createdAt: entry.createdAt.toISOString(),
        })),
        total,
        page,
        pageSize,
      };
    },
  );
}
