import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import {
  assertChannel,
  formatMember,
  getGuild,
  getMember,
  listChannels,
  listMembers,
  listRoles,
  type ChannelPayload,
  type GuildPayload,
  type MessagePayload,
  type Runtime,
} from "../discord.js";
import { CHANNEL_TYPES, json, run } from "./shared.js";

function describeChannel(channel: ChannelPayload): string {
  const kind = CHANNEL_TYPES[channel.type] ?? String(channel.type);
  const parent = channel.parent_id ? ` padre=${channel.parent_id}` : "";
  return `${channel.id} ${channel.name ?? "(sin nombre)"} tipo=${kind}${parent}`;
}

export function registerReadTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "whoami",
    {
      description: "Identidad del bot conectado, perfil activo y servidor configurado.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const guild = await getGuild(runtime);
        return json({
          bot_id: runtime.botUserId,
          bot_username: runtime.botUsername,
          guild_id: runtime.guildId,
          guild_name: guild.name,
          gateway: runtime.gateway ? "conectado" : "desconectado",
        });
      }),
  );

  server.registerTool(
    "list_guilds",
    {
      description: "Servidores a los que pertenece el bot.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const guilds = (await runtime.rest.get(Routes.userGuilds())) as { id: string; name: string }[];
        return json(guilds.map((guild) => ({ id: guild.id, name: guild.name })));
      }),
  );

  server.registerTool(
    "get_guild_info",
    {
      description: "Datos del servidor configurado para este perfil.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const guild: GuildPayload = await getGuild(runtime);
        return json({
          id: guild.id,
          name: guild.name,
          owner_id: guild.owner_id,
          member_count: guild.approximate_member_count ?? guild.member_count ?? null,
          online_count: guild.approximate_presence_count ?? null,
          description: guild.description ?? null,
          premium_tier: guild.premium_tier ?? 0,
        });
      }),
  );

  server.registerTool(
    "list_channels",
    {
      description: "Canales del servidor configurado, con tipo y categoria.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const channels = await listChannels(runtime);
        return channels
          .slice()
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map(describeChannel)
          .join("\n");
      }),
  );

  server.registerTool(
    "get_channel",
    {
      description: "Detalle de un canal del servidor configurado.",
      inputSchema: { channel_id: z.string().describe("ID del canal") },
    },
    ({ channel_id }) =>
      run(async () => {
        const channel = await assertChannel(runtime, channel_id);
        return json({
          id: channel.id,
          name: channel.name ?? null,
          type: CHANNEL_TYPES[channel.type] ?? String(channel.type),
          position: channel.position ?? null,
          parent_id: channel.parent_id ?? null,
          topic: channel.topic ?? null,
          nsfw: channel.nsfw ?? false,
          slowmode: channel.rate_limit_per_user ?? 0,
          require_tag: ((channel.flags ?? 0) & 16) === 16,
          tags: (channel.available_tags ?? []).map((tag) => ({
            id: tag.id,
            name: tag.name,
            emoji: tag.emoji_name ?? tag.emoji_id ?? null,
            moderated: tag.moderated ?? false,
          })),
        });
      }),
  );

  server.registerTool(
    "list_roles",
    {
      description: "Roles del servidor configurado, ordenados por jerarquia.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const roles = await listRoles(runtime);
        return roles
          .slice()
          .sort((a, b) => b.position - a.position)
          .map(
            (role) =>
              `${role.id} ${role.name} pos=${role.position} color=${role.color} mencionable=${role.mentionable} gestionado=${role.managed}`,
          )
          .join("\n");
      }),
  );

  server.registerTool(
    "list_members",
    {
      description: "Miembros del servidor configurado.",
      inputSchema: {
        limit: z.number().int().min(1).max(1000).optional().describe("Cantidad maxima, por defecto 100"),
      },
    },
    ({ limit }) =>
      run(async () => {
        const members = await listMembers(runtime, limit ?? 100);
        return members.map(formatMember).join("\n");
      }),
  );

  server.registerTool(
    "get_member",
    {
      description: "Detalle de un miembro del servidor configurado.",
      inputSchema: { user_id: z.string().describe("ID del usuario") },
    },
    ({ user_id }) =>
      run(async () => {
        const member = await getMember(runtime, user_id);
        return json({
          id: member.user?.id ?? null,
          username: member.user?.username ?? null,
          display_name: member.nick ?? member.user?.global_name ?? null,
          bot: member.user?.bot ?? false,
          roles: member.roles,
          joined_at: member.joined_at ?? null,
          timeout_until: member.communication_disabled_until ?? null,
        });
      }),
  );

  server.registerTool(
    "read_messages",
    {
      description: "Ultimos mensajes de un canal del servidor configurado.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        limit: z.number().int().min(1).max(100).optional().describe("Cantidad maxima, por defecto 25"),
      },
    },
    ({ channel_id, limit }) =>
      run(async () => {
        await assertChannel(runtime, channel_id);
        const messages = (await runtime.rest.get(Routes.channelMessages(channel_id), {
          query: new URLSearchParams({ limit: String(limit ?? 25) }),
        })) as MessagePayload[];
        return messages
          .slice()
          .reverse()
          .map(
            (message) =>
              `[${message.timestamp}] ${message.author.id} ${message.author.username}: ${message.content}`,
          )
          .join("\n");
      }),
  );
}
