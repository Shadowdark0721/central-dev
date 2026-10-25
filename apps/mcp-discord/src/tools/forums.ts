import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import { assertChannel, type ChannelPayload, type ForumTag, type MessagePayload, type Runtime } from "../discord.js";
import { json, run } from "./shared.js";

const FORUM_TYPE = 15;
const REQUIRE_TAG_FLAG = 1 << 4;
const PINNED_FLAG = 1 << 1;

const tagInput = z.union([
  z.string(),
  z.object({
    name: z.string(),
    emoji: z.string().optional().describe("Nombre de un emoji del servidor o un caracter unicode"),
  }),
]);

type GuildEmoji = { id: string; name: string };

function normalizeTag(input: string | { name: string; emoji?: string }): {
  name: string;
  emoji?: string;
} {
  return typeof input === "string" ? { name: input } : input;
}

async function guildEmojis(runtime: Runtime): Promise<GuildEmoji[]> {
  return (await runtime.rest.get(`/guilds/${runtime.guildId}/emojis`)) as GuildEmoji[];
}

function emojiFields(
  emoji: string | undefined,
  available: GuildEmoji[],
): { emoji_id?: string; emoji_name?: string } {
  if (!emoji) {
    return {};
  }
  const match = available.find((entry) => entry.name.toLowerCase() === emoji.toLowerCase());
  if (match) {
    return { emoji_id: match.id };
  }
  return { emoji_name: emoji };
}

function resolveTags(forum: ChannelPayload, names: string[]): string[] {
  const available = forum.available_tags ?? [];
  return names.map((name) => {
    const found = available.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
    if (!found) {
      throw new Error(`La etiqueta "${name}" no existe en este foro`);
    }
    return found.id;
  });
}

