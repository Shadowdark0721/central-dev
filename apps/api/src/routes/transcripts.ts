import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  OWNER_DISCORD_USER_IDS,
  buildTranscriptHtml,
  buildTranscriptTxt,
  normalizeTranscriptAttachments,
  normalizeTranscriptEmbeds,
  normalizeTranscriptStickers,
  type TicketMessageDTO,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";
import {
  getGuildAdminRoleIds,
  memberHasAnyRole,
} from "../services/guildAdminAccess.js";

function toMessageDto(row: {
  id: string;
  authorId: string;
  authorName: string | null;
  authorAvatarUrl: string | null;
  content: string;
  attachmentUrls: unknown;
  stickerUrls: unknown;
  embedsJson: unknown;
  sentAt: Date;
}): TicketMessageDTO {
  return {
    id: row.id,
    authorId: row.authorId,
    authorName: row.authorName,
    authorAvatarUrl: row.authorAvatarUrl,
    content: row.content,
    attachmentUrls: normalizeTranscriptAttachments(row.attachmentUrls),
    stickerUrls: normalizeTranscriptStickers(row.stickerUrls),
    embeds: normalizeTranscriptEmbeds(row.embedsJson),
    sentAt: row.sentAt.toISOString(),
  };
}

async function canViewTranscript(
  userId: string,
  guildId: string,
): Promise<boolean> {
  const roleIds = await getGuildAdminRoleIds(guildId);
  return memberHasAnyRole(userId, guildId, roleIds);
}

export async function transcriptRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/transcripts/:ticketId",
    {
      config: {
        rateLimit: { max: 30, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const { ticketId } = request.params as { ticketId: string };
      if (!/^[\w-]{10,40}$/.test(ticketId)) {
        return reply.code(400).send({ error: "Id de transcripcion invalido" });
      }
      if (!request.session) {
        return reply.code(401).send({ error: "No autenticado" });
      }
      const ticket = await prisma.ticket.findUnique({
        where: { id: ticketId },
      });
      if (!ticket) {
        return reply.code(404).send({ error: "Transcripcion no encontrada" });
      }
      if (!OWNER_DISCORD_USER_IDS.includes(request.session.sub)) {
        const allowed = await canViewTranscript(
          request.session.sub,
          ticket.guildId,
        );
        if (!allowed) {
          return reply
            .code(403)
            .send({ error: "No tienes acceso a esta transcripcion" });
        }
      }
      const stored = await prisma.ticketMessage.findMany({
        where: { ticketId },
        orderBy: { sentAt: "asc" },
      });
      const openerMessage = stored.find(
        (row) => row.authorId === ticket.openerId,
      );
      return {
        ...ticket,
        openerName: openerMessage?.authorName ?? null,
        openerAvatarUrl: openerMessage?.authorAvatarUrl ?? null,
        messages: stored.map(toMessageDto),
      };
    },
  );

  app.get(
    "/guilds/:guildId/transcripts/:ticketId",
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
        authorId: message.authorId,
        authorName: message.authorName,
        authorAvatarUrl: message.authorAvatarUrl,
        content: message.content,
        attachmentUrls: normalizeTranscriptAttachments(
          message.attachmentUrls,
        ),
        stickerUrls: normalizeTranscriptStickers(message.stickerUrls),
        embeds: normalizeTranscriptEmbeds(message.embedsJson),
        sentAt: message.sentAt,
      }));
      const query = request.query as { format?: string };
      if (query.format === "txt") {
        reply.type("text/plain; charset=utf-8");
        return buildTranscriptTxt(ticket, messages);
      }
      reply.type("text/html; charset=utf-8");
      return buildTranscriptHtml(ticket, messages);
    },
  );
}
