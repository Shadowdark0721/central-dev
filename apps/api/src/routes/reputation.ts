import type { FastifyInstance } from "fastify";
import {
  reputationEntrySchema,
  reputationEntryUpdateSchema,
  reputationEvidenceSchema,
  reputationSettingsSchema,
  vouchSchema,
  type PublicReputationDTO,
  type PublicReputationLogDTO,
  type ReputationEntryListDTO,
  type ReputationLeaderboardDTO,
  type ReputationProfileDTO,
  type ReputationSettingsDTO,
  type VouchListDTO,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

const SNOWFLAKE = /^\d{17,20}$/;

export async function reputationRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/reputation/settings",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const { reputationService } = await import("@central-dev/bot/reputation");
      return (await reputationService.settingsFor(guildId)) as ReputationSettingsDTO;
    },
  );

  app.put(
    "/guilds/:guildId/reputation/settings",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = reputationSettingsSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const { reputationService } = await import("@central-dev/bot/reputation");
      const settings = await reputationService.updateSettings(
        guildId,
        parsed.data,
        request.session?.sub ?? null,
      );
      return settings as ReputationSettingsDTO;
    },
  );

  app.get(
    "/guilds/:guildId/reputation/lookup",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const { q } = request.query as { q?: string };
      if (!q || q.trim().length < 2) {
        return { items: [] };
      }
      const { reputationSearchMembers } = await import("@central-dev/bot/reputation");
      const items = await reputationSearchMembers(guildId, q.trim(), 25);
      return { items };
    },
  );

  app.get(
    "/guilds/:guildId/reputation/profile/:userId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, userId } = request.params as {
        guildId: string;
        userId: string;
      };
      if (!SNOWFLAKE.test(userId)) {
        return reply.code(400).send({ error: "Usuario invalido" });
      }
      const { reputationProfileForGuild } = await import("@central-dev/bot/reputation");
      return (await reputationProfileForGuild(guildId, userId)) as ReputationProfileDTO;
    },
  );

  app.get(
    "/guilds/:guildId/reputation/entries",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        userId?: string;
        q?: string;
        status?: string;
        kind?: string;
        network?: string;
        limit?: string;
        offset?: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const list = await reputationService.listEntries(guildId, {
        userId: query.userId && SNOWFLAKE.test(query.userId) ? query.userId : undefined,
        query: query.q?.trim() || undefined,
        status:
          query.status === "PENDING" ||
          query.status === "ACTIVE" ||
          query.status === "REVOKED"
            ? query.status
            : undefined,
        kind:
          query.kind === "BLACKLIST" ||
          query.kind === "WATCHLIST" ||
          query.kind === "SCAM"
            ? query.kind
            : undefined,
        network: query.network === "true",
        limit: query.limit ? Number(query.limit) : undefined,
        offset: query.offset ? Number(query.offset) : undefined,
      });
      return list as ReputationEntryListDTO;
    },
  );

  app.post(
    "/guilds/:guildId/reputation/entries",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = reputationEntrySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const { reputationService, reputationNotifyEntry } = await import(
        "@central-dev/bot/reputation"
      );
      const entry = await reputationService.createEntry(
        {
          guildId,
          userId: parsed.data.userId,
          actorId: request.session?.sub ?? null,
          kind: parsed.data.kind,
          severity: parsed.data.severity,
          status: parsed.data.status,
          reason: parsed.data.reason,
          publicSummary: parsed.data.publicSummary,
          internalNote: parsed.data.internalNote,
          tags: parsed.data.tags,
          expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
          evidence: parsed.data.evidence,
        },
        null,
      );
      void reputationNotifyEntry(
        guildId,
        entry.userId,
        request.session?.username ?? "dashboard",
        entry.kind,
      );
      return entry;
    },
  );

  app.patch(
    "/guilds/:guildId/reputation/entries/:entryId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, entryId } = request.params as {
        guildId: string;
        entryId: string;
      };
      const parsed = reputationEntryUpdateSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const { reputationService } = await import("@central-dev/bot/reputation");
      const entry = await reputationService.updateEntry(
        guildId,
        entryId,
        {
          ...parsed.data,
          expiresAt:
            parsed.data.expiresAt === undefined
              ? undefined
              : parsed.data.expiresAt
                ? new Date(parsed.data.expiresAt)
                : null,
        },
        request.session?.sub ?? null,
        null,
      );
      if (!entry) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      return entry;
    },
  );

  app.post(
    "/guilds/:guildId/reputation/entries/:entryId/revoke",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, entryId } = request.params as {
        guildId: string;
        entryId: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.revokeEntry(
        guildId,
        entryId,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      return { ok: true };
    },
  );

  app.delete(
    "/guilds/:guildId/reputation/entries/:entryId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, entryId } = request.params as {
        guildId: string;
        entryId: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.deleteEntry(
        guildId,
        entryId,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      return { ok: true };
    },
  );

  app.post(
    "/guilds/:guildId/reputation/entries/:entryId/evidence",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, entryId } = request.params as {
        guildId: string;
        entryId: string;
      };
      const parsed = reputationEvidenceSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      if (!parsed.data.url && !parsed.data.content && !parsed.data.label) {
        return reply.code(400).send({ error: "Evidencia vacia" });
      }
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.addEvidence(
        guildId,
        entryId,
        parsed.data,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Registro no encontrado" });
      }
      return { ok: true };
    },
  );

  app.delete(
    "/guilds/:guildId/reputation/evidence/:evidenceId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, evidenceId } = request.params as {
        guildId: string;
        evidenceId: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.deleteEvidence(
        guildId,
        evidenceId,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Evidencia no encontrada" });
      }
      return { ok: true };
    },
  );

  app.get(
    "/guilds/:guildId/reputation/vouches",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        userId?: string;
        fromUserId?: string;
        network?: string;
        includeRevoked?: string;
        limit?: string;
        offset?: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const list = await reputationService.listVouches(guildId, {
        userId: query.userId && SNOWFLAKE.test(query.userId) ? query.userId : undefined,
        fromUserId:
          query.fromUserId && SNOWFLAKE.test(query.fromUserId)
            ? query.fromUserId
            : undefined,
        network: query.network === "true",
        includeRevoked: query.includeRevoked === "true",
        limit: query.limit ? Number(query.limit) : undefined,
        offset: query.offset ? Number(query.offset) : undefined,
      });
      return list as VouchListDTO;
    },
  );

  app.post(
    "/guilds/:guildId/reputation/vouches",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = vouchSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos" });
      }
      const fromUserId = parsed.data.fromUserId ?? request.session?.sub;
      if (!fromUserId) {
        return reply.code(400).send({ error: "Falta el autor del vouch" });
      }
      const { reputationService } = await import("@central-dev/bot/reputation");
      const result = await reputationService.createVouch(
        {
          guildId,
          fromUserId,
          toUserId: parsed.data.toUserId,
          actorId: request.session?.sub ?? null,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
          ticketId: parsed.data.ticketId,
          source: "DASHBOARD",
        },
        null,
      );
      if (!result.ok) {
        return reply.code(400).send({ error: result.message });
      }
      return result.vouch;
    },
  );

  app.post(
    "/guilds/:guildId/reputation/vouches/:vouchId/revoke",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, vouchId } = request.params as {
        guildId: string;
        vouchId: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.revokeVouch(
        guildId,
        vouchId,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Vouch no encontrado" });
      }
      return { ok: true };
    },
  );

  app.delete(
    "/guilds/:guildId/reputation/vouches/:vouchId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, vouchId } = request.params as {
        guildId: string;
        vouchId: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const ok = await reputationService.deleteVouch(
        guildId,
        vouchId,
        request.session?.sub ?? null,
      );
      if (!ok) {
        return reply.code(404).send({ error: "Vouch no encontrado" });
      }
      return { ok: true };
    },
  );

  app.get(
    "/guilds/:guildId/reputation/leaderboard",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { network?: string; limit?: string };
      const { reputationService } = await import("@central-dev/bot/reputation");
      const board = await reputationService.leaderboard(
        guildId,
        query.limit ? Number(query.limit) : 25,
        query.network === "true",
      );
      return board as ReputationLeaderboardDTO;
    },
  );

  app.get(
    "/reputation/log",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
    },
    async (request) => {
      const query = request.query as {
        q?: string;
        kind?: string;
        guildId?: string;
        limit?: string;
        offset?: string;
      };
      const { reputationService } = await import("@central-dev/bot/reputation");
      return (await reputationService.publicLog({
        query: query.q?.trim() || undefined,
        kind:
          query.kind === "BLACKLIST" ||
          query.kind === "WATCHLIST" ||
          query.kind === "SCAM"
            ? query.kind
            : undefined,
        guildId:
          query.guildId && SNOWFLAKE.test(query.guildId) ? query.guildId : undefined,
        limit: query.limit ? Number(query.limit) : undefined,
        offset: query.offset ? Number(query.offset) : undefined,
      })) as PublicReputationLogDTO;
    },
  );

  app.get(
    "/reputation/:userId",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      if (!SNOWFLAKE.test(userId)) {
        return reply.code(400).send({ error: "Usuario invalido" });
      }
      const { reputationService } = await import("@central-dev/bot/reputation");
      return (await reputationService.publicProfile(userId)) as PublicReputationDTO;
    },
  );
}
