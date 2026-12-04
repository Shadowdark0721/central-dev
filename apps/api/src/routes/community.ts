import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { requireGuildAdmin } from "../plugins/auth.js";

type CommunityBridge = typeof import("@central-dev/bot/community");

async function withBot<T>(
  run: (bridge: CommunityBridge) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const bridge = await import("@central-dev/bot/community");
    return { ok: true, value: await run(bridge) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "El bot no esta disponible",
    };
  }
}

function csvEscape(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  let text = raw;
  if (/^[=+@]/.test(text) || text.startsWith("-")) {
    text = `'${text}`;
  }
  if (/[",\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) {
    return "";
  }
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ];
  return lines.join("\n");
}

function toJsonRows(rows: Array<Record<string, unknown>>): string {
  return JSON.stringify(rows, null, 2);
}

function parseKind(raw: string | undefined): string | null {
  if (
    raw === "audit" ||
    raw === "staff" ||
    raw === "tickets" ||
    raw === "economy"
  ) {
    return raw;
  }
  return null;
}

export async function communityRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/xp",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.communityXpConfig(guildId));
      if (!result.ok) {
        return { enabled: false, cooldownSec: 60, announceChannelId: null, roles: [] };
      }
      return result.value;
    },
  );

  app.put(
    "/guilds/:guildId/xp",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        enabled?: boolean;
        cooldownSec?: number;
        announceChannelId?: string | null;
      };
      const result = await withBot((bridge) =>
        bridge.communityXpUpdate(guildId, body),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.put(
    "/guilds/:guildId/xp/roles/:level",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, level } = request.params as {
        guildId: string;
        level: string;
      };
      const body = (request.body ?? {}) as { roleId?: string };
      if (!body.roleId) {
        return reply.code(400).send({ error: "Falta el roleId" });
      }
      const result = await withBot((bridge) =>
        bridge.communityLevelRoleUpsert(guildId, Number(level), body.roleId!),
      );
      if (!result.ok) {
        return reply.code(400).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.delete(
    "/guilds/:guildId/xp/roles/:level",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, level } = request.params as {
        guildId: string;
        level: string;
      };
      const result = await withBot((bridge) =>
        bridge.communityLevelRoleDelete(guildId, Number(level)),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/xp/top",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { limit?: string };
      const limit = Math.max(1, Math.min(Number(query.limit) || 10, 100));
      const result = await withBot((bridge) =>
        bridge.communityXpTop(guildId, limit),
      );
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.get(
    "/guilds/:guildId/automod",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) =>
        bridge.communityAutomodRules(guildId),
      );
      if (!result.ok) {
        return { enabled: false, rules: [] };
      }
      return result.value;
    },
  );

  app.put(
    "/guilds/:guildId/automod",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as { enabled?: boolean };
      const result = await withBot((bridge) =>
        bridge.communityAutomodToggle(guildId, Boolean(body.enabled)),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.post(
    "/guilds/:guildId/automod/rules",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        id?: string;
        kind?: string;
        pattern?: string;
        action?: string;
        threshold?: number;
        durationMinutes?: number;
        redirectChannelId?: string;
        exemptChannelIds?: string;
        responseMessage?: string;
        enabled?: boolean;
      };
      if (
        !body.kind ||
        !["WORD", "INVITE", "FLOOD", "CAPS", "RECRUIT"].includes(body.kind) ||
        !body.action ||
        !["DELETE", "WARN", "TIMEOUT"].includes(body.action)
      ) {
        return reply.code(400).send({ error: "Regla invalida" });
      }
      const result = await withBot((bridge) =>
        bridge.communityAutomodUpsert(guildId, {
          id: body.id,
          kind: body.kind as "WORD" | "INVITE" | "FLOOD" | "CAPS" | "RECRUIT",
          pattern: body.pattern,
          action: body.action as "DELETE" | "WARN" | "TIMEOUT",
          threshold: body.threshold,
          durationMinutes: body.durationMinutes,
          redirectChannelId: body.redirectChannelId,
          exemptChannelIds: body.exemptChannelIds,
          responseMessage: body.responseMessage,
          enabled: body.enabled,
        }),
      );
      if (!result.ok) {
        return reply.code(400).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.delete(
    "/guilds/:guildId/automod/rules/:ruleId",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, ruleId } = request.params as {
        guildId: string;
        ruleId: string;
      };
      const result = await withBot((bridge) =>
        bridge.communityAutomodDelete(guildId, ruleId),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/tags",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.communityTags(guildId));
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/tags",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        id?: string;
        name?: string;
        content?: string;
      };
      if (!body.name || !body.content) {
        return reply.code(400).send({ error: "Faltan name o content" });
      }
      const result = await withBot((bridge) =>
        bridge.communityTagUpsert(guildId, {
          id: body.id,
          name: body.name!,
          content: body.content!,
        }),
      );
      if (!result.ok) {
        return reply.code(400).send({ error: result.error });
      }
      return result.value;
    },
  );

  app.delete(
    "/guilds/:guildId/tags/:tagId",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, tagId } = request.params as {
        guildId: string;
        tagId: string;
      };
      const result = await withBot((bridge) =>
        bridge.communityTagDelete(guildId, tagId),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/polls",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.communityPolls(guildId));
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.get(
    "/guilds/:guildId/appeals",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) => bridge.communityAppeals(guildId));
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/appeals/:appealId/decide",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, appealId } = request.params as {
        guildId: string;
        appealId: string;
      };
      const body = (request.body ?? {}) as { decision?: string };
      const session = request.session;
      if (body.decision !== "APPROVED" && body.decision !== "REJECTED") {
        return reply.code(400).send({ error: "Decision invalida" });
      }
      const decision = body.decision as "APPROVED" | "REJECTED";
      const result = await withBot((bridge) =>
        bridge.communityAppealDecide(
          guildId,
          appealId,
          session?.sub ?? "dashboard",
          decision,
        ),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/voice-counters",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const result = await withBot((bridge) =>
        bridge.communityVoiceCounters(guildId),
      );
      if (!result.ok) {
        return { items: [] };
      }
      return { items: result.value };
    },
  );

  app.post(
    "/guilds/:guildId/voice-counters/setup",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        counters?: Array<{ label: string; counterType: string; roleId?: string }>;
      };
      if (
        !Array.isArray(body.counters) ||
        body.counters.length === 0 ||
        body.counters.length > 8
      ) {
        return reply.code(400).send({ error: "Indica entre 1 y 8 contadores" });
      }
      const result = await withBot((bridge) =>
        bridge.communityVoiceCounterSetup(guildId, body.counters!),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return result.value;
    },
  );

  app.delete(
    "/guilds/:guildId/voice-counters/:channelId",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, channelId } = request.params as {
        guildId: string;
        channelId: string;
      };
      const result = await withBot((bridge) =>
        bridge.communityVoiceCounterDelete(guildId, channelId),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.put(
    "/guilds/:guildId/voice-counters/:channelId/toggle",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId, channelId } = request.params as {
        guildId: string;
        channelId: string;
      };
      const body = (request.body ?? {}) as { enabled?: boolean };
      const result = await withBot((bridge) =>
        bridge.communityVoiceCounterToggle(guildId, channelId, Boolean(body.enabled)),
      );
      if (!result.ok) {
        return { ok: false };
      }
      return result.value;
    },
  );

  app.get(
    "/guilds/:guildId/export",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { kind?: string; format?: string };
      const kind = parseKind(query.kind);
      if (!kind) {
        return reply.code(400).send({ error: "Tipo invalido (audit|staff|tickets|economy)" });
      }
      const format = query.format === "json" ? "json" : "csv";
      let rows: Array<Record<string, unknown>> = [];

      if (kind === "audit") {
        const audit = await prisma.auditLog.findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
          take: 5000,
        });
        rows = audit.map((row) => ({
          id: row.id,
          action: row.action,
          actorId: row.actorId ?? "",
          targetType: row.targetType ?? "",
          targetId: row.targetId ?? "",
          details: row.details ? JSON.stringify(row.details) : "",
          createdAt: row.createdAt.toISOString(),
        }));
      } else if (kind === "tickets") {
        const tickets = await prisma.ticket.findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
        });
        rows = tickets.map((ticket) => ({
          id: ticket.id,
          number: ticket.number,
          reason: ticket.reason ?? "",
          openerId: ticket.openerId,
          status: ticket.status,
          claimedById: ticket.claimedById ?? "",
          closedById: ticket.closedById ?? "",
          closedAt: ticket.closedAt?.toISOString() ?? "",
          createdAt: ticket.createdAt.toISOString(),
        }));
      } else if (kind === "economy") {
        const transactions = await prisma.economyTransaction.findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
          take: 5000,
        });
        rows = transactions.map((row) => ({
          id: row.id,
          userId: row.userId ?? "",
          type: row.type,
          currency: row.currency,
          amount: row.amount,
          balanceAfter: row.balanceAfter,
          meta: row.meta ? JSON.stringify(row.meta) : "",
          createdAt: row.createdAt.toISOString(),
        }));
      } else {
        const reviews = await prisma.ticketReview.findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
        });
        rows = reviews.map((row) => ({
          id: row.id,
          staffId: row.staffId,
          reviewerId: row.reviewerId,
          rating: row.rating,
          comment: row.comment ?? "",
          ticketId: row.ticketId,
          createdAt: row.createdAt.toISOString(),
        }));
      }

      const body = format === "json" ? toJsonRows(rows) : toCsv(rows);
      reply
        .header(
          "Content-Disposition",
          `attachment; filename="${kind}-${guildId}.${format}"`,
        )
        .header("Content-Type", format === "json" ? "application/json" : "text/csv; charset=utf-8");
      return reply.send(body);
    },
  );
}
