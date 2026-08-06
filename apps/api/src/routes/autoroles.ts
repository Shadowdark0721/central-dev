import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  joinRoleUpdateSchema,
  reactionEntryCreateSchema,
  reactionMessageCreateSchema,
  reactionMessagePublishSchema,
  reactionMessageUpdateSchema,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function autoroleRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/autorole",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const joinRole = await prisma.guildJoinRole.findUnique({
        where: { guildId },
      });
      const roleId =
        joinRole?.roleId && joinRole.roleId !== "0" ? joinRole.roleId : null;
      return {
        guildId,
        roleId,
        enabled: joinRole?.enabled ?? false,
      };
    },
  );

  app.put(
    "/guilds/:guildId/autorole",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = joinRoleUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const nextRoleId =
        parsed.data.roleId && parsed.data.roleId !== "0"
          ? parsed.data.roleId
          : parsed.data.roleId === null
            ? "0"
            : undefined;
      const update: { roleId?: string; enabled?: boolean } = {};
      if (nextRoleId !== undefined) {
        update.roleId = nextRoleId;
      }
      if (parsed.data.enabled !== undefined) {
        update.enabled = parsed.data.enabled;
      }
      const joinRole = await prisma.guildJoinRole.upsert({
        where: { guildId },
        update,
        create: {
          guildId,
          roleId: nextRoleId && nextRoleId !== "0" ? nextRoleId : "0",
          enabled: parsed.data.enabled ?? Boolean(nextRoleId && nextRoleId !== "0"),
        },
      });
      const roleId =
        joinRole.roleId && joinRole.roleId !== "0" ? joinRole.roleId : null;
      return {
        guildId,
        roleId,
        enabled: joinRole.enabled,
      };
    },
  );

  app.get(
    "/guilds/:guildId/reaction-messages",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.reactionRoleMessage.findMany({
        where: { guildId },
        include: { entries: true },
        orderBy: { createdAt: "desc" },
      });
    },
  );

  app.post(
    "/guilds/:guildId/reaction-messages",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = reactionMessageCreateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const message = await prisma.reactionRoleMessage.create({
        data: { guildId, ...parsed.data },
        include: { entries: true },
      });
      return reply.code(201).send(message);
    },
  );

  app.post(
    "/guilds/:guildId/reaction-messages/publish",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = reactionMessagePublishSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      try {
        const { publishReactionMessage } = await import(
          "@central-dev/bot/autoroles"
        );
        const message = await publishReactionMessage(
          guildId,
          parsed.data.channelId,
          parsed.data,
        );
        return reply.code(201).send(message);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
    },
  );

  app.put(
    "/guilds/:guildId/reaction-messages/:messageId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, messageId } = request.params as {
        guildId: string;
        messageId: string;
      };
      const parsed = reactionMessageUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.reactionRoleMessage.findFirst({
        where: { id: messageId, guildId },
      });
      if (!existing) {
        return reply
          .code(404)
          .send({ error: "Mensaje de reaction roles no encontrado" });
      }
      try {
        const { updateReactionMessage } = await import(
          "@central-dev/bot/autoroles"
        );
        return await updateReactionMessage(guildId, messageId, parsed.data);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
    },
  );

  app.delete(
    "/guilds/:guildId/reaction-messages/:messageId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, messageId } = request.params as {
        guildId: string;
        messageId: string;
      };
      const deleted = await prisma.reactionRoleMessage.deleteMany({
        where: { id: messageId, guildId },
      });
      if (deleted.count === 0) {
        return reply
          .code(404)
          .send({ error: "Mensaje de reaction roles no encontrado" });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/reaction-messages/:messageId/entries",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, messageId } = request.params as {
        guildId: string;
        messageId: string;
      };
      const message = await prisma.reactionRoleMessage.findFirst({
        where: { id: messageId, guildId },
      });
      if (!message) {
        return reply
          .code(404)
          .send({ error: "Mensaje de reaction roles no encontrado" });
      }
      return prisma.reactionRoleEntry.findMany({
        where: { messageId },
        orderBy: { createdAt: "asc" },
      });
    },
  );

  app.post(
    "/guilds/:guildId/reaction-messages/:messageId/entries",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, messageId } = request.params as {
        guildId: string;
        messageId: string;
      };
      const parsed = reactionEntryCreateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const message = await prisma.reactionRoleMessage.findFirst({
        where: { id: messageId, guildId },
      });
      if (!message) {
        return reply
          .code(404)
          .send({ error: "Mensaje de reaction roles no encontrado" });
      }
      try {
        const { addReactionEntry } = await import(
          "@central-dev/bot/autoroles"
        );
        const result = await addReactionEntry(
          messageId,
          parsed.data.emoji,
          parsed.data.roleId,
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.message });
        }
        const entry = await prisma.reactionRoleEntry.findUnique({
          where: {
            messageId_emoji: {
              messageId,
              emoji: result.key ?? parsed.data.emoji,
            },
          },
        });
        if (entry) {
          return reply.code(201).send(entry);
        }
        return reply
          .code(500)
          .send({ error: "No se pudo leer la entrada recien creada" });
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
    },
  );

  app.delete(
    "/guilds/:guildId/reaction-messages/:messageId/entries/:entryId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, messageId, entryId } = request.params as {
        guildId: string;
        messageId: string;
        entryId: string;
      };
      const entry = await prisma.reactionRoleEntry.findFirst({
        where: { id: entryId, messageId },
      });
      if (!entry) {
        return reply.code(404).send({ error: "Entrada no encontrada" });
      }
      try {
        const { removeReactionEntry } = await import(
          "@central-dev/bot/autoroles"
        );
        const result = await removeReactionEntry(messageId, entry.emoji);
        if (!result.ok) {
          return reply.code(400).send({ error: result.message });
        }
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
      return reply.code(204).send();
    },
  );
}
