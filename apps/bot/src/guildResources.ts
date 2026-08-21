import { ChannelType, type Guild } from "discord.js";
import { getClient } from "./clientStore.js";

export interface GuildChannelInfo {
  id: string;
  name: string;
  type: string;
  parentId: string | null;
  position: number;
}

export interface GuildRoleInfo {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
  hoist: boolean;
}

export interface GuildMemberInfo {
  id: string;
  name: string;
  username: string;
  avatar: string | null;
  bot: boolean;
}

export interface GuildResources {
  channels: GuildChannelInfo[];
  roles: GuildRoleInfo[];
  members: GuildMemberInfo[];
}

const CHANNEL_TYPE_MAP: Record<number, string> = {
  [ChannelType.GuildText]: "text",
  [ChannelType.GuildVoice]: "voice",
  [ChannelType.GuildCategory]: "category",
  [ChannelType.GuildAnnouncement]: "news",
  [ChannelType.GuildForum]: "forum",
  [ChannelType.GuildStageVoice]: "stage",
  [ChannelType.GuildDirectory]: "directory",
};

async function fetchAllMembers(guild: Guild): Promise<void> {
  await guild.members.fetch().catch(() => undefined);
}

export async function getGuildResources(
  guildId: string,
): Promise<GuildResources> {
  const client = getClient();
  const guild = await client.guilds.fetch(guildId);

  const channelsRaw = await guild.channels.fetch();
  const rolesRaw = await guild.roles.fetch();

  const channels: GuildChannelInfo[] = channelsRaw
    .filter((channel): channel is NonNullable<typeof channel> => Boolean(channel))
    .map((channel) => ({
      id: channel.id,
      name: channel.name,
      type: CHANNEL_TYPE_MAP[channel.type] ?? "text",
      parentId: "parentId" in channel ? channel.parentId : null,
      position: channel.position,
    }))
    .sort((a, b) => {
      if (a.type === "category" && b.type !== "category") return -1;
      if (a.type !== "category" && b.type === "category") return 1;
      return a.position - b.position;
    });

  const roles: GuildRoleInfo[] = rolesRaw
    .map((role) => ({
      id: role.id,
      name: role.name,
      color: role.color,
      position: role.position,
      managed: role.managed,
      hoist: role.hoist,
    }))
    .sort((a, b) => b.position - a.position);

  await fetchAllMembers(guild);

  const members: GuildMemberInfo[] = [...guild.members.cache.values()]
    .map((member) => ({
      id: member.id,
      name: member.displayName,
      username: member.user.username,
      avatar: member.user.avatar,
      bot: member.user.bot,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return { channels, roles, members };
}
