export interface TranscriptAttachmentInput {
  name: string;
  url: string;
}

export interface TranscriptStickerInput {
  id: string;
  name: string;
  url: string;
  format?: number | null;
}

export interface TranscriptEmbedFieldInput {
  name: string;
  value: string;
  inline?: boolean;
}

export interface TranscriptEmbedInput {
  title?: string | null;
  description?: string | null;
  url?: string | null;
  color?: number | null;
  timestamp?: string | null;
  authorName?: string | null;
  authorIconUrl?: string | null;
  thumbnailUrl?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  footerText?: string | null;
  providerName?: string | null;
  fields?: TranscriptEmbedFieldInput[] | null;
}

export interface TranscriptTicketInput {
  number: number;
  openerId: string;
  openerName?: string | null;
  reason: string | null;
  closedById?: string | null;
  closedByName?: string | null;
  closedAt?: Date | string | null;
}

export interface TranscriptMessageInput {
  authorId: string;
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  content: string;
  attachmentUrls?: TranscriptAttachmentInput[] | null;
  stickerUrls?: TranscriptStickerInput[] | null;
  embeds?: TranscriptEmbedInput[] | null;
  sentAt: Date;
}

const HTML_ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPE[ch]);
}

const CUSTOM_EMOJI_RE = /<a?:[a-zA-Z0-9_]+:(\d{17,20})>/g;

function renderRichText(raw: string): string {
  let out = "";
  let last = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(CUSTOM_EMOJI_RE.source, "g");
  while ((match = re.exec(raw)) !== null) {
    out += linkify(escapeHtml(raw.slice(last, match.index)));
    const token = match[0];
    const animated = token.startsWith("<a:");
    const emojiId = match[1];
    out += `<img class="emoji" src="https://cdn.discordapp.com/emojis/${emojiId}.${animated ? "gif" : "png"}" alt="${escapeHtml(token)}" loading="lazy">`;
    last = match.index + token.length;
  }
  out += linkify(escapeHtml(raw.slice(last)));
  return out;
}

