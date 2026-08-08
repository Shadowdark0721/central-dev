import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  type Attachment,
  type Embed,
  type Guild,
  type Message,
  type Sticker,
  type TextChannel,
} from "discord.js";
import {
  TICKET_CHANNEL_FETCH_BATCH,
  TRANSCRIPT_MAX_FETCH_ROUNDS,
  buildTranscriptHtml,
  buildTranscriptTxt,
  normalizeTranscriptAttachments,
  normalizeTranscriptEmbeds,
  normalizeTranscriptStickers,
  ticketChannelSlug,
  type TranscriptEmbedInput,
  type TranscriptStickerInput,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import { config } from "../../env.js";

function resolveMentions(message: Message): string {
  let content = message.content;
  const users = message.mentions.users;
  for (const [id, user] of users) {
    const name = user.partial ? (user.username ?? id) : (user.displayName ?? user.username ?? id);
    content = content.split(`<@${id}>`).join(`@${name}`);
    content = content.split(`<@!${id}>`).join(`@${name}`);
  }
  const roles = message.mentions.roles;
  for (const [id, role] of roles) {
    const name = role.name ?? id;
    content = content.split(`<@&${id}>`).join(`@${name}`);
  }
  const channels = message.mentions.channels;
  for (const [id, channel] of channels) {
    const channelName = (channel as { name?: string }).name;
    const name = typeof channelName === "string" ? channelName : id;
    content = content.split(`<#${id}>`).join(`#${name}`);
  }
  return content;
}

function toStickerInput(sticker: Sticker): TranscriptStickerInput {
  return {
    id: sticker.id,
    name: sticker.name,
    url: sticker.url,
    format: typeof sticker.format === "number" ? sticker.format : undefined,
  };
}

function toEmbedInput(raw: Embed): TranscriptEmbedInput | null {
  const src = raw as unknown as Record<string, unknown>;
  const str = (key: string): string | undefined =>
    typeof src[key] === "string" ? (src[key] as string) : undefined;
  const author = src.author as Record<string, unknown> | undefined;
  const thumbnail = src.thumbnail as Record<string, unknown> | undefined;
  const image = src.image as Record<string, unknown> | undefined;
  const video = src.video as Record<string, unknown> | undefined;
  const footer = src.footer as Record<string, unknown> | undefined;
  const provider = src.provider as Record<string, unknown> | undefined;
  const fields = Array.isArray(src.fields)
    ? (src.fields as Record<string, unknown>[])
        .filter(
          (field) =>
            typeof field.name === "string" && typeof field.value === "string",
        )
        .map((field) => ({
          name: field.name as string,
          value: field.value as string,
          inline: field.inline === true,
        }))
    : undefined;
  return {
    title: str("title"),
    description: str("description"),
    url: str("url"),
    color: typeof src.color === "number" ? src.color : undefined,
    timestamp: str("timestamp"),
    authorName: author && typeof author.name === "string" ? author.name : undefined,
    authorIconUrl:
      author && typeof author.icon_url === "string"
        ? author.icon_url
        : author && typeof author.iconURL === "string"
          ? author.iconURL
          : undefined,
    thumbnailUrl:
      thumbnail && typeof thumbnail.url === "string" ? thumbnail.url : undefined,
    imageUrl: image && typeof image.url === "string" ? image.url : undefined,
    videoUrl: video && typeof video.url === "string" ? video.url : undefined,
    footerText: footer && typeof footer.text === "string" ? footer.text : undefined,
    providerName:
      provider && typeof provider.name === "string" ? provider.name : undefined,
    fields,
  };
}

function toAttachmentInput(attachment: Attachment): { name: string; url: string } {
  return { name: attachment.name, url: attachment.url };
}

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
      .map((message) => {
        const stickers =
          message.stickers.size > 0
            ? [...message.stickers.values()].map(toStickerInput)
            : null;
        const embeds =
          message.embeds.length > 0
            ? message.embeds.map(toEmbedInput).filter(Boolean)
            : null;
        return {
          id: message.id,
          ticketId,
          authorId: message.author.id,
          authorName: message.author.displayName,
          authorAvatarUrl: message.author.displayAvatarURL({ size: 64 }),
          content: resolveMentions(message),
          attachmentUrls:
            message.attachments.size > 0
              ? [...message.attachments.values()].map(toAttachmentInput)
              : undefined,
          stickerUrls: stickers ? JSON.parse(JSON.stringify(stickers)) : undefined,
          embedsJson: embeds ? JSON.parse(JSON.stringify(embeds)) : undefined,
          sentAt: message.createdAt,
        };
      });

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
      attachmentUrls: normalizeTranscriptAttachments(message.attachmentUrls),
      stickerUrls: normalizeTranscriptStickers(message.stickerUrls),
      embeds: normalizeTranscriptEmbeds(message.embedsJson),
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
          const publicUrl = config.publicUrl;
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
            components: publicUrl
              ? [
                  new ActionRowBuilder<ButtonBuilder>().addComponents(
                    new ButtonBuilder()
                      .setLabel("Ver transcripcion")
                      .setStyle(ButtonStyle.Link)
                      .setURL(`${publicUrl}/t/${ticket.id}`),
                  ),
                ]
              : undefined,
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
