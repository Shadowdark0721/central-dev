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
      const suggestionIds = items
        .filter(
          (entry) =>
            entry.targetType === "SUGGESTION" && entry.targetId,
        )
        .map((entry) => entry.targetId as string);
      let suggestionTitles = new Map<string, string>();
      if (suggestionIds.length > 0) {
        const suggestions = await prisma.suggestion.findMany({
          where: { id: { in: suggestionIds } },
          select: { id: true, title: true },
        });
        suggestionTitles = new Map(
          suggestions.map((suggestion) => [suggestion.id, suggestion.title]),
        );
      }
      return {
        items: items.map((entry) => {
          const details = entry.details as Record<string, unknown> | null;
          const title = suggestionTitles.get(entry.targetId ?? "");
          return {
            id: entry.id,
            guildId: entry.guildId,
            actorId: entry.actorId,
            action: entry.action,
            targetType: entry.targetType,
            targetId: entry.targetId,
            details: title
              ? { ...(details ?? {}), title }
              : details,
            createdAt: entry.createdAt.toISOString(),
          };
        }),
        total,
        page,
        pageSize,
      };
    },
  );
}
