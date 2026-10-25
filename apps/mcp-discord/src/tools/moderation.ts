import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import { assertCanActOnMember, type Runtime } from "../discord.js";
import { newId, supabase } from "../supabase.js";
import { json, run } from "./shared.js";

type GuildWarnConfig = {
  moderationDmEnabled?: boolean | null;
  warnAutoMuteAt?: number | null;
  warnAutoBanAt?: number | null;
};

async function loadWarnConfig(guildId: string): Promise<GuildWarnConfig> {
  const rows = await supabase<GuildWarnConfig[]>(
    `Guild?select=moderationDmEnabled,warnAutoMuteAt,warnAutoBanAt&id=eq.${guildId}`,
  );
  return rows[0] ?? {};
}

export function registerModerationTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "timeout_member",
    {
      description: "Aplica o quita un timeout a un miembro. Minutos 0 quita el timeout.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        minutes: z.number().int().min(0).max(40320).describe("Minutos de timeout, 0 para quitarlo"),
        reason: z.string().max(512).optional().describe("Motivo para el registro de auditoria"),
      },
    },
    ({ user_id, minutes, reason }) =>
      run(async () => {
        await assertCanActOnMember(runtime, user_id);
        const until =
          minutes === 0 ? null : new Date(Date.now() + minutes * 60_000).toISOString();
        await runtime.rest.patch(Routes.guildMember(runtime.guildId, user_id), {
          body: { communication_disabled_until: until },
          reason,
        });
        return json({ user_id, timeout_until: until, minutes });
      }),
  );

  server.registerTool(
    "kick_member",
    {
      description: "Expulsa a un miembro del servidor configurado. Requiere confirm=true.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        reason: z.string().max(512).optional().describe("Motivo para el registro de auditoria"),
        confirm: z.boolean().describe("Debe ser true para ejecutar la expulsion"),
      },
    },
    ({ user_id, reason, confirm }) =>
      run(async () => {
        if (!confirm) {
          throw new Error("Expulsion cancelada: confirm debe ser true");
        }
        await assertCanActOnMember(runtime, user_id);
        await runtime.rest.delete(Routes.guildMember(runtime.guildId, user_id), { reason });
        return json({ kicked: user_id, reason: reason ?? null });
      }),
  );

  server.registerTool(
    "ban_member",
    {
      description: "Banea a un miembro del servidor configurado. Requiere confirm=true.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        reason: z.string().max(512).optional().describe("Motivo para el registro de auditoria"),
        delete_message_seconds: z
          .number()
          .int()
          .min(0)
          .max(604800)
          .optional()
          .describe("Segundos de mensajes a borrar, 0 ninguno"),
        confirm: z.boolean().describe("Debe ser true para ejecutar el baneo"),
      },
    },
    ({ user_id, reason, delete_message_seconds, confirm }) =>
      run(async () => {
        if (!confirm) {
          throw new Error("Baneo cancelado: confirm debe ser true");
        }
        await assertCanActOnMember(runtime, user_id);
        const body: Record<string, unknown> = {};
        if (delete_message_seconds !== undefined) {
          body.delete_message_seconds = delete_message_seconds;
        }
        await runtime.rest.put(Routes.guildBan(runtime.guildId, user_id), { body, reason });
        return json({
          banned: user_id,
          reason: reason ?? null,
          delete_message_seconds: delete_message_seconds ?? 0,
        });
      }),
  );

  server.registerTool(
    "warn_user",
    {
      description:
        "Advierte a un miembro con el mismo flujo del bot: registra el warn, la auditoria, el DM si esta activo y las auto-acciones por umbral.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        reason: z.string().min(1).max(512).describe("Motivo de la advertencia"),
      },
    },
    ({ user_id, reason }) =>
      run(async () => {
        await assertCanActOnMember(runtime, user_id);
        const now = new Date();
        const warnId = newId("mcpw");

        await supabase("Warn", {
          method: "POST",
          body: JSON.stringify([
            {
              id: warnId,
              guildId: runtime.guildId,
              userId: user_id,
              moderatorId: runtime.botUserId,
              reason,
              createdAt: now.toISOString(),
            },
          ]),
        });

        await supabase("AuditLog", {
          method: "POST",
          body: JSON.stringify([
            {
              id: newId("mcpa"),
              guildId: runtime.guildId,
              actorId: runtime.botUserId,
              action: "MOD_WARN",
              targetType: "USER",
              targetId: user_id,
              details: { reason, source: "mcp" },
              createdAt: now.toISOString(),
            },
          ]),
        });

        const active = await supabase<{ id: string }[]>(
          `Warn?select=id&guildId=eq.${runtime.guildId}&userId=eq.${user_id}&revokedAt=is.null`,
        );
        const warnCount = active.length;
        const config = await loadWarnConfig(runtime.guildId);

        let muted = false;
        if (config.warnAutoMuteAt && warnCount >= config.warnAutoMuteAt) {
          const until = new Date(Date.now() + 60 * 60_000).toISOString();
          await runtime.rest.patch(Routes.guildMember(runtime.guildId, user_id), {
            body: { communication_disabled_until: until },
            reason: `Mute automatico por ${warnCount} advertencias`,
          });
          muted = true;
          await supabase("AuditLog", {
            method: "POST",
            body: JSON.stringify([
              {
                id: newId("mcpa"),
                guildId: runtime.guildId,
                actorId: "system",
                action: "MOD_AUTO_MUTE",
                targetType: "USER",
                targetId: user_id,
                details: { warnCount, reason: "Mute automatico por advertencias" },
                createdAt: new Date().toISOString(),
              },
            ]),
          });
        }

        let banned = false;
        if (config.warnAutoBanAt && warnCount >= config.warnAutoBanAt) {
          await runtime.rest.put(Routes.guildBan(runtime.guildId, user_id), {
            body: {},
            reason: `Ban automatico por ${warnCount} advertencias`,
          });
          banned = true;
          await supabase("AuditLog", {
            method: "POST",
            body: JSON.stringify([
              {
                id: newId("mcpa"),
                guildId: runtime.guildId,
                actorId: "system",
                action: "MOD_AUTO_BAN",
                targetType: "USER",
                targetId: user_id,
                details: { warnCount, reason: "Ban automatico por advertencias" },
                createdAt: new Date().toISOString(),
              },
            ]),
          });
        }

        let dm = false;
        if (config.moderationDmEnabled) {
          try {
            const channel = (await runtime.rest.post("/users/@me/channels", {
              body: { recipient_id: user_id },
            })) as { id: string };
            await runtime.rest.post(Routes.channelMessages(channel.id), {
              body: { content: `Recibiste una advertencia. Razon: ${reason}` },
            });
            dm = true;
          } catch {
            dm = false;
          }
        }

        return json({ warn_id: warnId, warn_count: warnCount, muted, banned, dm });
      }),
  );

  server.registerTool(
    "forum_delete_warning",
    {
      description:
        "Avisa en un post de foro que no corresponde, menciona el foro correcto y programa el borrado automatico. Responder no cancela el aviso.",
      inputSchema: {
        thread_id: z.string().describe("ID del post (hilo)"),
        reason: z.string().min(1).max(512).describe("Motivo del aviso"),
        minutes: z.number().int().min(1).max(10080).optional().describe("Minutos hasta el borrado, por defecto 30"),
        correct_forum_id: z.string().optional().describe("ID del foro donde si corresponde el post"),
      },
    },
    ({ thread_id, reason, minutes, correct_forum_id }) =>
      run(async () => {
        const thread = (await runtime.rest.get(Routes.channel(thread_id))) as {
          id: string;
          name: string;
          parent_id?: string | null;
          owner_id?: string;
        };
        const ownerId = thread.owner_id;
        if (!ownerId) {
          throw new Error("No pude resolver al dueno del post");
        }
        const total = minutes ?? 30;
        const expiresAt = new Date(Date.now() + total * 60_000);
        const destination = correct_forum_id ? `Va en <#${correct_forum_id}>.\n\n` : "";
        const content =
          `<@${ownerId}>, este post no corresponde a <#${thread.parent_id}>.\n\n` +
          destination +
          `Se elimina automaticamente <t:${Math.floor(expiresAt.getTime() / 1000)}:R>. ` +
          "Responder aqui no cancela el aviso: si quieres conservar el contenido, publicalo en el foro correcto.\n\n" +
          `Motivo: ${reason}`;
        const message = (await runtime.rest.post(Routes.channelMessages(thread_id), {
          body: { content, allowedMentions: { users: [ownerId] } },
        })) as { id: string };

        const data = {
          guildId: runtime.guildId,
          threadId: thread_id,
          parentChannelId: thread.parent_id ?? null,
          ownerId,
          actorId: runtime.botUserId,
          reason,
          warningMessageId: message.id,
          durationSeconds: total * 60,
          expiresAt: expiresAt.toISOString(),
          status: "ACTIVE",
          cancelledById: null,
        };
        const existing = await supabase<{ id: string }[]>(
          `ForumDeleteWarning?select=id&guildId=eq.${runtime.guildId}&threadId=eq.${thread_id}`,
        );
        if (existing.length > 0) {
          await supabase(`ForumDeleteWarning?id=eq.${existing[0].id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
          });
        } else {
          await supabase("ForumDeleteWarning", {
            method: "POST",
            body: JSON.stringify([{ id: newId("mcpfw"), ...data }]),
          });
        }

        await supabase("AuditLog", {
          method: "POST",
          body: JSON.stringify([
            {
              id: newId("mcpa"),
              guildId: runtime.guildId,
              actorId: runtime.botUserId,
              action: "FORUM_DELETE_WARNING_STARTED",
              targetType: "CHANNEL",
              targetId: thread_id,
              details: { ownerId, reason, minutes: total, source: "mcp" },
              createdAt: new Date().toISOString(),
            },
          ]),
        });

        return json({
          thread_id,
          owner_id: ownerId,
          expires_at: expiresAt.toISOString(),
          minutes: total,
          message_id: message.id,
        });
      }),
  );
}
