import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type BanVoteStatus } from "@central-dev/db";
import type {
  BanVoteDTO,
  BanVoteListDTO,
  ForcedNickDTO,
  ForcedNickListDTO,
  WarnDTO,
  WarnListDTO,
  WarnUserDTO,
} from "@central-dev/shared";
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

function toForcedNickDTO(row: {
  createdAt: Date;
  updatedAt: Date;
  [key: string]: unknown;
}): ForcedNickDTO {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } as unknown as ForcedNickDTO;
}

function toBanVoteDTO(vote: {
  createdAt: Date;
  closedAt: Date | null;
  [key: string]: unknown;
}): BanVoteDTO {
  return {
    ...vote,
    createdAt: vote.createdAt.toISOString(),
    closedAt: vote.closedAt?.toISOString() ?? null,
  } as unknown as BanVoteDTO;
}

async function withBot<T>(
  guildId: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bot offline";
    throw new Error(message);
  }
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

    app.post(
      "/guilds/:guildId/warnings",
      { preHandler: [requireGuildAdmin] },
      async (request, reply) => {
        const { guildId } = request.params as { guildId: string };
        const body = request.body as { userId?: string; reason?: string };
        if (!body?.userId || !/^\d{17,20}$/.test(body.userId)) {
          return reply.code(400).send({ error: "Usuario invalido" });
        }
        const actorId = request.session?.sub;
        if (!actorId) {
          return reply.code(401).send({ error: "No autenticado" });
        }
        const { guild } = await getBotGuild(guildId);
        const actor = await guild.members.fetch(actorId).catch(() => null);
        if (!actor) {
          return reply.code(403).send({ error: "No estas en el servidor" });
        }
        const { moderationService } = await import("@central-dev/bot/services");
        const result = await moderationService.warn(
          guild,
          actor,
          body.userId,
          body.reason?.trim() || "Sin razon",
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.message });
        }
        return result;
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

  app.get(
    "/guilds/:guildId/forced-nicks",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const [items, total] = await Promise.all([
        prisma.forcedNick.findMany({
          where: { guildId },
          orderBy: { updatedAt: "desc" },
        }),
        prisma.forcedNick.count({ where: { guildId } }),
      ]);
      const profiles = await resolveWarnProfiles(guildId, [
        ...items.map((row) => row.userId),
        ...items.map((row) => row.setById ?? ""),
      ]);
      return {
        items: items.map((row) => ({
          ...toForcedNickDTO(row),
          user: profiles.get(row.userId) ?? null,
          setBy: row.setById ? profiles.get(row.setById) ?? null : null,
        })),
        total,
      } as ForcedNickListDTO;
    },
  );

  const forcedNickBodySchema = z.object({
    userId: z.string().regex(/^\d{17,20}$/),
    nickname: z.string().trim().min(1).max(32),
  });

  app.post(
    "/guilds/:guildId/forced-nicks",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = forcedNickBodySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const actorId = request.session?.sub;
      if (!actorId) {
        return reply.code(401).send({ error: "Sesion invalida" });
      }
      try {
        const { forceNickname } = await import("@central-dev/bot/forcedNick");
        const result = await withBot(guildId, () =>
          forceNickname(
            guildId,
            actorId,
            parsed.data.userId,
            parsed.data.nickname,
          ),
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.message });
        }
        return { ok: true, message: result.message };
      } catch (err) {
        return reply.code(503).send({
          error:
            err instanceof Error ? err.message : "El bot no esta disponible",
        });
      }
    },
  );

  app.delete(
    "/guilds/:guildId/forced-nicks/:userId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      const actorId = request.session?.sub;
      if (!actorId) {
        return reply.code(401).send({ error: "Sesion invalida" });
      }
      try {
        const { releaseForcedNickname } = await import(
          "@central-dev/bot/forcedNick"
        );
        const result = await withBot(guildId, () =>
          releaseForcedNickname(guildId, actorId, userId),
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.message });
        }
        return { ok: true, message: result.message };
      } catch (err) {
        return reply.code(503).send({
          error:
            err instanceof Error ? err.message : "El bot no esta disponible",
        });
      }
    },
  );

  app.get(
    "/guilds/:guildId/ban-votes",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { status?: string };
      const status: BanVoteStatus | undefined =
        query.status === "ACTIVE" ||
        query.status === "PASSED" ||
        query.status === "CANCELLED" ||
        query.status === "JUDGE_BANNED"
          ? query.status
          : undefined;
      const where = {
        guildId,
        ...(status ? { status } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.banVote.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.banVote.count({ where }),
      ]);
      return {
        items: items.map(toBanVoteDTO),
        total,
      } as BanVoteListDTO;
    },
  );

  app.delete(
    "/guilds/:guildId/ban-votes/:banVoteId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, banVoteId } = request.params as {
        guildId: string;
        banVoteId: string;
      };
      const actorId = request.session?.sub;
      if (!actorId) {
        return reply.code(401).send({ error: "Sesion invalida" });
      }
      try {
        const { cancelBanVoteFromApi } = await import("@central-dev/bot/banVote");
        const result = await withBot(guildId, () =>
          cancelBanVoteFromApi(guildId, banVoteId, actorId),
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.reason ?? "No se pudo cancelar" });
        }
        return { ok: true };
      } catch (err) {
        return reply.code(503).send({
          error:
            err instanceof Error ? err.message : "El bot no esta disponible",
        });
      }
    },
  );
}
