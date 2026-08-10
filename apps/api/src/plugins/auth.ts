import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { SessionUserDTO } from "@central-dev/shared";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { prisma } from "@central-dev/db";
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

export async function requireSession(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  if (!request.session) {
    return reply.code(401).send({ error: "No autenticado" });
  }
  return undefined;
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

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function requireGuildAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  if (!request.session) {
    return reply.code(401).send({ error: "No autenticado" });
  }
  const { guildId } = request.params as { guildId: string };
  if (!SNOWFLAKE.test(guildId)) {
    return reply.code(400).send({ error: "Id de servidor invalido" });
  }
  const userIsOwner = OWNER_DISCORD_USER_IDS.includes(request.session.sub);
  if (userIsOwner) {
    return undefined;
  }
  const grant = await prisma.dashboardAccess.findUnique({
    where: {
      guildId_userId: {
        guildId,
        userId: request.session.sub,
      },
    },
  });
  if (!grant) {
    return reply
      .code(403)
      .send({ error: "No tienes permiso para usar el dashboard de este servidor" });
  }
  if (grant.level === "VIEW" && !READ_METHODS.has(request.method)) {
    return reply
      .code(403)
      .send({ error: "Solo lectura: no puedes modificar en este servidor" });
  }
  return undefined;
}
