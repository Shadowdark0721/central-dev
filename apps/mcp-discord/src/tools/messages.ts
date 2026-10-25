import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import { assertChannel, type MessagePayload, type Runtime } from "../discord.js";
import { json, run } from "./shared.js";

export function registerMessageTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "send_message",
    {
      description: "Envia un mensaje a un canal del servidor configurado.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        content: z.string().min(1).max(2000).describe("Texto del mensaje"),
        reply_to: z.string().optional().describe("ID del mensaje al que responder"),
      },
    },
    ({ channel_id, content, reply_to }) =>
      run(async () => {
        await assertChannel(runtime, channel_id);
        const body: Record<string, unknown> = { content };
        if (reply_to) {
          body.message_reference = { message_id: reply_to, fail_if_not_exists: false };
        }
        const message = (await runtime.rest.post(Routes.channelMessages(channel_id), {
          body,
        })) as MessagePayload;
        return json({ id: message.id, channel_id: message.channel_id, timestamp: message.timestamp });
      }),
  );

  server.registerTool(
    "edit_message",
    {
      description: "Edita un mensaje enviado por el bot.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        message_id: z.string().describe("ID del mensaje"),
        content: z.string().min(1).max(2000).describe("Nuevo texto"),
      },
    },
    ({ channel_id, message_id, content }) =>
      run(async () => {
        await assertChannel(runtime, channel_id);
        const message = (await runtime.rest.patch(Routes.channelMessage(channel_id, message_id), {
          body: { content },
        })) as MessagePayload;
        return json({ id: message.id, edited_timestamp: message.edited_timestamp ?? null });
      }),
  );

  server.registerTool(
    "delete_message",
    {
      description: "Borra un mensaje de un canal del servidor configurado.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        message_id: z.string().describe("ID del mensaje"),
      },
    },
    ({ channel_id, message_id }) =>
      run(async () => {
        await assertChannel(runtime, channel_id);
        await runtime.rest.delete(Routes.channelMessage(channel_id, message_id));
        return json({ deleted: message_id, channel_id });
      }),
  );
}
