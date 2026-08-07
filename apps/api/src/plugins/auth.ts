import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { SessionUserDTO } from "@central-dev/shared";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { apiConfig } from "../env.js";
import { verifySession } from "../auth/session.js";

declare module "fastify" {
  interface FastifyRequest {
    session: SessionUserDTO | null;
  }
}

export function attachSessionHook(app: FastifyInstance): void {
  app.decorateRequest("session", null);
  app.addHook("preHandler", async (request) => {
    const token = request.cookies?.session;
    request.session = token ? await verifySession(token) : null;
  });
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  if (!request.session) {
    return reply.code(401).send({ error: "No autenticado" });
  }
  if (!OWNER_DISCORD_USER_IDS.includes(request.session.sub)) {
    return reply
      .code(403)
      .send({ error: "Solo el dueno del bot puede acceder al dashboard" });
  }
  return undefined;
}

const SNOWFLAKE = /^\d{17,20}$/;

export async function requireGuildAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  if (!request.session) {
    return reply.code(401).send({ error: "No autenticado" });
  }
  if (!OWNER_DISCORD_USER_IDS.includes(request.session.sub)) {
    return reply
      .code(403)
      .send({ error: "Solo el dueno del bot puede acceder al dashboard" });
  }
  const { guildId } = request.params as { guildId: string };
  if (!SNOWFLAKE.test(guildId)) {
    return reply.code(400).send({ error: "Id de servidor invalido" });
  }
  const canManage =
    apiConfig.adminRoleIds.includes(request.session.sub) ||
    request.session.guilds.some((guild) => guild.id === guildId);
  if (!canManage) {
    return reply
      .code(403)
      .send({ error: "No tienes permisos sobre este servidor" });
  }
  return undefined;
}
