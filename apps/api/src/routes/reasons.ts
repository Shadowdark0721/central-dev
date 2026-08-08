import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { reasonCreateSchema, reasonUpdateSchema } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function reasonRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/reasons",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return prisma.ticketReason.findMany({
        where: { guildId },
        orderBy: { sortOrder: "asc" },
      });
    },
  );

  app.post(
    "/guilds/:guildId/reasons",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = reasonCreateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const reason = await prisma.ticketReason.create({
        data: {
          guildId,
          ...parsed.data,
          isApplication:
            parsed.data.isApplication ??
            /postulaci/i.test(parsed.data.label),
        },
      });
      return reply.code(201).send(reason);
    },
  );

  app.put(
    "/guilds/:guildId/reasons/:reasonId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, reasonId } = request.params as {
        guildId: string;
        reasonId: string;
      };
      const parsed = reasonUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.ticketReason.findFirst({
        where: { id: reasonId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Razon no encontrada" });
      }
      const reason = await prisma.ticketReason.update({
        where: { id: reasonId },
        data: parsed.data,
      });
      return reason;
    },
  );

  app.delete(
    "/guilds/:guildId/reasons/:reasonId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, reasonId } = request.params as {
        guildId: string;
        reasonId: string;
      };
      const deleted = await prisma.ticketReason.deleteMany({
        where: { id: reasonId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Razon no encontrada" });
      }
      return reply.code(204).send();
    },
  );
}
