import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

interface MemberProfile {
  userName: string | null;
  userAvatarUrl: string | null;
}

async function getBotGuild(guildId: string) {
  const { getClient } = await import("@central-dev/bot/clientStore");
  const client = getClient();
  const guild = await client.guilds.fetch(guildId);
  return { client, guild };
}

async function resolveMemberProfiles(
  guildId: string,
  userIds: string[],
): Promise<Map<string, MemberProfile>> {
  const profiles = new Map<string, MemberProfile>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return profiles;

  let client: Awaited<ReturnType<typeof getBotGuild>>["client"] | null = null;
  let guild: Awaited<ReturnType<typeof getBotGuild>>["guild"] | null = null;
  try {
    const bot = await getBotGuild(guildId);
    client = bot.client;
    guild = bot.guild;
  } catch {
    void 0;
  }

  if (guild && client) {
    await Promise.all(
      unique.map(async (userId) => {
        try {
          const member = await guild!.members.fetch(userId);
          profiles.set(userId, {
            userName: member.displayName,
            userAvatarUrl: member.displayAvatarURL({ size: 64 }),
          });
          return;
        } catch {
          void 0;
        }
        try {
          const user = await client!.users.fetch(userId);
          profiles.set(userId, {
            userName: user.globalName ?? user.username,
            userAvatarUrl: user.displayAvatarURL({ size: 64 }),
          });
        } catch {
          void 0;
        }
      }),
    );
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
    take: Math.max(missing.length * 5, 20),
  });
  for (const message of messages) {
    if (profiles.has(message.authorId)) continue;
    if (!message.authorName && !message.authorAvatarUrl) continue;
    profiles.set(message.authorId, {
      userName: message.authorName,
      userAvatarUrl: message.authorAvatarUrl,
    });
  }

  return profiles;
}

async function resolveRoleNames(
  guildId: string,
  roleIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(roleIds.filter(Boolean))];
  if (unique.length === 0) return names;

  try {
    const { guild } = await getBotGuild(guildId);
    if (guild.roles.cache.size < 2) {
      await guild.roles.fetch().catch(() => null);
    }
    await Promise.all(
      unique.map(async (roleId) => {
        const cached = guild.roles.cache.get(roleId);
        if (cached) {
          names.set(roleId, cached.name);
          return;
        }
        const role = await guild.roles.fetch(roleId).catch(() => null);
        if (role) names.set(roleId, role.name);
      }),
    );
  } catch {
    void 0;
  }

  return names;
}

async function resolveChannelNames(
  guildId: string,
  channelIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(channelIds.filter(Boolean))];
  if (unique.length === 0) return names;

  try {
    const { guild } = await getBotGuild(guildId);
    await Promise.all(
      unique.map(async (channelId) => {
        const cached = guild.channels.cache.get(channelId);
        if (cached) {
          names.set(channelId, cached.name);
          return;
        }
        const channel = await guild.channels.fetch(channelId).catch(() => null);
        if (channel && "name" in channel && typeof channel.name === "string") {
          names.set(channelId, channel.name);
        }
      }),
    );
  } catch {
    void 0;
  }

  return names;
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
      const roleIds: string[] = [];
      const channelIds: string[] = [];
      for (const entry of items) {
        if (entry.actorId) profileIds.push(entry.actorId);
        if (entry.targetType === "USER" && entry.targetId) {
          profileIds.push(entry.targetId);
        }
        if (entry.targetType === "ROLE" && entry.targetId) {
          roleIds.push(entry.targetId);
        }
        if (entry.targetType === "CHANNEL" && entry.targetId) {
          channelIds.push(entry.targetId);
        }
        const details = entry.details as Record<string, unknown> | null;
        if (typeof details?.authorId === "string") {
          profileIds.push(details.authorId);
        }
        if (typeof details?.roleId === "string") {
          roleIds.push(details.roleId);
        }
        if (typeof details?.channelId === "string") {
          channelIds.push(details.channelId);
        }
      }

      const [suggestionRows, ticketRows, profiles, roleNames, channelNames] =
        await Promise.all([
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
          resolveRoleNames(guildId, roleIds),
          resolveChannelNames(guildId, channelIds),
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

          let enrichedDetails = details;
          if (details) {
            const next = { ...details };
            if (typeof details.roleId === "string") {
              const roleName = roleNames.get(details.roleId);
              if (roleName) next.roleName = roleName;
            }
            if (typeof details.channelId === "string") {
              const channelName = channelNames.get(details.channelId);
              if (channelName) next.channelName = channelName;
            }
            if (typeof details.authorId === "string") {
              const author = profiles.get(details.authorId);
              if (author?.userName) next.authorName = author.userName;
            }
            if (title) next.title = title;
            enrichedDetails = next;
          } else if (title) {
            enrichedDetails = { title };
          }

          let targetLabel: string | null = null;
          if (entry.targetType === "SUGGESTION" && title) {
            targetLabel = title;
          } else if (entry.targetType === "TICKET" && entry.targetId) {
            targetLabel = ticketLabels.get(entry.targetId) ?? null;
          } else if (entry.targetType === "USER" && targetProfile?.userName) {
            targetLabel = targetProfile.userName;
          } else if (entry.targetType === "ROLE" && entry.targetId) {
            targetLabel = roleNames.get(entry.targetId) ?? null;
          } else if (entry.targetType === "CHANNEL" && entry.targetId) {
            targetLabel = channelNames.get(entry.targetId) ?? null;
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
            details: enrichedDetails,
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
