export interface TranscriptAttachmentInput {
  name: string;
  url: string;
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

function formatDate(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return value.toISOString().replace("T", " ").slice(0, 16);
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

function renderAttachments(
  attachments: TranscriptAttachmentInput[] | null | undefined,
): string {
  if (!attachments || attachments.length === 0) {
    return "";
  }
  const links = attachments
    .map(
      (att) =>
        `<a class="att" href="${escapeHtml(att.url)}" target="_blank" rel="noreferrer">${escapeHtml(att.name)}</a>`,
    )
    .join("");
  return `<div class="atts">${links}</div>`;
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
      return `<div class="msg"><div class="head">${avatar}<div class="meta2"><span class="author">${escapeHtml(authorLabel(message))}</span><span class="time">${formatDate(message.sentAt)}</span></div></div><div class="body">${escapeHtml(message.content)}</div>${renderAttachments(message.attachmentUrls)}</div>`;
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
  .body { white-space: pre-wrap; word-break: break-word; font-size: 14px; }
  .atts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .att { background: #232428; border: 1px solid #2b2d31; color: #c9cdfb; border-radius: 6px; padding: 4px 10px; font-size: 12px; text-decoration: none; }
  .att:hover { background: #2b2d31; }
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
      lines.push(message.content);
    }
    for (const att of message.attachmentUrls ?? []) {
      lines.push(`[Adjunto] ${att.name}: ${att.url}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
