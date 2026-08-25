import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

async function getBotGuild(guildId: string) {
  const { getClient } = await import("@central-dev/bot/clientStore");
  const client = getClient();
  const guild = await client.guilds.fetch(guildId);
  return { client, guild };
}

async function resolveChannelNames(
  guildId: string,
  channelIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(channelIds.filter(Boolean))];
  if (unique.length === 0) {
    return names;
  }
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

function parseJsonArray(value: unknown): unknown[] | null {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function deletedMessagesRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.get(
    "/guilds/:guildId/deleted-messages",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        page?: string;
        pageSize?: string;
        authorId?: string;
        channelId?: string;
        from?: string;
        to?: string;
        saved?: string;
        kind?: string;
      };
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
      const where: Prisma.DeletedMessageWhereInput = { guildId };
      if (query.authorId) {
        where.authorId = query.authorId;
      }
      if (query.channelId) {
        where.channelId = query.channelId;
      }
      if (query.kind) {
        where.kind = query.kind;
      }
      if (query.saved === "true") {
        where.saved = true;
      } else if (query.saved === "false") {
        where.saved = false;
      }
      const from = query.from ? new Date(query.from) : null;
      const to = query.to ? new Date(query.to) : null;
      const createdAt: Prisma.DateTimeFilter = {};
      if (from && !Number.isNaN(from.getTime())) {
        createdAt.gte = from;
      }
      if (to && !Number.isNaN(to.getTime())) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        createdAt.lte = end;
      }
      if (createdAt.gte || createdAt.lte) {
        where.createdAt = createdAt;
      }

      const [items, total] = await Promise.all([
        prisma.deletedMessage.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.deletedMessage.count({ where }),
      ]);

      const channelNames = await resolveChannelNames(
        guildId,
        items.map((item) => item.channelId),
      );

      return {
        items: items.map((item) => ({
          id: item.id,
          guildId: item.guildId,
          channelId: item.channelId,
          channelName: channelNames.get(item.channelId) ?? null,
          messageId: item.messageId,
          kind: item.kind,
          bulkCount: item.bulkCount,
          authorId: item.authorId,
          authorName: item.authorName,
          authorAvatarUrl: item.authorAvatarUrl,
          deletedById: item.deletedById,
          deletedByName: item.deletedByName,
          deletedByAvatarUrl: item.deletedByAvatarUrl,
          content: item.content,
          attachments: parseJsonArray(item.attachmentsJson),
          embeds: parseJsonArray(item.embedsJson),
          stickers: parseJsonArray(item.stickersJson),
          messageCreatedAt: item.messageCreatedAt?.toISOString() ?? null,
          createdAt: item.createdAt.toISOString(),
          expiresAt: item.expiresAt.toISOString(),
          saved: item.saved,
        })),
        total,
        page,
        pageSize,
      };
    },
  );

  app.delete(
    "/guilds/:guildId/deleted-messages/:id",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, id } = request.params as {
        guildId: string;
        id: string;
      };
      const actorId = request.session?.sub ?? null;
      const existing = await prisma.deletedMessage.findFirst({
        where: { id, guildId },
        select: { id: true, channelId: true, authorId: true, messageId: true },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      await prisma.deletedMessage.delete({ where: { id } });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId,
            action: "DELETED_MESSAGE_REMOVED",
            targetType: "MESSAGE",
            targetId: existing.messageId ?? existing.id,
            details: {
              channelId: existing.channelId,
              authorId: existing.authorId,
            },
          },
        })
        .catch(() => undefined);
      return { ok: true };
    },
  );

  app.post(
    "/guilds/:guildId/deleted-messages/:id/save",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, id } = request.params as {
        guildId: string;
        id: string;
      };
      const actorId = request.session?.sub ?? null;
      const body = (request.body ?? {}) as { saved?: boolean };
      const saved = body.saved === true;
      const existing = await prisma.deletedMessage.findFirst({
        where: { id, guildId },
        select: {
          id: true,
          channelId: true,
          authorId: true,
          messageId: true,
          saved: true,
        },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      await prisma.deletedMessage.update({
        where: { id },
        data: { saved },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId,
            action: saved
              ? "DELETED_MESSAGE_SAVED"
              : "DELETED_MESSAGE_UNSAVED",
            targetType: "MESSAGE",
            targetId: existing.messageId ?? existing.id,
            details: {
              channelId: existing.channelId,
              authorId: existing.authorId,
            },
          },
        })
        .catch(() => undefined);
      return { ok: true, saved };
    },
  );

  app.post(
    "/guilds/:guildId/deleted-messages/purge",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const actorId = request.session?.sub ?? null;
      const result = await prisma.deletedMessage.deleteMany({
        where: { guildId, saved: false },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId,
            action: "DELETED_MESSAGES_PURGED",
            targetType: "GUILD",
            targetId: guildId,
            details: { count: result.count },
          },
        })
        .catch(() => undefined);
      return { ok: true, removed: result.count };
    },
  );
}
