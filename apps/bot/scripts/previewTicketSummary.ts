import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { Collection } from "discord.js";

loadEnv({ path: resolve(process.cwd(), "../../.env"), quiet: true });

const CHANNEL_ID = process.argv[2] ?? "1563805398043983914";
const FETCH_LIMIT = Number(process.argv[3] ?? 100);

const envText = readFileSync(resolve(process.cwd(), "../../.env"), "utf8");
const pick = (key: string) =>
  envText.split("\n").find((line) => line.startsWith(`${key}=`))?.split("=").slice(1).join("=").trim();
const TOKEN = pick("DISCORD_TOKEN") ?? "";
const OWNER_ID = "1451323308871254138";
const BOT_ID = "1534781480939688138";

type DiscordMessage = {
  id: string;
  content: string;
  timestamp: string;
  author: { id: string; username: string; bot?: boolean };
  attachments: unknown[];
  embeds: unknown[];
};

async function api(path: string): Promise<unknown> {
  const response = await fetch(`https://discord.com/api/v10${path}`, {
    headers: { Authorization: `Bot ${TOKEN}` },
  });
  if (!response.ok) throw new Error(`Discord ${response.status}: ${await response.text()}`);
  return response.json();
}

function toFakeMessage(json: DiscordMessage): Record<string, unknown> {
  return {
    id: json.id,
    content: json.content,
    author: {
      id: json.author.id,
      username: json.author.username,
      bot: json.author.bot === true,
    },
    createdTimestamp: Date.parse(json.timestamp),
    createdAt: new Date(json.timestamp),
    attachments: { size: json.attachments?.length ?? 0, values: () => [].values() },
    embeds: json.embeds ?? [],
    url: `https://discord.com/channels/${String(channel.guildId)}/${CHANNEL_ID}/${json.id}`,
  };
}

const channelInfo = (await api(`/channels/${CHANNEL_ID}`)) as { name: string; guild_id: string };
const captured: Record<string, unknown>[] = [];
const typingCalls: number[] = [];

const channel: Record<string, unknown> & { guildId: string } = {
  id: CHANNEL_ID,
  name: channelInfo.name,
  guildId: channelInfo.guild_id,
  isTextBased: () => true,
  isThread: () => false,
  send: async (payload: Record<string, unknown>) => {
    captured.push(payload);
    return payload;
  },
  sendTyping: async () => {
    typingCalls.push(Date.now());
  },
  permissionsFor: () => ({ has: () => true }),
  lastMessage: null,
  messages: {
    fetch: async (options: { limit: number; before?: string }) => {
      const query = new URLSearchParams({ limit: String(Math.min(100, options.limit)) });
      if (options.before) query.set("before", options.before);
      const batch = (await api(`/channels/${CHANNEL_ID}/messages?${query.toString()}`)) as DiscordMessage[];
      const items = batch.map(toFakeMessage);
      return { size: items.length, values: () => items.values() };
    },
  },
};

const owner = {
  id: OWNER_ID,
  user: { id: OWNER_ID, username: "shadowdark825", bot: false },
  displayName: "shadowdark825",
  roles: { cache: new Collection() },
  permissions: { has: () => false },
  timeout: async () => undefined,
  communicationDisabledUntilTimestamp: null,
};

const guild: Record<string, unknown> = {
  id: channelInfo.guild_id,
  name: "Central Dev",
  memberCount: 1501,
  channels: { cache: new Collection<string, unknown>([[CHANNEL_ID, channel]]) },
  members: {
    me: { id: BOT_ID, permissions: { has: () => true } },
    cache: new Collection<string, unknown>([[OWNER_ID, owner]]),
    fetch: async (id?: string) => {
      if (!id) return (guild.members as { cache: Collection<string, unknown> }).cache;
      return owner;
    },
  },
  stickers: { fetch: async () => new Collection() },
  roles: { cache: new Collection() },
};
(owner as { guild: unknown }).guild = guild;
(channel as { guild?: unknown }).guild = guild;

const { prisma } = await import("@central-dev/db");
const { OwnerChatModerationService } = await import(
  "../src/modules/moderation/OwnerChatModerationService.js"
);

const service = new OwnerChatModerationService({
  moderationService: { ban: async () => ({ ok: true, message: "" }) } as never,
  forcedMuteService: {
    force: async () => ({ ok: true, message: "" }),
    getForcedMute: async () => null,
    release: async () => ({ ok: true, message: "" }),
  } as never,
  ghostPingService: {
    enable: async () => ({ ok: true, message: "" }),
    disable: async () => ({ ok: true, message: "" }),
  } as never,
  messageMonitorService: {
    enable: async () => ({ ok: true }),
    disable: async () => ({ ok: true }),
  } as never,
  strictReplies: true,
});

process.env.AI_SUMMARY_COOLDOWN_MS = "0";

const message = {
  id: String(51_000_000_000_000_000n + BigInt(Date.now() % 100000)),
  content: "central resumen",
  author: owner.user,
  member: owner,
  guild,
  channel,
  webhookId: null,
  createdTimestamp: Date.now(),
  embeds: [],
  attachments: new Collection(),
  mentions: { users: new Collection(), repliedToUser: null, repliedUser: null },
  reference: null,
  inGuild: () => true,
  fetchReference: async () => null,
  reply: async (payload: Record<string, unknown>) => {
    captured.push(payload);
    return payload;
  },
  url: `https://discord.com/channels/${channelInfo.guild_id}/${CHANNEL_ID}/0`,
};

await prisma.guild.upsert({ where: { id: channelInfo.guild_id }, create: { id: channelInfo.guild_id }, update: {} });
const seeded = await prisma.ticket.create({
  data: {
    number: 999,
    guildId: channelInfo.guild_id,
    channelId: CHANNEL_ID,
    openerId: OWNER_ID,
    reason: "preview",
  },
});

const started = Date.now();
await service.onMessage(message as never, { user: { id: BOT_ID } } as never);
const elapsed = Date.now() - started;

const output = captured
  .map((payload) => String(payload.content ?? ""))
  .filter(Boolean)
  .join("\n\n---\n\n");

console.log(`CANAL: ${channelInfo.name} | limite pedido: ${FETCH_LIMIT} | ms: ${elapsed} | typing: ${typingCalls.length}`);
console.log("SALIDA:");
console.log(output || "(sin respuesta)");
await prisma.ticket.delete({ where: { id: seeded.id } }).catch(() => undefined);
await prisma.$disconnect();
