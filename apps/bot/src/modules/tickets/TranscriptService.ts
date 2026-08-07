import { prisma } from "@central-dev/db";
import {
  AttachmentBuilder,
  type Guild,
  type TextChannel,
} from "discord.js";
import {
  TICKET_CHANNEL_FETCH_BATCH,
  TRANSCRIPT_MAX_FETCH_ROUNDS,
  buildTranscriptHtml,
  buildTranscriptTxt,
  normalizeTranscriptAttachments,
  ticketChannelSlug,
} from "@central-dev/shared";
import { logger } from "../../logger.js";

export class TranscriptService {
  async fetchAndStoreMessages(
    channel: TextChannel,
    ticketId: string,
  ): Promise<number> {
    const messages = await this.fetchAll(channel);
    if (messages.length === 0) {
      return 0;
    }

    const existing = await prisma.ticketMessage.findMany({
      where: { ticketId },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((row) => row.id));

    const rows = messages
      .filter((message) => !message.system)
      .filter((message) => !existingIds.has(message.id))
      .map((message) => ({
        id: message.id,
        ticketId,
        authorId: message.author.id,
        authorName: message.author.displayName,
        authorAvatarUrl: message.author.displayAvatarURL({ size: 64 }),
        content: message.content,
        attachmentUrls:
          message.attachments.size > 0
            ? [...message.attachments.values()].map((attachment) => ({
                name: attachment.name,
                url: attachment.url,
              }))
            : undefined,
        sentAt: message.createdAt,
      }));

    if (rows.length > 0) {
      await prisma.ticketMessage.createMany({ data: rows });
    }
    return rows.length;
  }

  async buildAndPublish(
    guild: Guild,
    channel: TextChannel,
    ticket: {
      id: string;
      number: number;
      openerId: string;
      reason: string | null;
    },
    closer?: { id: string; displayName: string },
  ): Promise<string> {
    await this.fetchAndStoreMessages(channel, ticket.id);
    const stored = await prisma.ticketMessage.findMany({
      where: { ticketId: ticket.id },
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
    let openerName: string | null = null;
    try {
      const opener = await guild.members.fetch(ticket.openerId);
      openerName = opener.displayName;
    } catch {
      void 0;
    }
    const closedAt = new Date();
    const label = ticket.reason ?? "Ticket";
    const slug = ticketChannelSlug(label);
    const transcriptTicket = {
      ...ticket,
      openerName,
      closedById: closer?.id ?? null,
      closedByName: closer?.displayName ?? null,
      closedAt,
    };
    const html = buildTranscriptHtml(transcriptTicket, messages);
    const txt = buildTranscriptTxt(transcriptTicket, messages);

    const guildRow = await prisma.guild.findUnique({ where: { id: guild.id } });
    if (guildRow?.transcriptChannelId) {
      try {
        const target = await guild.channels.fetch(
          guildRow.transcriptChannelId,
        );
        if (target?.isTextBased()) {
          const closerLine = closer
            ? ` · Cerrado por <@${closer.id}>`
            : "";
          await target.send({
            content: `Transcripcion de ${label} #${ticket.number}${closerLine}`,
            files: [
              new AttachmentBuilder(Buffer.from(html, "utf8"), {
                name: `ticket-${slug}-${ticket.number}.html`,
              }),
              new AttachmentBuilder(Buffer.from(txt, "utf8"), {
                name: `ticket-${slug}-${ticket.number}.txt`,
              }),
            ],
          });
        }
      } catch (err) {
        logger.error(err, "No se pudo publicar la transcripcion");
      }
    }

    return `/api/guilds/${guild.id}/transcripts/${ticket.id}`;
  }

  private async fetchAll(channel: TextChannel) {
    const all = [];
    let lastId: string | undefined;
    for (let round = 0; round < TRANSCRIPT_MAX_FETCH_ROUNDS; round++) {
      const batch = await channel.messages.fetch({
        limit: TICKET_CHANNEL_FETCH_BATCH,
        before: lastId,
      });
      if (batch.size === 0) {
        break;
      }
      all.push(...batch.values());
      lastId = batch.lastKey();
    }
    return all.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  }
}
