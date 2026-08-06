import type { FastifyInstance } from "fastify";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function resourcesRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/resources",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      try {
        const { getGuildResources } = await import(
          "@central-dev/bot/guildResources"
        );
        return await getGuildResources(guildId);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
    },
  );
}