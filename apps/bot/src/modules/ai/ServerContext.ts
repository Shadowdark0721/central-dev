import type { Guild, GuildMember, GuildTextBasedChannel, Message } from "discord.js";
import { normalizeWords } from "./AiPermissions.js";

type ChannelInfo = { name: string | null; isThread: () => boolean };

export function buildServerContext(
  guild: Guild,
  channel: ChannelInfo | null,
): string {
  const lines = [`Servidor: ${guild.name} (${guild.memberCount} miembros)`];

  const channels = guild.channels.cache
    .filter((entry) => entry.isTextBased() && !entry.isThread())
    .map((entry) => `#${entry.name}`)
    .slice(0, 25);
  if (channels.length > 0) lines.push(`Canales: ${channels.join(", ")}`);

  if (channel) {
    const kind = channel.isThread() ? "hilo" : "canal";
    lines.push(`Canal actual: #${channel.name ?? "sin-nombre"} (${kind})`);
  }

  return lines.join("\n");
}

export type ImagePayload = { mimeType: string; data: string };

export async function collectImages(
  attachments: Iterable<{ contentType: string | null; size: number; url: string }>,
  limit = 2,
): Promise<ImagePayload[]> {
  const images: ImagePayload[] = [];
  for (const attachment of attachments) {
    if (images.length >= limit) break;
    const type = attachment.contentType ?? "";
    if (!type.startsWith("image/")) continue;
    if (attachment.size > 3_000_000) continue;
    const response = await fetch(attachment.url).catch(() => null);
    if (!response || !response.ok) continue;
    const buffer = Buffer.from(await response.arrayBuffer());
    images.push({ mimeType: type, data: buffer.toString("base64") });
  }
  return images;
}

type RecentMessagesChannel = {
  messages: {
    fetch: (options: { limit: number }) => Promise<{ values: () => IterableIterator<Message> }>;
  };
};

export function canReadMessages(channel: unknown): channel is RecentMessagesChannel {
  if (typeof channel !== "object" || channel === null) return false;
  return "messages" in channel;
}

function searchTerms(query: string): string[] {
  return normalizeWords(query)
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 2)
    .slice(0, 4);
}

export async function searchRecentMessages(
  channel: RecentMessagesChannel,
  query: string,
  limit = 100,
): Promise<string | null> {
  const terms = searchTerms(query);
  if (terms.length === 0) return null;
  const fetched = await channel.messages.fetch({ limit }).catch(() => null);
  if (!fetched) return null;
  const hits: Message[] = [];
  for (const message of fetched.values()) {
    if (message.author.bot || !message.content) continue;
    const text = normalizeWords(message.content);
    if (terms.some((term) => text.includes(term))) hits.push(message);
  }
  if (hits.length === 0) return null;
  return hits
    .slice(0, 3)
    .map(
      (message) =>
        `- ${message.author.username}: ${message.content
          .slice(0, 150)
          .replace(/\s+/g, " ")} (${message.url})`,
    )
    .join("\n");
}

export async function searchGuild(
  guild: Guild,
  member: GuildMember,
  query: string,
  options: { channelLimit?: number; perChannel?: number; hits?: number } = {},
): Promise<string | null> {
  const terms = searchTerms(query);
  if (terms.length === 0) return null;
  const channelLimit = options.channelLimit ?? 12;
  const perChannel = options.perChannel ?? 50;
  const maxHits = options.hits ?? 5;
  const me = guild.members.me;

  const channels = Array.from(
    guild.channels.cache
      .filter((channel): channel is GuildTextBasedChannel => channel.isTextBased() && !channel.isThread())
      .filter((channel) => Boolean(channel.permissionsFor(member)?.has("ViewChannel")))
      .filter((channel) =>
        me
          ? Boolean(channel.permissionsFor(me)?.has("ViewChannel")) &&
            Boolean(channel.permissionsFor(me)?.has("ReadMessageHistory"))
          : false,
      )
      .sort(
        (a, b) =>
          (b.lastMessage?.createdTimestamp ?? 0) - (a.lastMessage?.createdTimestamp ?? 0),
      )
      .values(),
  ).slice(0, channelLimit);

  const found: string[] = [];
  for (const channel of channels) {
    if (found.length >= maxHits) break;
    const batch = await channel.messages.fetch({ limit: perChannel }).catch(() => null);
    if (!batch) continue;
    for (const message of batch.values()) {
      if (found.length >= maxHits) break;
      if (message.author.bot || !message.content) continue;
      const text = normalizeWords(message.content);
      if (!terms.some((term) => text.includes(term))) continue;
      found.push(
        `- #${channel.name} | ${message.author.username}: ${message.content
          .slice(0, 140)
          .replace(/\s+/g, " ")} (${message.url})`,
      );
    }
  }

  return found.length > 0 ? found.join("\n") : null;
}
