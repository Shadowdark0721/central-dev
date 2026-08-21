import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "@central-dev/db";
import {
  normalizeTranscriptAttachments,
  normalizeTranscriptEmbeds,
  normalizeTranscriptStickers,
  type TicketBlacklistDTO,
  type TicketBlacklistListDTO,
  type TicketStatusValue,
  type WarnUserDTO,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

const STATUSES: TicketStatusValue[] = ["OPEN", "CLAIMED", "CLOSED"];

function toTicketBlacklistDTO(row: {
  id: string;
  guildId: string;
  userId: string;
  reason: string | null;
  addedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}): TicketBlacklistDTO {
  return {
    id: row.id,
    guildId: row.guildId,
    userId: row.userId,
    reason: row.reason,
    addedById: row.addedById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function resolveBlacklistProfiles(
  guildId: string,
  userIds: string[],
): Promise<Map<string, WarnUserDTO>> {
  const profiles = new Map<string, WarnUserDTO>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return profiles;

  try {
    const { getClient } = await import("@central-dev/bot/clientStore");
    const client = getClient();
    await Promise.all(
      unique.map(async (userId) => {
        try {
          const user = await client.users.fetch(userId);
          profiles.set(userId, {
            username: user.globalName ?? user.username,
            avatar: user.avatar,
          });
        } catch {
          void 0;
        }
      }),
    );
  } catch {
    void 0;
  }
  void guildId;
  return profiles;
}

async function withOpenerProfiles<T extends { id: string; openerId: string }>(
  items: T[],
): Promise<
  Array<T & { openerName: string | null; openerAvatarUrl: string | null }>
> {
  if (items.length === 0) return [];
  const messages = await prisma.ticketMessage.findMany({
    where: {
      ticketId: { in: items.map((item) => item.id) },
      authorId: { in: items.map((item) => item.openerId) },
    },
    select: {
      ticketId: true,
      authorId: true,
      authorName: true,
      authorAvatarUrl: true,
    },
    orderBy: { sentAt: "asc" },
  });
  const byTicket = new Map<
    string,
    { openerName: string | null; openerAvatarUrl: string | null }
  >();
  for (const message of messages) {
    if (byTicket.has(message.ticketId)) continue;
    const ticket = items.find((item) => item.id === message.ticketId);
    if (!ticket || message.authorId !== ticket.openerId) continue;
    byTicket.set(message.ticketId, {
      openerName: message.authorName,
      openerAvatarUrl: message.authorAvatarUrl,
    });
  }
  return items.map((item) => ({
    ...item,
    openerName: byTicket.get(item.id)?.openerName ?? null,
    openerAvatarUrl: byTicket.get(item.id)?.openerAvatarUrl ?? null,
  }));
}

export async function ticketRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/tickets",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        status?: string;
        page?: string;
        pageSize?: string;
      };
      const status = STATUSES.includes(query.status as TicketStatusValue)
        ? (query.status as TicketStatusValue)
        : undefined;
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(
        50,
        Math.max(1, Number(query.pageSize) || 20),
      );

      const where = {
        guildId,
        ...(status ? { status } : {}),
      };

      const [rawItems, total] = await Promise.all([
        prisma.ticket.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.ticket.count({ where }),
      ]);
      const items = await withOpenerProfiles(rawItems);

      return { items, total, page, pageSize };
    },
  );

  app.get(
    "/guilds/:guildId/tickets/summary",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const [open, claimed, closed, total, reasons, tickets] =
        await Promise.all([
          prisma.ticket.count({
            where: { guildId, status: "OPEN" },
          }),
          prisma.ticket.count({
            where: { guildId, status: "CLAIMED" },
          }),
          prisma.ticket.count({
            where: { guildId, status: "CLOSED" },
          }),
          prisma.ticket.count({ where: { guildId } }),
          prisma.ticketReason.findMany({
            where: { guildId },
            orderBy: { sortOrder: "asc" },
          }),
          prisma.ticket.findMany({
            where: { guildId },
            select: { reasonId: true, number: true, status: true },
          }),
        ]);
      const byReason = reasons.map((reason) => {
        const active = tickets.filter(
          (ticket) =>
            ticket.reasonId === reason.id &&
            (ticket.status === "OPEN" || ticket.status === "CLAIMED"),
        );
        return {
          reasonId: reason.id,
          label: reason.label,
          emoji: reason.emoji,
          counter: reason.ticketCounter,
          open: active.length,
          numbers: active.map((ticket) => ticket.number).sort((a, b) => a - b),
        };
      });
      return { open, claimed, closed, total, byReason };
    },
  );

  app.get(
    "/guilds/:guildId/tickets/:ticketId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, ticketId } = request.params as {
        guildId: string;
        ticketId: string;
      };
      const ticket = await prisma.ticket.findFirst({
        where: { id: ticketId, guildId },
      });
      if (!ticket) {
        return reply.code(404).send({ error: "Ticket no encontrado" });
      }
      const stored = await prisma.ticketMessage.findMany({
        where: { ticketId },
        orderBy: { sentAt: "asc" },
      });
      const messages = stored.map((message) => ({
        id: message.id,
        authorId: message.authorId,
        authorName: message.authorName,
        authorAvatarUrl: message.authorAvatarUrl,
        content: message.content,
        attachmentUrls: normalizeTranscriptAttachments(message.attachmentUrls),
        stickerUrls: normalizeTranscriptStickers(message.stickerUrls),
        embeds: normalizeTranscriptEmbeds(message.embedsJson),
        sentAt: message.sentAt.toISOString(),
      }));
      const [enriched] = await withOpenerProfiles([ticket]);
      return { ...enriched, messages };
    },
  );

  app.get(
    "/guilds/:guildId/ticket-blacklist",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const [items, total] = await Promise.all([
        prisma.ticketBlacklist.findMany({
          where: { guildId },
          orderBy: { updatedAt: "desc" },
        }),
        prisma.ticketBlacklist.count({ where: { guildId } }),
      ]);
      const profiles = await resolveBlacklistProfiles(guildId, [
        ...items.map((row) => row.userId),
        ...items.map((row) => row.addedById ?? ""),
      ]);
      return {
        items: items.map((row) => ({
          ...toTicketBlacklistDTO(row),
          user: profiles.get(row.userId) ?? null,
          addedBy: row.addedById ? profiles.get(row.addedById) ?? null : null,
        })),
        total,
      } as TicketBlacklistListDTO;
    },
  );

  const blacklistBodySchema = z.object({
    userId: z.string().regex(/^\d{17,20}$/),
    reason: z.string().trim().max(500).optional().nullable(),
  });

  app.post(
    "/guilds/:guildId/ticket-blacklist",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = blacklistBodySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const actorId = request.session?.sub ?? null;
      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      });
      const row = await prisma.ticketBlacklist.upsert({
        where: {
          guildId_userId: {
            guildId,
            userId: parsed.data.userId,
          },
        },
        create: {
          guildId,
          userId: parsed.data.userId,
          reason: parsed.data.reason?.trim() || null,
          addedById: actorId,
        },
        update: {
          reason: parsed.data.reason?.trim() || null,
          addedById: actorId,
        },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId,
            action: "TICKET_BLACKLIST_ADDED",
            targetType: "USER",
            targetId: parsed.data.userId,
            details: { reason: row.reason },
          },
        })
        .catch(() => undefined);
      const profiles = await resolveBlacklistProfiles(guildId, [
        row.userId,
        row.addedById ?? "",
      ]);
      return {
        ...toTicketBlacklistDTO(row),
        user: profiles.get(row.userId) ?? null,
        addedBy: row.addedById ? profiles.get(row.addedById) ?? null : null,
      } as TicketBlacklistDTO;
    },
  );

  app.delete(
    "/guilds/:guildId/ticket-blacklist/:userId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      if (!/^\d{17,20}$/.test(userId)) {
        return reply.code(400).send({ error: "Usuario invalido" });
      }
      const existing = await prisma.ticketBlacklist.findUnique({
        where: { guildId_userId: { guildId, userId } },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Usuario no esta en la blacklist" });
      }
      await prisma.ticketBlacklist.delete({
        where: { id: existing.id },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId: request.session?.sub ?? null,
            action: "TICKET_BLACKLIST_REMOVED",
            targetType: "USER",
            targetId: userId,
          },
        })
        .catch(() => undefined);
      return { ok: true };
    },
  );
}
