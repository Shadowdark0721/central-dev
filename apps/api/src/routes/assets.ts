import type { FastifyInstance } from "fastify";
import { requireGuildAdmin } from "../plugins/auth.js";
import {
  AssetsError,
  isAllowedImageMime,
  uploadGuildAsset,
} from "../services/supabaseStorage.js";

export async function assetRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/guilds/:guildId/assets",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const data = await request.file().catch(() => undefined);

      if (!data) {
        return reply.code(400).send({ error: "Falta el archivo de imagen" });
      }
      const { mimetype } = data;
      if (!isAllowedImageMime(mimetype)) {
        return reply
          .code(400)
          .send({ error: "Formato de imagen no soportado (png, jpg, webp, gif)" });
      }
      const buffer = await data.toBuffer();
      if (!buffer || buffer.length === 0) {
        return reply.code(400).send({ error: "Archivo vacio" });
      }
      try {
        const { url } = await uploadGuildAsset(guildId, mimetype, buffer);
        return { url };
      } catch (err) {
        if (err instanceof AssetsError) {
          return reply.code(err.status).send({ error: err.message });
        }
        request.log.error({ err, guildId }, "Fallo la subida de asset");
        return reply.code(500).send({ error: "No se pudo subir la imagen" });
      }
    },
  );
}