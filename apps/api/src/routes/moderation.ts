import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type { WarnDTO, WarnListDTO, WarnUserDTO } from "@central-dev/shared";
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

async function getBotGuild(guildId: string) {
  const { getClient } = await import("@central-dev/bot/clientStore");
  const client = getClient();
  const guild = await client.guilds.fetch(guildId);
  return { client, guild };
}

async function resolveWarnProfiles(
  guildId: string,
  userIds: string[],
): Promise<Map<string, WarnUserDTO>> {
  const profiles = new Map<string, WarnUserDTO>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return profiles;

  let client: Awaited<ReturnType<typeof getBotGuild>>["client"] | null = null;
  try {
    const bot = await getBotGuild(guildId);
    client = bot.client;
  } catch {
    void 0;
  }
  if (client) {
    await Promise.all(
      unique.map(async (userId) => {
        try {
          const user = await client!.users.fetch(userId);
          profiles.set(userId, {
            username: user.globalName ?? user.username,
            avatar: user.avatar,
          });
        } catch {
          void 0;
        }
      }),
    );
  }
  return profiles;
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
      const profiles = await resolveWarnProfiles(guildId, [
        ...items.map((warn) => warn.userId),
        ...items.map((warn) => warn.moderatorId),
      ]);
      return {
        items: items.map((warn) => ({
          ...toWarnDTO(warn),
          user: profiles.get(warn.userId) ?? null,
          moderator: profiles.get(warn.moderatorId) ?? null,
        })),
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
