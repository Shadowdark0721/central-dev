import type { FastifyInstance } from "fastify";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function panelRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/guilds/:guildId/panel/sync",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { syncPanel } = await import("@central-dev/bot/sync");
        const result = await syncPanel(guildId);
        return result;
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );

  app.post(
    "/guilds/:guildId/panel/republish",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { republishPanel } = await import("@central-dev/bot/sync");
        const result = await republishPanel(guildId);
        return result;
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ ok: false, reason });
      }
    },
  );
}
