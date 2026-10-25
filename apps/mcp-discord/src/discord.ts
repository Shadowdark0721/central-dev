import { Client, GatewayIntentBits, REST, Routes } from "discord.js";
import type { ProfileConfig } from "./env.js";

export type GuildPayload = {
  id: string;
  name: string;
  owner_id: string;
  member_count?: number;
  approximate_member_count?: number;
  approximate_presence_count?: number;
  description?: string | null;
  verification_level?: number;
  premium_tier?: number;
};

export type ForumTag = {
  id: string;
  name: string;
  moderated?: boolean;
  emoji_id?: string | null;
  emoji_name?: string | null;
};

export type ChannelPayload = {
  id: string;
  guild_id?: string;
  name?: string;
  type: number;
  position?: number;
  parent_id?: string | null;
  topic?: string | null;
  nsfw?: boolean;
  rate_limit_per_user?: number;
  flags?: number;
  available_tags?: ForumTag[];
  default_sort_order?: number | null;
  default_forum_layout?: number | null;
};

export type RolePayload = {
  id: string;
  name: string;
  color: number;
  position: number;
  permissions: string;
  managed: boolean;
  mentionable: boolean;
  hoist: boolean;
};

export type MemberPayload = {
  user?: { id: string; username: string; global_name?: string | null; bot?: boolean };
  nick?: string | null;
  roles: string[];
  joined_at?: string;
  communication_disabled_until?: string | null;
};

export type MessagePayload = {
  id: string;
  channel_id: string;
  content: string;
  author: { id: string; username: string; bot?: boolean };
  timestamp: string;
  edited_timestamp?: string | null;
  attachments?: { id: string; filename: string; url: string }[];
};

export type Runtime = {
  rest: REST;
  guildId: string;
  botUserId: string;
  botUsername: string;
  gateway: Client | null;
};

export async function createRuntime(config: ProfileConfig, useGateway: boolean): Promise<Runtime> {
  const baseRest = new REST({ version: "10" }).setToken(config.token);
  const me = (await baseRest.get(Routes.user())) as { id: string; username: string };
  let gateway: Client | null = null;
  let rest = baseRest;

  if (useGateway) {
    gateway = new Client({ intents: [GatewayIntentBits.Guilds] });
    await gateway.login(config.token);
    rest = gateway.rest;
  }

  return {
    rest,
    guildId: config.guildId,
    botUserId: me.id,
    botUsername: me.username,
    gateway,
  };
}

export async function shutdownRuntime(runtime: Runtime): Promise<void> {
  if (runtime.gateway) {
    await runtime.gateway.destroy();
  }
}

export async function getGuild(runtime: Runtime): Promise<GuildPayload> {
  return (await runtime.rest.get(Routes.guild(runtime.guildId), {
    query: new URLSearchParams({ with_counts: "true" }),
  })) as GuildPayload;
}

export async function listChannels(runtime: Runtime): Promise<ChannelPayload[]> {
  return (await runtime.rest.get(Routes.guildChannels(runtime.guildId))) as ChannelPayload[];
}

export async function listRoles(runtime: Runtime): Promise<RolePayload[]> {
  return (await runtime.rest.get(Routes.guildRoles(runtime.guildId))) as RolePayload[];
}

export async function listMembers(runtime: Runtime, limit: number): Promise<MemberPayload[]> {
  return (await runtime.rest.get(Routes.guildMembers(runtime.guildId), {
    query: new URLSearchParams({ limit: String(limit) }),
  })) as MemberPayload[];
}

export async function getMember(runtime: Runtime, userId: string): Promise<MemberPayload> {
  return (await runtime.rest.get(Routes.guildMember(runtime.guildId, userId))) as MemberPayload;
}

export async function assertChannel(runtime: Runtime, channelId: string): Promise<ChannelPayload> {
  const channel = (await runtime.rest.get(Routes.channel(channelId))) as ChannelPayload;
  if (channel.guild_id !== runtime.guildId) {
    throw new Error(`El canal ${channelId} no pertenece al servidor ${runtime.guildId}`);
  }
  return channel;
}

export async function assertRole(runtime: Runtime, roleId: string): Promise<RolePayload> {
  const roles = await listRoles(runtime);
  const role = roles.find((entry) => entry.id === roleId);
  if (!role) {
    throw new Error(`El rol ${roleId} no existe en el servidor ${runtime.guildId}`);
  }
  return role;
}

function highestPosition(roleIds: string[], roles: RolePayload[]): number {
  let max = 0;
  for (const roleId of roleIds) {
    const role = roles.find((entry) => entry.id === roleId);
    if (role && role.position > max) {
      max = role.position;
    }
  }
  return max;
}

export async function assertCanActOnMember(runtime: Runtime, userId: string): Promise<MemberPayload> {
  if (userId === runtime.botUserId) {
    throw new Error("No se puede actuar sobre el propio bot");
  }
  const guild = await getGuild(runtime);
  if (guild.owner_id === userId) {
    throw new Error("No se puede actuar sobre el propietario del servidor");
  }
  const target = await getMember(runtime, userId);
  if (target.roles.length === 0) {
    return target;
  }
  const roles = await listRoles(runtime);
  const bot = await getMember(runtime, runtime.botUserId);
  const targetPosition = highestPosition(target.roles, roles);
  const botPosition = highestPosition(bot.roles, roles);
  const flat = roles.every((role) => role.position <= 1);
  if (!flat && targetPosition >= botPosition) {
    throw new Error("El miembro tiene un rol igual o superior al del bot");
  }
  return target;
}

export function formatMember(member: MemberPayload): string {
  const id = member.user?.id ?? "desconocido";
  const username = member.user?.username ?? "desconocido";
  const display = member.nick ?? member.user?.global_name ?? username;
  const bot = member.user?.bot ? " bot" : "";
  const timeout = member.communication_disabled_until
    ? ` timeout_hasta=${member.communication_disabled_until}`
    : "";
  return `${id} ${display} (${username})${bot} roles=${member.roles.length}${timeout}`;
}
