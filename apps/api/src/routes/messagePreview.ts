import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireGuildAdmin } from "../plugins/auth.js";

const previewSchema = z.object({
  kind: z.enum(["welcome", "goodbye", "boost"]),
  channelId: z.string().min(1),
  userId: z.string().regex(/^\d{17,20}$/).optional(),
});

const cardPreviewSchema = z.object({
  card: z.unknown(),
  username: z.string().max(64).optional(),
  server: z.string().max(100).optional(),
  memberCount: z.number().int().min(0).max(10_000_000).optional(),
  boost: z.number().int().min(0).max(1000).optional(),
  avatarUrl: z.string().max(2000).nullable().optional(),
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

  app.post(
    "/guilds/:guildId/messages/card-preview",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const parsed = cardPreviewSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Datos invalidos de la tarjeta" });
      }
      try {
        const { renderCardPreview } = await import("@central-dev/bot/messages");
        const result = await renderCardPreview({
          card: parsed.data.card ?? {},
          username: parsed.data.username,
          server: parsed.data.server,
          memberCount: parsed.data.memberCount,
          boost: parsed.data.boost,
          avatarUrl: parsed.data.avatarUrl,
        });
        if (!result.ok) {
          return reply.code(400).send({ error: result.error });
        }
        return {
          dataUrl: `data:image/png;base64,${result.png.toString("base64")}`,
        };
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : "No se pudo renderizar la tarjeta";
        return reply.code(503).send({ error: reason });
      }
    },
  );
}