import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const envText = readFileSync(resolve("C:/Central Dev/.env"), "utf8");
const readEnv = (key) => {
  const line = envText.split(/\r?\n/).find((item) => item.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, "") : "";
};

const token = readEnv("DISCORD_TOKEN");
const guildId = process.argv[2]?.trim() || "1485419548571336737";
const API = "https://discord.com/api/v10";

if (!token) {
  console.error("Falta DISCORD_TOKEN en .env");
  process.exit(1);
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function api(path) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(`${API}${path}`, {
      headers: { Authorization: `Bot ${token}` },
    });
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      await sleep(Math.ceil((body.retry_after ?? 1) * 1000));
      continue;
    }
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`${path} -> ${response.status} ${text.slice(0, 160)}`);
    }
    return response.json();
  }
  throw new Error(`${path} -> demasiados 429`);
}

const guild = await api(`/guilds/${guildId}?with_counts=true`);
const roles = await api(`/guilds/${guildId}/roles`);
const channels = await api(`/guilds/${guildId}/channels`);
const emojis = await api(`/guilds/${guildId}/emojis`);
const stickers = await api(`/guilds/${guildId}/stickers`).catch(() => []);
const activeThreads = await api(`/guilds/${guildId}/threads/active`).catch(() => ({ threads: [] }));

const snapshot = {
  guild: {
    id: guild.id,
    name: guild.name,
    iconUrl: guild.icon
      ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=256`
      : null,
    ownerId: guild.owner_id,
    description: guild.description ?? null,
    verificationLevel: guild.verification_level,
    defaultMessageNotifications: guild.default_message_notifications,
    explicitContentFilter: guild.explicit_content_filter,
    preferredLocale: guild.preferred_locale,
    features: guild.features,
    memberCount: guild.approximate_member_count ?? null,
    presenceCount: guild.approximate_presence_count ?? null,
  },
  capturedAt: new Date().toISOString(),
  roles: roles
    .filter((role) => role.id !== guildId)
    .map((role) => ({
      id: role.id,
      name: role.name,
      color: role.color,
      position: role.position,
      hoist: role.hoist,
      mentionable: role.mentionable,
      managed: role.managed,
      permissions: role.permissions,
      icon: role.icon
        ? `https://cdn.discordapp.com/role-icons/${role.id}/${role.icon}.png?size=128`
        : null,
      unicodeEmoji: role.unicode_emoji ?? null,
    })),
  channels: channels.map((channel) => ({
    id: channel.id,
    type: channel.type,
    name: channel.name,
    parentId: channel.parent_id ?? null,
    position: channel.position,
    topic: channel.topic ?? null,
    nsfw: channel.nsfw ?? false,
    slowmode: channel.rate_limit_per_user ?? 0,
    bitrate: channel.bitrate ?? null,
    userLimit: channel.user_limit ?? null,
    availableTags: channel.available_tags ?? null,
    defaultReactionEmoji: channel.default_reaction_emoji ?? null,
    defaultSortOrder: channel.default_sort_order ?? null,
    defaultForumLayout: channel.default_forum_layout ?? null,
    permissionOverwrites: channel.permission_overwrites ?? [],
  })),
  emojis: emojis.map((emoji) => ({
    id: emoji.id,
    name: emoji.name,
    animated: emoji.animated,
    available: emoji.available,
  })),
  stickers: stickers.map((sticker) => ({
    id: sticker.id,
    name: sticker.name,
    description: sticker.description,
    tags: sticker.tags,
    formatType: sticker.format_type,
  })),
  activeThreads: (activeThreads.threads ?? []).map((thread) => ({
    id: thread.id,
    name: thread.name,
    parentId: thread.parent_id,
    ownerId: thread.owner_id,
    type: thread.type,
    messageCount: thread.message_count,
    memberCount: thread.member_count,
    archived: thread.thread_metadata?.archived ?? false,
    createdAt: thread.thread_metadata?.create_timestamp ?? null,
    appliedTags: thread.applied_tags ?? [],
  })),
};

mkdirSync(resolve("C:/Central Dev/backups"), { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const target = resolve(`C:/Central Dev/backups/guild-${guildId}-${stamp}.json`);
writeFileSync(target, JSON.stringify(snapshot, null, 2), "utf8");

console.log(target);
console.log(
  JSON.stringify({
    roles: snapshot.roles.length,
    channels: snapshot.channels.length,
    emojis: snapshot.emojis.length,
    stickers: snapshot.stickers.length,
    activeThreads: snapshot.activeThreads.length,
  }),
);
