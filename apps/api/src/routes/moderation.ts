import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type { WarnDTO, WarnListDTO } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

function toWarnDTO(warn: {
  createdAt: Date;
  revokedAt: Date | null;
  [key: string]: unknown;
}): WarnDTO {
  return {
    ...warn,
    createdAt: warn.createdAt.toISOString(),
    revokedAt: warn.revokedAt?.toISOString() ?? null,
  } as unknown as WarnDTO;
}

export async function moderationRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/warnings",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { userId?: string };
      const where = {
        guildId,
        ...(query.userId ? { userId: query.userId } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.warn.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
        prisma.warn.count({ where }),
      ]);
      return {
        items: items.map(toWarnDTO),
        total,
      } as WarnListDTO;
    },
  );

  app.delete(
    "/guilds/:guildId/warnings/:warnId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, warnId } = request.params as {
        guildId: string;
        warnId: string;
      };
      const warn = await prisma.warn.findFirst({
        where: { id: warnId, guildId },
      });
      if (!warn) {
        return reply.code(404).send({ error: "Advertencia no encontrada" });
      }
      if (warn.revokedAt) {
        return reply.code(400).send({ error: "Advertencia ya removida" });
      }
      const updated = await prisma.warn.update({
        where: { id: warnId },
        data: { revokedAt: new Date(), revokedById: request.session?.sub ?? null },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId: request.session?.sub ?? null,
            action: "MOD_WARN_REMOVED",
            targetType: "WARN",
            targetId: warnId,
          },
        })
        .catch(() => undefined);
      return toWarnDTO(updated);
    },
  );
}
