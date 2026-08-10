import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

interface MemberProfile {
  userName: string | null;
  userAvatarUrl: string | null;
}

async function resolveMemberProfiles(
  guildId: string,
  userIds: string[],
): Promise<Map<string, MemberProfile>> {
  const profiles = new Map<string, MemberProfile>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return profiles;

  try {
    const { getClient } = await import("@central-dev/bot/clientStore");
    const client = getClient();
    const guild = await client.guilds.fetch(guildId);
    const fetched = await guild.members.fetch({ user: unique });
    for (const member of fetched.values()) {
      profiles.set(member.id, {
        userName: member.displayName,
        userAvatarUrl: member.displayAvatarURL({ size: 64 }),
      });
    }
  } catch {
    void 0;
  }

  const missing = unique.filter((id) => !profiles.has(id));
  if (missing.length === 0) return profiles;

  const messages = await prisma.ticketMessage.findMany({
    where: {
      authorId: { in: missing },
      ticket: { guildId },
    },
    select: { authorId: true, authorName: true, authorAvatarUrl: true },
    orderBy: { sentAt: "desc" },
    take: missing.length * 3,
  });
  for (const message of messages) {
    if (profiles.has(message.authorId)) continue;
    profiles.set(message.authorId, {
      userName: message.authorName,
      userAvatarUrl: message.authorAvatarUrl,
    });
  }

  return profiles;
}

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
        .filter((entry) => entry.targetType === "SUGGESTION" && entry.targetId)
        .map((entry) => entry.targetId as string);
      const ticketIds = items
        .filter((entry) => entry.targetType === "TICKET" && entry.targetId)
        .map((entry) => entry.targetId as string);

      const profileIds: string[] = [];
      for (const entry of items) {
        if (entry.actorId) profileIds.push(entry.actorId);
        if (entry.targetType === "USER" && entry.targetId) {
          profileIds.push(entry.targetId);
        }
        const details = entry.details as Record<string, unknown> | null;
        const authorId = details?.authorId;
        if (typeof authorId === "string") profileIds.push(authorId);
      }

      const [suggestionRows, ticketRows, profiles] = await Promise.all([
        suggestionIds.length > 0
          ? prisma.suggestion.findMany({
              where: { id: { in: suggestionIds } },
              select: { id: true, title: true },
            })
          : Promise.resolve([]),
        ticketIds.length > 0
          ? prisma.ticket.findMany({
              where: { id: { in: ticketIds } },
              select: { id: true, reason: true, number: true },
            })
          : Promise.resolve([]),
        resolveMemberProfiles(guildId, profileIds),
      ]);

      const suggestionTitles = new Map(
        suggestionRows.map((suggestion) => [suggestion.id, suggestion.title]),
      );
      const ticketLabels = new Map(
        ticketRows.map((ticket) => [
          ticket.id,
          `${ticket.reason ?? "Ticket"} #${ticket.number}`,
        ]),
      );

      return {
        items: items.map((entry) => {
          const details = entry.details as Record<string, unknown> | null;
          const title = suggestionTitles.get(entry.targetId ?? "");
          const actor = entry.actorId
            ? profiles.get(entry.actorId)
            : undefined;
          const targetProfile =
            entry.targetType === "USER" && entry.targetId
              ? profiles.get(entry.targetId)
              : undefined;
          let targetLabel: string | null = null;
          if (entry.targetType === "SUGGESTION" && title) {
            targetLabel = title;
          } else if (entry.targetType === "TICKET" && entry.targetId) {
            targetLabel = ticketLabels.get(entry.targetId) ?? null;
          } else if (entry.targetType === "USER" && targetProfile?.userName) {
            targetLabel = targetProfile.userName;
          }

          return {
            id: entry.id,
            guildId: entry.guildId,
            actorId: entry.actorId,
            actorName: actor?.userName ?? null,
            actorAvatarUrl: actor?.userAvatarUrl ?? null,
            action: entry.action,
            targetType: entry.targetType,
            targetId: entry.targetId,
            targetLabel,
            targetName: targetProfile?.userName ?? null,
            targetAvatarUrl: targetProfile?.userAvatarUrl ?? null,
            details: title ? { ...(details ?? {}), title } : details,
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
