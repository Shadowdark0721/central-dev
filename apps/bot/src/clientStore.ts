import { PermissionFlagsBits, type Client } from "discord.js";

let client: Client | null = null;

export function setClient(value: Client): void {
  client = value;
}

export function getClient(): Client {
  if (!client) {
    throw new Error("Client de Discord no inicializado");
  }
  return client;
}

export interface BotGuildInfo {
  id: string;
  name: string;
  icon: string | null;
  botHasManageChannels: boolean;
}

export async function getBotGuilds(): Promise<BotGuildInfo[]> {
  const guilds: BotGuildInfo[] = [];
  for (const guild of getClient().guilds.cache.values()) {
    let botHasManageChannels = false;
    try {
      const me = guild.members.me ?? (await guild.members.fetchMe());
      botHasManageChannels = me.permissions.has(
        PermissionFlagsBits.ManageChannels,
      );
    } catch {
      botHasManageChannels = false;
    }
    guilds.push({
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      botHasManageChannels,
    });
  }
  return guilds;
}
