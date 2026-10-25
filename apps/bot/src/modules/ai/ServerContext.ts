import type { Collection, Guild, Message } from "discord.js";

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
    fetch: (options: { limit: number }) => Promise<Collection<string, Message>>;
  };
};

export function canReadMessages(channel: unknown): channel is RecentMessagesChannel {
  if (typeof channel !== "object" || channel === null) return false;
  return "messages" in channel;
}

export async function searchRecentMessages(
  channel: RecentMessagesChannel,
  query: string,
  limit = 100,
): Promise<string | null> {
  const terms = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 2)
    .slice(0, 4);
  if (terms.length === 0) return null;
  const fetched = await channel.messages.fetch({ limit }).catch(() => null);
  if (!fetched) return null;
  const hits = [...fetched.values()]
    .filter((message) => !message.author.bot && message.content.length > 0)
    .filter((message) => {
      const text = message.content.toLowerCase();
      return terms.some((term) => text.includes(term));
    })
    .slice(0, 3);
  if (hits.length === 0) return null;
  return hits
    .map(
      (message) =>
        `- ${message.author.username}: ${message.content
          .slice(0, 150)
          .replace(/\s+/g, " ")} (${message.url})`,
    )
    .join("\n");
}