const URL_RE = /https?:\/\/[^\s<>"']+/g;

function linkify(escaped: string): string {
  return escaped.replace(
    URL_RE,
    (url) =>
      `<a class="link" href="${url}" target="_blank" rel="noreferrer">${url}</a>`,
  );
}

function plainEmojiText(raw: string): string {
  return raw.replace(/<a?:([a-zA-Z0-9_]+):\d{17,20}>/g, ":$1:");
}

function formatDate(date: Date | string): string {
  try {
    const value = typeof date === "string" ? new Date(date) : date;
    return value.toISOString().replace("T", " ").slice(0, 16);
  } catch {
    return String(date ?? "");
  }
}

function authorLabel(message: TranscriptMessageInput): string {
  return message.authorName ?? message.authorId;
}

export function normalizeTranscriptAttachments(
  value: unknown,
): TranscriptAttachmentInput[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const result: TranscriptAttachmentInput[] = [];
  for (const item of value) {
    if (
      typeof item === "object" &&
      item !== null &&
      "name" in item &&
      "url" in item &&
      typeof (item as { name: unknown }).name === "string" &&
      typeof (item as { url: unknown }).url === "string"
    ) {
      result.push({
        name: (item as { name: string }).name,
        url: (item as { url: string }).url,
      });
    }
  }
  return result.length > 0 ? result : null;
}

export function normalizeTranscriptStickers(
  value: unknown,
): TranscriptStickerInput[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const result: TranscriptStickerInput[] = [];
  for (const item of value) {
    if (
      typeof item === "object" &&
      item !== null &&
      "id" in item &&
      "name" in item &&
      "url" in item &&
      typeof (item as { id: unknown }).id === "string" &&
      typeof (item as { name: unknown }).name === "string" &&
      typeof (item as { url: unknown }).url === "string"
    ) {
      const sticker = item as {
        id: string;
        name: string;
        url: string;
        format?: unknown;
      };
      result.push({
        id: sticker.id,
        name: sticker.name,
        url: sticker.url,
        format:
          typeof sticker.format === "number" ? sticker.format : undefined,
      });
    }
  }
  return result.length > 0 ? result : null;
}

export function normalizeTranscriptEmbeds(
  value: unknown,
): TranscriptEmbedInput[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const pick = (key: string, source: Record<string, unknown>): unknown =>
    key in source ? source[key] : undefined;
  const result: TranscriptEmbedInput[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const source = item as Record<string, unknown>;
    const fields = Array.isArray(source.fields)
      ? (source.fields as Record<string, unknown>[])
          .filter(
            (field) =>
              typeof field.name === "string" &&
              typeof field.value === "string",
          )
          .map((field) => ({
            name: field.name as string,
            value: field.value as string,
            inline: field.inline === true,
          }))
      : undefined;
    result.push({
      title: typeof pick("title", source) === "string" ? (pick("title", source) as string) : undefined,
      description:
        typeof pick("description", source) === "string"
          ? (pick("description", source) as string)
          : undefined,
      url: typeof pick("url", source) === "string" ? (pick("url", source) as string) : undefined,
      color:
        typeof pick("color", source) === "number"
          ? (pick("color", source) as number)
          : undefined,
      timestamp:
        typeof pick("timestamp", source) === "string"
          ? (pick("timestamp", source) as string)
          : undefined,
      authorName:
        typeof pick("authorName", source) === "string"
          ? (pick("authorName", source) as string)
          : undefined,
      authorIconUrl:
        typeof pick("authorIconUrl", source) === "string"
          ? (pick("authorIconUrl", source) as string)
          : undefined,
      thumbnailUrl:
        typeof pick("thumbnailUrl", source) === "string"
          ? (pick("thumbnailUrl", source) as string)
          : undefined,
      imageUrl:
        typeof pick("imageUrl", source) === "string"
          ? (pick("imageUrl", source) as string)
          : undefined,
      videoUrl:
        typeof pick("videoUrl", source) === "string"
          ? (pick("videoUrl", source) as string)
          : undefined,
      footerText:
        typeof pick("footerText", source) === "string"
          ? (pick("footerText", source) as string)
          : undefined,
      providerName:
        typeof pick("providerName", source) === "string"
          ? (pick("providerName", source) as string)
          : undefined,
      fields,
    });
  }
  return result.length > 0 ? result : null;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i;

function renderAttachments(
  attachments: TranscriptAttachmentInput[] | null | undefined,
): string {
  if (!attachments || attachments.length === 0) {
    return "";
  }
  const items = attachments
    .map((att) => {
      const safeUrl = escapeHtml(att.url);
      const safeName = escapeHtml(att.name);
      if (IMAGE_EXT_RE.test(att.url)) {
        return `<a class="att" href="${safeUrl}" target="_blank" rel="noreferrer"><img class="att-img" src="${safeUrl}" alt="${safeName}" loading="lazy"><span>${safeName}</span></a>`;
      }
      return `<a class="att" href="${safeUrl}" target="_blank" rel="noreferrer">${safeName}</a>`;
    })
    .join("");
  return `<div class="atts">${items}</div>`;
}

function renderStickers(
  stickers: TranscriptStickerInput[] | null | undefined,
): string {
  if (!stickers || stickers.length === 0) {
    return "";
  }
  const items = stickers
    .map((sticker) => {
      const preview =
        sticker.format === 3
          ? `https://cdn.discordapp.com/stickers/${sticker.id}.png`
          : sticker.url;
      return `<img class="sticker" src="${escapeHtml(preview)}" alt="${escapeHtml(sticker.name)}" title="${escapeHtml(sticker.name)}" loading="lazy">`;
    })
    .join("");
  return `<div class="stickers">${items}</div>`;
}

function renderEmbedFields(
  fields: TranscriptEmbedFieldInput[] | null | undefined,
): string {
  if (!fields || fields.length === 0) {
    return "";
  }
  const rows = fields
    .map((field) => {
      const inline = field.inline ? " inline" : "";
      return `<div class="embed-field${inline}"><span class="embed-field-name">${renderRichText(field.name)}</span><span class="embed-field-value">${renderRichText(field.value)}</span></div>`;
    })
    .join("");
  return `<div class="embed-fields">${rows}</div>`;
}

function renderEmbed(embed: TranscriptEmbedInput): string {
  const color = embed.color ? ` border-color:#${embed.color.toString(16).padStart(6, "0")}` : "";
  const author = embed.authorName
    ? `<div class="embed-author">${embed.authorIconUrl ? `<img class="embed-author-icon" src="${escapeHtml(embed.authorIconUrl)}" alt="" loading="lazy">` : ""}<span>${escapeHtml(embed.authorName)}</span></div>`
    : "";
  const title = embed.title
    ? embed.url
      ? `<div class="embed-title"><a href="${escapeHtml(embed.url)}" target="_blank" rel="noreferrer">${renderRichText(embed.title)}</a></div>`
      : `<div class="embed-title">${renderRichText(embed.title)}</div>`
    : "";
  const description = embed.description
    ? `<div class="embed-description">${renderRichText(embed.description)}</div>`
    : "";
  const thumbnail = embed.thumbnailUrl
    ? `<img class="embed-thumbnail" src="${escapeHtml(embed.thumbnailUrl)}" alt="" loading="lazy">`
    : "";
  const media = embed.videoUrl
    ? `<video class="embed-video" src="${escapeHtml(embed.videoUrl)}" controls playsinline></video>`
    : embed.imageUrl
      ? `<img class="embed-image" src="${escapeHtml(embed.imageUrl)}" alt="" loading="lazy">`
      : "";
  const footer = embed.footerText
    ? `<div class="embed-footer">${escapeHtml(embed.footerText)}${embed.timestamp ? ` · ${formatDate(embed.timestamp)}` : ""}</div>`
    : "";
  return `<div class="embed${color}"><div class="embed-body">${author}${title}${description}${renderEmbedFields(embed.fields)}${footer}</div>${thumbnail}${media}</div>`;
}

function renderEmbeds(embeds: TranscriptEmbedInput[] | null | undefined): string {
  if (!embeds || embeds.length === 0) {
    return "";
  }
  return `<div class="embeds">${embeds.map(renderEmbed).join("")}</div>`;
}

export function buildTranscriptHtml(
  ticket: TranscriptTicketInput,
  messages: TranscriptMessageInput[],
): string {
  const rows = messages
    .map((message) => {
      const avatar = message.authorAvatarUrl
        ? `<img class="avatar" src="${escapeHtml(message.authorAvatarUrl)}" alt="" />`
        : `<span class="avatar avatar--fallback">${escapeHtml((message.authorName ?? message.authorId).slice(0, 1).toUpperCase())}</span>`;
      return `<div class="msg"><div class="head">${avatar}<div class="meta2"><span class="author">${escapeHtml(authorLabel(message))}</span><span class="time">${formatDate(message.sentAt)}</span></div></div><div class="body">${renderRichText(message.content)}</div>${renderStickers(message.stickerUrls)}${renderAttachments(message.attachmentUrls)}${renderEmbeds(message.embeds)}</div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Transcripcion Ticket #${ticket.number} - Central Dev</title>
<style>
  body { font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif; background: #1e1f22; color: #dbdee1; margin: 0; padding: 24px; }
  .wrap { max-width: 760px; margin: 0 auto; }
  h1 { color: #ffffff; border-bottom: 1px solid #2b2d31; padding-bottom: 12px; font-size: 22px; }
  .meta { color: #949ba4; font-size: 13px; margin-bottom: 16px; }
  .msg { background: #2b2d31; border-radius: 8px; padding: 10px 14px; margin-bottom: 8px; }
  .head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
  .avatar { width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; }
  .avatar--fallback { display: inline-flex; align-items: center; justify-content: center; background: #5865f2; color: #fff; font-weight: 700; font-size: 14px; }
  .meta2 { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .author { color: #949ba4; font-size: 13px; font-weight: 600; }
  .time { color: #6d7278; font-size: 12px; }
  .body { white-space: pre-wrap; word-break: break-word; font-size: 14px; line-height: 1.45; }
  .body .emoji { width: 22px; height: 22px; vertical-align: -5px; }
  .body .link { color: #00a8fc; text-decoration: none; }
  .body .link:hover { text-decoration: underline; }
  .stickers { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .sticker { width: 140px; height: 140px; object-fit: contain; background: #232428; border-radius: 12px; padding: 6px; }
  .atts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .att { background: #232428; border: 1px solid #2b2d31; color: #c9cdfb; border-radius: 6px; padding: 4px 10px; font-size: 12px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
  .att:hover { background: #2b2d31; }
  .att-img { max-width: 260px; max-height: 200px; border-radius: 6px; display: block; }
  .embeds { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
  .embed { background: #232428; border-left: 4px solid #5865f2; border-radius: 6px; padding: 10px 12px; display: flex; gap: 12px; }
  .embed-body { flex: 1; min-width: 0; }
  .embed-author { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #fff; margin-bottom: 4px; }
  .embed-author-icon { width: 20px; height: 20px; border-radius: 50%; }
  .embed-title { font-size: 14px; font-weight: 700; color: #fff; margin-bottom: 4px; }
  .embed-title a { color: #00a8fc; text-decoration: none; }
  .embed-title a:hover { text-decoration: underline; }
  .embed-description { font-size: 13px; color: #dbdee1; white-space: pre-wrap; word-break: break-word; }
  .embed-description .emoji { width: 18px; height: 18px; vertical-align: -4px; }
  .embed-fields { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 6px; }
  .embed-field { display: flex; flex-direction: column; gap: 2px; min-width: 120px; }
  .embed-field.inline { flex: 1 1 33%; }
  .embed-field-name { font-size: 12px; font-weight: 700; color: #fff; }
  .embed-field-value { font-size: 12px; color: #dbdee1; white-space: pre-wrap; word-break: break-word; }
  .embed-footer { font-size: 11px; color: #6d7278; margin-top: 6px; }
  .embed-thumbnail { width: 64px; height: 64px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
  .embed-image { max-width: 100%; max-height: 320px; object-fit: contain; border-radius: 6px; }
  .embed-video { max-width: 100%; max-height: 320px; border-radius: 6px; }
  .footer { color: #949ba4; font-size: 12px; margin-top: 24px; text-align: center; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Transcripcion de Ticket #${ticket.number}</h1>
  <div class="meta">Abierto por: ${escapeHtml(ticket.openerName ?? ticket.openerId)} · Razon: ${escapeHtml(ticket.reason ?? "Sin razon")}${ticket.closedById ? ` · Cerrado por: ${escapeHtml(ticket.closedByName ?? ticket.closedById)}` : ""}${ticket.closedAt ? ` · Cierre: ${formatDate(ticket.closedAt)}` : ""}</div>
  ${rows}
  <div class="footer">Generado por Central Dev</div>
</div>
</body>
</html>`;
}

export function buildTranscriptTxt(
  ticket: TranscriptTicketInput,
  messages: TranscriptMessageInput[],
): string {
  const lines: string[] = [];
  lines.push(`Transcripcion de Ticket #${ticket.number}`);
  lines.push(`Abierto por: ${ticket.openerName ?? ticket.openerId}`);
  lines.push(`Razon: ${ticket.reason ?? "Sin razon"}`);
  if (ticket.closedById) {
    lines.push(`Cerrado por: ${ticket.closedByName ?? ticket.closedById}`);
  }
  if (ticket.closedAt) {
    lines.push(`Cierre: ${formatDate(ticket.closedAt)}`);
  }
  lines.push(`Generado por Central Dev`);
  lines.push("=".repeat(52));
  lines.push("");
  for (const message of messages) {
    lines.push(
      `[${formatDate(message.sentAt)}] ${authorLabel(message)} (${message.authorId})`,
    );
    if (message.content) {
      lines.push(plainEmojiText(message.content));
    }
    for (const sticker of message.stickerUrls ?? []) {
      lines.push(`[Sticker] ${sticker.name}: ${sticker.url}`);
    }
    for (const att of message.attachmentUrls ?? []) {
      lines.push(`[Adjunto] ${att.name}: ${att.url}`);
    }
    for (const embed of message.embeds ?? []) {
      const parts = [
        embed.title,
        embed.description,
        embed.authorName,
        embed.imageUrl,
        embed.videoUrl,
        embed.url,
      ].filter(Boolean);
      lines.push(`[Embed] ${parts.join(" - ")}`);
      for (const field of embed.fields ?? []) {
        lines.push(`  ${field.name}: ${plainEmojiText(field.value)}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}
