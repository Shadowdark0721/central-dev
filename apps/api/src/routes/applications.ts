import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import {
  applicationDecisionSchema,
  normalizeApplicationAnswers,
} from "@central-dev/shared";
import type { ApplicationDTO, ApplicationStatusValue } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

const STATUSES: ApplicationStatusValue[] = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
];

const MIDDLEMAN_LABEL_FILTER = { reasonLabel: { contains: "iddleman" } };

function applicationKindFilter(kind: string | undefined) {
  if (kind === "middleman") return { ...MIDDLEMAN_LABEL_FILTER };
  if (kind === "staff") return { NOT: { ...MIDDLEMAN_LABEL_FILTER } };
  return {};
}

async function enrichApplications<
  T extends { ticketId: string; userId: string },
>(items: T[]): Promise<
  Array<T & { userName: string | null; userAvatarUrl: string | null }>
> {
  if (items.length === 0) return [];
  const messages = await prisma.ticketMessage.findMany({
    where: {
      ticketId: { in: items.map((item) => item.ticketId) },
      authorId: { in: items.map((item) => item.userId) },
    },
    select: {
      ticketId: true,
      authorId: true,
      authorName: true,
      authorAvatarUrl: true,
    },
    orderBy: { sentAt: "asc" },
  });
  const byTicket = new Map<
    string,
    { userName: string | null; userAvatarUrl: string | null }
  >();
  for (const message of messages) {
    if (byTicket.has(message.ticketId)) continue;
    const item = items.find(
      (candidate) =>
        candidate.ticketId === message.ticketId &&
        candidate.userId === message.authorId,
    );
    if (!item) continue;
    byTicket.set(message.ticketId, {
      userName: message.authorName,
      userAvatarUrl: message.authorAvatarUrl,
    });
  }
  return items.map((item) => ({
    ...item,
    userName: byTicket.get(item.ticketId)?.userName ?? null,
    userAvatarUrl: byTicket.get(item.ticketId)?.userAvatarUrl ?? null,
  }));
}

function toApplicationDTO(application: {
  answers: unknown;
  createdAt: Date;
  updatedAt: Date;
  decidedAt: Date | null;
  [key: string]: unknown;
}): { answers: unknown; createdAt: string; updatedAt: string; decidedAt: string | null } {
  return {
    ...application,
    answers: normalizeApplicationAnswers(application.answers),
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
    decidedAt: application.decidedAt?.toISOString() ?? null,
  };
}

export async function applicationRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/applications",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { status?: string; kind?: string };
      const status = STATUSES.includes(query.status as ApplicationStatusValue)
        ? (query.status as ApplicationStatusValue)
        : undefined;
      const where = {
        guildId,
        ...(status ? { status } : {}),
        ...applicationKindFilter(query.kind),
      };
      const [rawItems, total] = await Promise.all([
        prisma.application.findMany({
          where,
          orderBy: { createdAt: "desc" },
        }),
        prisma.application.count({ where }),
      ]);
      const enriched = await enrichApplications(rawItems);
      return {
        items: enriched.map(toApplicationDTO) as unknown as ApplicationDTO[],
        total,
      };
    },
  );

  app.get(
    "/guilds/:guildId/applications/:applicationId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, applicationId } = request.params as {
        guildId: string;
        applicationId: string;
      };
      const application = await prisma.application.findFirst({
        where: { id: applicationId, guildId },
      });
      if (!application) {
        return reply.code(404).send({ error: "Postulacion no encontrada" });
      }
      const [enriched] = await enrichApplications([application]);
      return toApplicationDTO(enriched) as unknown as ApplicationDTO;
    },
  );

  app.post(
    "/guilds/:guildId/applications/:applicationId/decide",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, applicationId } = request.params as {
        guildId: string;
        applicationId: string;
      };
      const parsed = applicationDecisionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.application.findFirst({
        where: { id: applicationId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Postulacion no encontrada" });
      }
      if (existing.status !== "PENDING") {
        return reply
          .code(400)
          .send({ error: "Esta postulacion ya fue decidida" });
      }
      const status: ApplicationStatusValue =
        parsed.data.decision === "approve" ? "ACCEPTED" : "REJECTED";
      const updated = await prisma.application.updateMany({
        where: { id: applicationId, guildId, status: "PENDING" },
        data: {
          status,
          decidedById: request.session?.sub ?? null,
          decidedAt: new Date(),
        },
      });
      if (updated.count === 0) {
        return reply
          .code(400)
          .send({ error: "Esta postulacion ya fue decidida" });
      }
      const enriched = await enrichApplications([existing]);
      return toApplicationDTO({
        ...enriched[0]!,
        status,
        decidedById: request.session?.sub ?? null,
        decidedAt: new Date(),
      }) as unknown as ApplicationDTO;
    },
  );

  app.post(
    "/guilds/:guildId/applications/announce",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { kind?: string };
      try {
        const { announceApplications } = await import(
          "@central-dev/bot/applications"
        );
        return await announceApplications(guildId, query.kind);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );

  app.post(
    "/guilds/:guildId/applications/terminate",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { kind?: string };
      try {
        const { terminateApplications } = await import(
          "@central-dev/bot/applications"
        );
        return await terminateApplications(guildId, query.kind);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );
}
