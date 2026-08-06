import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  buildTranscriptHtml,
  buildTranscriptTxt,
  normalizeTranscriptAttachments,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function transcriptRoutes(app: FastifyInstance): Promise<void> {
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
