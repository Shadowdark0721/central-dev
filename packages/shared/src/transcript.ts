export interface TranscriptTicketInput {
  number: number;
  openerId: string;
  reason: string | null;
}

export interface TranscriptMessageInput {
  authorId: string;
  content: string;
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

function formatDate(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 16);
}

export function buildTranscriptHtml(
  ticket: TranscriptTicketInput,
  messages: TranscriptMessageInput[],
): string {
  const rows = messages
    .map(
      (message) =>
        `<div class="msg"><div class="meta">${escapeHtml(message.authorId)} · ${formatDate(message.sentAt)}</div><div class="body">${escapeHtml(message.content)}</div></div>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Transcripcion Ticket #${ticket.number} - Central Dev</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; background: #1e1f22; color: #dbdee1; margin: 0; padding: 24px; }
  .wrap { max-width: 760px; margin: 0 auto; }
  h1 { color: #ffffff; border-bottom: 1px solid #2b2d31; padding-bottom: 12px; font-size: 22px; }
  .meta { color: #949ba4; font-size: 13px; margin-bottom: 16px; }
  .msg { background: #2b2d31; border-radius: 8px; padding: 10px 14px; margin-bottom: 8px; }
  .meta2 { color: #949ba4; font-size: 12px; margin-bottom: 4px; }
  .body { white-space: pre-wrap; word-break: break-word; }
  .footer { color: #949ba4; font-size: 12px; margin-top: 24px; text-align: center; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Transcripcion de Ticket #${ticket.number}</h1>
  <div class="meta">Abierto por: ${escapeHtml(ticket.openerId)} · Razon: ${escapeHtml(ticket.reason ?? "Sin razon")}</div>
  ${rows}
  <div class="footer">Generado por Central Dev</div>
</div>
</body>
</html>`;
}