export function registerForumTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "create_forum_post",
    {
      description: "Crea un post en un foro. Con pinned=true queda fijado arriba.",
      inputSchema: {
        forum_id: z.string().describe("ID del canal de foro"),
        title: z.string().min(1).max(100).describe("Titulo del post"),
        content: z.string().min(1).max(2000).describe("Contenido del primer mensaje"),
        pinned: z.boolean().optional().describe("Fijar el post arriba"),
        locked: z.boolean().optional().describe("Bloquear el post tras crearlo"),
        tags: z.array(z.string()).optional().describe("Nombres de etiquetas a aplicar"),
      },
    },
    ({ forum_id, title, content, pinned, locked, tags }) =>
      run(async () => {
        const forum = await assertChannel(runtime, forum_id);
        if (forum.type !== FORUM_TYPE) {
          throw new Error(`El canal ${forum_id} no es un foro`);
        }
        const applied = tags && tags.length > 0 ? resolveTags(forum, tags) : [];
        const body: Record<string, unknown> = {
          name: title,
          message: { content },
          auto_archive_duration: 10080,
        };
        if (applied.length > 0) {
          body.applied_tags = applied;
        }
        const thread = (await runtime.rest.post(Routes.threads(forum_id), {
          body,
        })) as { id: string; name: string };
        if (pinned) {
          try {
            await runtime.rest.patch(Routes.channel(thread.id), {
              body: { flags: PINNED_FLAG },
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (message.includes("pinned threads")) {
              throw new Error(
                `El post ${thread.id} se creo pero no se pudo fijar: el foro ya tiene un post fijado. Desancla el anterior con pin_forum_post y vuelve a fijar este.`,
              );
            }
            throw error;
          }
        }
        if (locked) {
          await runtime.rest.patch(Routes.channel(thread.id), {
            body: { locked: true },
          });
        }
        return json({ id: thread.id, name: thread.name, pinned: pinned ?? false, locked: locked ?? false });
      }),
  );

  server.registerTool(
    "list_forum_posts",
    {
      description: "Lista los posts de un foro con su autor y estado.",
      inputSchema: {
        forum_id: z.string().describe("ID del canal de foro"),
        limit: z.number().int().min(1).max(100).optional().describe("Cantidad maxima, por defecto 25"),
        before: z.string().optional().describe("Timestamp ISO para paginar hilos archivados"),
        scope: z
          .enum(["search", "archived", "all"])
          .optional()
          .describe("search: posts activos. archived: posts archivados. all: ambos sin duplicados"),
      },
    },
    ({ forum_id, limit, before, scope }) =>
      run(async () => {
        const forum = await assertChannel(runtime, forum_id);
        if (forum.type !== FORUM_TYPE) {
          throw new Error(`El canal ${forum_id} no es un foro`);
        }
        const mode = scope ?? "search";
        const collected: unknown[] = [];
        if (mode === "search" || mode === "all") {
          const query = new URLSearchParams({
            limit: String(Math.min(limit ?? 25, 25)),
            sort_by: "last_message_time",
            sort_order: "desc",
          });
          if (before) query.set("before", before);
          const result = (await runtime.rest.get(`/channels/${forum_id}/threads/search`, {
            query,
          })) as { threads?: unknown[] } | unknown[];
          collected.push(...(Array.isArray(result) ? result : (result.threads ?? [])));
        }
        if (mode === "archived" || mode === "all") {
          const query = new URLSearchParams({ limit: String(limit ?? 25) });
          if (before) query.set("before", before);
          const result = (await runtime.rest.get(
            `/channels/${forum_id}/threads/archived/public`,
            { query },
          )) as { threads?: unknown[] };
          collected.push(...(result.threads ?? []));
        }
        const seen = new Set<string>();
        const threads = collected.filter((entry) => {
          const id = String((entry as { id?: string }).id ?? "");
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        return json(threads);
      }),
  );

  server.registerTool(
    "set_forum_tags",
    {
      description: "Crea o actualiza las etiquetas de un foro.",
      inputSchema: {
        forum_id: z.string().describe("ID del canal de foro"),
        tags: z.array(tagInput).describe("Etiquetas: nombre o {name, emoji}"),
        moderated: z
          .array(z.string())
          .optional()
          .describe("Nombres de etiquetas que solo el staff puede aplicar"),
        merge: z.boolean().optional().describe("Conservar las existentes, por defecto true"),
      },
    },
    ({ forum_id, tags, moderated, merge }) =>
      run(async () => {
        const forum = await assertChannel(runtime, forum_id);
        if (forum.type !== FORUM_TYPE) {
          throw new Error(`El canal ${forum_id} no es un foro`);
        }
        const staffOnly = new Set((moderated ?? []).map((name) => name.toLowerCase()));
        const wanted = tags.map(normalizeTag);
        const existing = forum.available_tags ?? [];
        const keep = merge === false ? [] : existing;
        const emojis = await guildEmojis(runtime);
        const payload: Record<string, unknown>[] = keep.map((tag) => ({
          id: tag.id,
          name: tag.name,
          moderated: tag.moderated ?? false,
          emoji_id: tag.emoji_id ?? null,
          emoji_name: tag.emoji_name ?? null,
        }));
        const index = new Map<string, Record<string, unknown>>();
        for (const item of payload) {
          index.set(String(item.name).toLowerCase(), item);
        }
        for (const tag of wanted) {
          const key = tag.name.toLowerCase();
          const emoji = emojiFields(tag.emoji, emojis);
          const found = index.get(key);
          if (found) {
            found.emoji_id = emoji.emoji_id ?? null;
            found.emoji_name = emoji.emoji_name ?? null;
          } else {
            const entry: Record<string, unknown> = {
              name: tag.name,
              moderated: staffOnly.has(key),
              emoji_id: emoji.emoji_id ?? null,
              emoji_name: emoji.emoji_name ?? null,
            };
            payload.push(entry);
            index.set(key, entry);
          }
        }
        const updated = (await runtime.rest.patch(Routes.channel(forum_id), {
          body: { available_tags: payload },
        })) as ChannelPayload;
        return json((updated.available_tags ?? []).map((tag) => tag.name));
      }),
  );

  server.registerTool(
    "require_forum_tags",
    {
      description: "Activa o desactiva la obligacion de elegir etiqueta al publicar en un foro.",
      inputSchema: {
        forum_id: z.string().describe("ID del canal de foro"),
        required: z.boolean().describe("true para exigir etiqueta"),
      },
    },
    ({ forum_id, required }) =>
      run(async () => {
        const forum = await assertChannel(runtime, forum_id);
        if (forum.type !== FORUM_TYPE) {
          throw new Error(`El canal ${forum_id} no es un foro`);
        }
        const current = forum.flags ?? 0;
        const flags = required ? current | REQUIRE_TAG_FLAG : current & ~REQUIRE_TAG_FLAG;
        let updated: ChannelPayload | null = null;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            updated = (await runtime.rest.patch(Routes.channel(forum_id), {
              body: { flags },
            })) as ChannelPayload;
            lastError = null;
            break;
          } catch (error) {
            lastError = error;
            const message = error instanceof Error ? error.message : String(error);
            if (!message.includes("non-moderators")) {
              throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }
        if (!updated) {
          throw lastError instanceof Error ? lastError : new Error(String(lastError));
        }
        return json({
          forum_id,
          require_tag: ((updated.flags ?? 0) & REQUIRE_TAG_FLAG) !== 0,
        });
      }),
  );

  server.registerTool(
    "read_forum_post",
    {
      description: "Lee el mensaje inicial de un post de foro, con autor, texto y adjuntos.",
      inputSchema: { thread_id: z.string().describe("ID del post (hilo)") },
    },
    ({ thread_id }) =>
      run(async () => {
        const message = (await runtime.rest.get(
          Routes.channelMessage(thread_id, thread_id),
        )) as MessagePayload & { embeds?: { title?: string; description?: string }[] };
        return json({
          author_id: message.author.id,
          author: message.author.username,
          bot: message.author.bot ?? false,
          content: message.content,
          embeds: (message.embeds ?? []).map((embed) => ({
            title: embed.title ?? null,
            description: embed.description ?? null,
          })),
          attachments: (message.attachments ?? []).map((file) => file.url),
        });
      }),
  );

  server.registerTool(
    "pin_forum_post",
    {
      description: "Fija o desfija un post de foro. Solo puede haber un post fijado por foro.",
      inputSchema: {
        thread_id: z.string().describe("ID del post (hilo)"),
        pinned: z.boolean().describe("true para fijar, false para desfijar"),
      },
    },
    ({ thread_id, pinned }) =>
      run(async () => {
        const thread = await assertChannel(runtime, thread_id);
        const current = thread.flags ?? 0;
        const flags = pinned ? current | PINNED_FLAG : current & ~PINNED_FLAG;
        const updated = (await runtime.rest.patch(Routes.channel(thread_id), {
          body: { flags },
        })) as ChannelPayload;
        return json({ thread_id, pinned: ((updated.flags ?? 0) & PINNED_FLAG) !== 0 });
      }),
  );

  server.registerTool(
    "rename_channel",
    {
      description: "Renombra un canal o foro.",
      inputSchema: {
        channel_id: z.string().describe("ID del canal"),
        name: z.string().min(1).max(100).describe("Nuevo nombre"),
      },
    },
    ({ channel_id, name }) =>
      run(async () => {
        const channel = await assertChannel(runtime, channel_id);
        const updated = (await runtime.rest.patch(Routes.channel(channel_id), {
          body: { name },
        })) as ChannelPayload;
        return json({ id: updated.id, before: channel.name ?? null, after: updated.name ?? null });
      }),
  );
}
