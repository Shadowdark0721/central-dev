import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import fastifyMultipart from "@fastify/multipart";
import { prisma } from "@central-dev/db";
import { attachSessionHook } from "./plugins/auth.js";
import { registerRoutes } from "./routes/index.js";
import { apiConfig } from "./env.js";
import { logger } from "./logger.js";

const currentDir = dirname(fileURLToPath(import.meta.url));

export async function buildServer() {
  const app = Fastify({
    logger: { name: "central-dev-api" },
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  });

  app.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    (_request, body, done) => {
      try {
        const text = body.toString("utf8");
        done(null, text.length > 0 ? JSON.parse(text) : {});
      } catch (err) {
        done(err as Error);
      }
    },
  );

  await app.register(fastifyCookie);
  await app.register(fastifyCors, {
    origin: apiConfig.isProd ? apiConfig.publicUrl : true,
    credentials: true,
  });
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        imgSrc: ["'self'", "data:", "https:"],
        mediaSrc: ["'self'", "https:"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  });
  await app.register(fastifyRateLimit, {
    max: 120,
    timeWindow: "1 minute",
  });
  await app.register(fastifyMultipart, {
    limits: {
      fileSize: 5 * 1024 * 1024,
      files: 1,
    },
  });
  attachSessionHook(app);
  await registerRoutes(app);

  const webDist = join(currentDir, "../../web/dist");
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist, prefix: "/" });
    app.setNotFoundHandler((request, reply) => {
      if (request.method !== "GET" || request.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "No encontrado" });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}

export async function start(): Promise<void> {
  await prisma.$connect();
  const app = await buildServer();

  const listening = app.listen({ port: apiConfig.port, host: "0.0.0.0" });

  if (apiConfig.startBot) {
    try {
      logger.info("Arrancando el bot (import dinamico)");
      const { startBot } = await import("@central-dev/bot/boot");
      logger.info("Bot importado, llamando startBot");
      await startBot();
      logger.info("startBot completo");
    } catch (err) {
      logger.error(err, "No se pudo arrancar el bot");
    }
  }

  await listening;
}

start().catch((err) => {
  logger.error(err, "La API no pudo arrancar");
  process.exit(1);
});
