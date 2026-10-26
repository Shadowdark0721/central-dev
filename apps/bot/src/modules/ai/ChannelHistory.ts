import type { Message } from "discord.js";

export type HistoryChannel = {
  messages: {
    fetch: (options: { limit: number; before?: string }) => Promise<{
      size: number;
      values: () => IterableIterator<Message>;
    }>;
  };
};

export type HistoryResult = {
  text: string;
  count: number;
  oldest: Date | null;
};

const TIMEZONE = process.env.AI_TIMEZONE?.trim() || "America/Argentina/Buenos_Aires";

function timeZoneOffsetMs(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;
  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour) % 24,
    Number(values.minute),
    Number(values.second),
  );
  return asUtc - date.getTime();
}

export function startOfToday(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;
  const wallClock = new Date(
    `${values.year}-${values.month}-${values.day}T00:00:00.000Z`,
  );
  return new Date(wallClock.getTime() - timeZoneOffsetMs(wallClock));
}

function clock(date: Date): string {
  return date.toLocaleTimeString("es-AR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatClock(date: Date): string {
  return clock(date);
}

export function formatHistory(messages: Message[], skipBots = false): string {
  const lines: string[] = [];
  for (const message of messages) {
    if (skipBots && message.author?.bot) continue;
    const content = (message.content ?? "").trim().replace(/\s+/g, " ");
    const markers: string[] = [];
    if (message.attachments.size > 0) markers.push(`[${message.attachments.size} adjunto]`);
    if (message.embeds.length > 0) markers.push("[embed]");
    const body = [content, ...markers].filter(Boolean).join(" ");
    if (!body) continue;
    const who = message.author?.bot ? `${message.author.username} (bot)` : message.author.username;
    lines.push(`[${clock(new Date(message.createdTimestamp))}] ${who}: ${body.slice(0, 300)}`);
  }
  return lines.join("\n");
}

export async function readChannelHistory(
  channel: HistoryChannel,
  options: {
    limit?: number;
    sinceMs?: number;
    maxChars?: number;
    skipBots?: boolean;
    filter?: (message: Message) => boolean;
  } = {},
): Promise<HistoryResult> {
  const limit = options.limit ?? 150;
  const sinceMs = options.sinceMs ?? null;
  const maxChars = options.maxChars ?? 12_000;
  const collected: Message[] = [];
  let before: string | undefined;
  let reachedBoundary = false;

  while (collected.length < limit && !reachedBoundary) {
    const pageSize = Math.min(100, limit - collected.length);
    const batch = await channel.messages
      .fetch({ limit: pageSize, ...(before ? { before } : {}) })
      .catch(() => null);
    if (!batch || batch.size === 0) break;
    const ordered = Array.from(batch.values());
    for (const message of ordered) {
      if (sinceMs !== null && message.createdTimestamp < sinceMs) {
        reachedBoundary = true;
        break;
      }
      if (options.filter && !options.filter(message)) continue;
      collected.push(message);
    }
    const oldest = ordered[ordered.length - 1];
    if (!oldest) break;
    before = oldest.id;
    if (ordered.length < pageSize) break;
  }

  const ascending = collected.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  let text = formatHistory(ascending, options.skipBots === true);
  if (text.length > maxChars) {
    const lines = text.split("\n");
    while (lines.length > 0 && lines.join("\n").length > maxChars) lines.shift();
    text = lines.join("\n");
  }
  return {
    text,
    count: ascending.length,
    oldest: ascending[0] ? new Date(ascending[0].createdTimestamp) : null,
  };
}
