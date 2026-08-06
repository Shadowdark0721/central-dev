import type { FastifyInstance } from "fastify";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function setupRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/guilds/:guildId/setup",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { runSetup } = await import("@central-dev/bot/setup");
        return await runSetup(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );

  app.post(
    "/guilds/:guildId/permissions/apply",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { applyGuildPermissions } = await import("@central-dev/bot/setup");
        return await applyGuildPermissions(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({
          ok: false,
          reason,
          panelUpdated: false,
          transcriptUpdated: false,
          ticketsFixed: 0,
        });
      }
    },
  );

  app.post(
    "/guilds/:guildId/channels/capture-style",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { captureGuildChannelStyle } = await import(
          "@central-dev/bot/setup"
        );
        return await captureGuildChannelStyle(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );
}
