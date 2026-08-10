import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireGuildAdmin } from "../plugins/auth.js";

const previewSchema = z.object({
  kind: z.enum(["welcome", "goodbye", "boost"]),
  channelId: z.string().min(1),
  userId: z.string().regex(/^\d{17,20}$/).optional(),
});

export async function messagePreviewRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/guilds/:guildId/messages/preview",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = previewSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: "Datos invalidos: necesitas kind, channelId y userId opcional" });
      }
      const { kind, channelId } = parsed.data;
      const userId =
        parsed.data.userId ?? (request.session?.sub ? String(request.session.sub) : undefined);
      try {
        const { sendPreview } = await import("@central-dev/bot/messages");
        const result = await sendPreview(guildId, kind, channelId, userId);
        if (!result.ok) {
          return reply
            .code(400)
            .send({ error: result.error ?? "No se pudo enviar la prueba" });
        }
        return result;
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "El bot no esta disponible";
        return reply.code(503).send({ error: reason });
      }
    },
  );
}