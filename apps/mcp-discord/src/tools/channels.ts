import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import { assertChannel, type ChannelPayload, type Runtime } from "../discord.js";
import { CHANNEL_TYPES, json, run } from "./shared.js";

export function registerChannelTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "create_channel",
    {
      description: "Crea un canal en el servidor configurado.",
      inputSchema: {
        name: z.string().min(1).max(100).describe("Nombre del canal"),
        type: z.number().int().min(0).max(16).optional().describe("0 texto, 2 voz, 4 categoria, 15 foro"),
        parent_id: z.string().optional().describe("ID de la categoria padre"),
        topic: z.string().max(1024).optional().describe("Tema del canal"),
        nsfw: z.boolean().optional().describe("Marcar como NSFW"),
        slowmode: z.number().int().min(0).max(21600).optional().describe("Segundos de slowmode"),
      },
    },
    ({ name, type, parent_id, topic, nsfw, slowmode }) =>
      run(async () => {
        if (parent_id) {
          const parent = await assertChannel(runtime, parent_id);
          if (parent.type !== 4) {
            throw new Error(`El canal ${parent_id} no es una categoria`);
          }
        }
        const body: Record<string, unknown> = { name, type: type ?? 0 };
        if (parent_id) body.parent_id = parent_id;
        if (topic !== undefined) body.topic = topic;
        if (nsfw !== undefined) body.nsfw = nsfw;
        if (slowmode !== undefined) body.rate_limit_per_user = slowmode;
        const channel = (await runtime.rest.post(Routes.guildChannels(runtime.guildId), {
          body,
        })) as ChannelPayload;
        return json({
          id: channel.id,
          name: channel.name ?? null,
          type: CHANNEL_TYPES[channel.type] ?? String(channel.type),
          parent_id: channel.parent_id ?? null,
        });
      }),
  );

  server.registerTool(
    "edit_channel",
    {
      description: "Edita nombre, tema, categoria o slowmode de un canal.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        name: z.string().min(1).max(100).optional().describe("Nuevo nombre"),
        topic: z.string().max(1024).optional().describe("Nuevo tema"),
        parent_id: z.string().optional().describe("Nueva categoria padre"),
        nsfw: z.boolean().optional().describe("Marcar como NSFW"),
        slowmode: z.number().int().min(0).max(21600).optional().describe("Segundos de slowmode"),
      },
    },
    ({ channel_id, name, topic, parent_id, nsfw, slowmode }) =>
      run(async () => {
        await assertChannel(runtime, channel_id);
        if (parent_id) {
          const parent = await assertChannel(runtime, parent_id);
          if (parent.type !== 4) {
            throw new Error(`El canal ${parent_id} no es una categoria`);
          }
        }
        const body: Record<string, unknown> = {};
        if (name !== undefined) body.name = name;
        if (topic !== undefined) body.topic = topic;
        if (parent_id !== undefined) body.parent_id = parent_id;
        if (nsfw !== undefined) body.nsfw = nsfw;
        if (slowmode !== undefined) body.rate_limit_per_user = slowmode;
        if (Object.keys(body).length === 0) {
          throw new Error("No se indico ningun cambio");
        }
        const channel = (await runtime.rest.patch(Routes.channel(channel_id), {
          body,
        })) as ChannelPayload;
        return json({ id: channel.id, name: channel.name ?? null, topic: channel.topic ?? null });
      }),
  );

  server.registerTool(
    "delete_channel",
    {
      description: "Borra un canal del servidor configurado. Requiere confirm=true.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        confirm: z.boolean().describe("Debe ser true para ejecutar el borrado"),
      },
    },
    ({ channel_id, confirm }) =>
      run(async () => {
        if (!confirm) {
          throw new Error("Borrado cancelado: confirm debe ser true");
        }
        const channel = await assertChannel(runtime, channel_id);
        await runtime.rest.delete(Routes.channel(channel_id));
        return json({ deleted: channel_id, name: channel.name ?? null });
      }),
  );
}
