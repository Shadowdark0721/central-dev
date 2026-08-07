import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { suggestionDecisionSchema } from "@central-dev/shared";
import type {
  SuggestionDTO,
  SuggestionListDTO,
  SuggestionStatusValue,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

const STATUSES: SuggestionStatusValue[] = [
  "PENDING",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
];

function toSuggestionDTO(suggestion: {
  createdAt: Date;
  updatedAt: Date;
  decidedAt: Date | null;
  [key: string]: unknown;
}): SuggestionDTO {
  return {
    ...suggestion,
    createdAt: suggestion.createdAt.toISOString(),
    updatedAt: suggestion.updatedAt.toISOString(),
    decidedAt: suggestion.decidedAt?.toISOString() ?? null,
  } as unknown as SuggestionDTO;
}

export async function suggestionRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/guilds/:guildId/suggestions/setup",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { setupSuggestions } = await import(
          "@central-dev/bot/suggestions"
        );
        return await setupSuggestions(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );

  app.get(
    "/guilds/:guildId/suggestions",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { status?: string };
      const status = STATUSES.includes(query.status as SuggestionStatusValue)
        ? (query.status as SuggestionStatusValue)
        : undefined;
      const where = {
        guildId,
        ...(status ? { status } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.suggestion.findMany({
          where,
          orderBy: { createdAt: "desc" },
        }),
        prisma.suggestion.count({ where }),
      ]);
      return {
        items: items.map(toSuggestionDTO),
        total,
      } as SuggestionListDTO;
    },
  );

  app.get(
    "/guilds/:guildId/suggestions/leaderboard",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const items = await prisma.suggestion.findMany({
        where: { guildId, status: { not: "REJECTED" } },
        orderBy: [{ upvotes: "desc" }, { createdAt: "asc" }],
        take: 25,
      });
      return {
        items: items.map(toSuggestionDTO),
        total: items.length,
      } as SuggestionListDTO;
    },
  );

  app.post(
    "/guilds/:guildId/suggestions/:suggestionId/decide",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, suggestionId } = request.params as {
        guildId: string;
        suggestionId: string;
      };
      const parsed = suggestionDecisionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const existing = await prisma.suggestion.findFirst({
        where: { id: suggestionId, guildId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Sugerencia no encontrada" });
      }
      if (
        existing.status !== "PENDING" &&
        existing.status !== "IN_REVIEW"
      ) {
        return reply
          .code(400)
          .send({ error: "Esta sugerencia ya fue decidida" });
      }
      try {
        const { decideSuggestionFromApi } = await import(
          "@central-dev/bot/suggestions"
        );
        const result = await decideSuggestionFromApi(
          guildId,
          suggestionId,
          parsed.data.decision,
          request.session?.sub ?? "",
        );
        if (!result.ok) {
          return reply.code(400).send({ error: result.reason });
        }
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        request.log.warn({ guildId, suggestionId, reason }, "Sin bot para decidir sugerencia");
        if (
          existing.status === "IN_REVIEW" &&
          parsed.data.decision === "approve"
        ) {
          return reply.code(503).send({
            error: "El bot no esta disponible para publicar la sugerencia",
          });
        }
        const status: SuggestionStatusValue =
          parsed.data.decision === "approve" ? "APPROVED" : "REJECTED";
        await prisma.suggestion.update({
          where: { id: suggestionId },
          data: {
            status,
            decidedById: request.session?.sub ?? null,
            decidedAt: new Date(),
          },
        });
        await prisma.auditLog
          .create({
            data: {
              guildId,
              actorId: request.session?.sub ?? null,
              action:
                parsed.data.decision === "approve"
                  ? "SUGGESTION_APPROVED"
                  : "SUGGESTION_REJECTED",
              targetType: "SUGGESTION",
              targetId: suggestionId,
            },
          })
          .catch(() => undefined);
      }
      const updated = await prisma.suggestion.findUnique({
        where: { id: suggestionId },
      });
      return toSuggestionDTO(updated!);
    },
  );
}
