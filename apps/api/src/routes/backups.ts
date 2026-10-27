import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { BACKUP_COMPONENTS } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

type BackupBridge = typeof import("@central-dev/bot/retention");

async function withBot<T>(
  run: (bridge: BackupBridge) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const bridge = await import("@central-dev/bot/retention");
    return { ok: true, value: await run(bridge) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "El bot no esta disponible",
    };
  }
}

const VALID_COMPONENTS = new Set(BACKUP_COMPONENTS.map((item) => item.id));

export async function backupRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/backups",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const items = await prisma.guildBackup.findMany({
        where: { guildId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          guildId: true,
          label: true,
          components: true,
          includeMessages: true,
          iconContentType: true,
          sizeBytes: true,
          createdAt: true,
          assets: { select: { kind: true, name: true, sizeBytes: true } },
        },
        take: 50,
      });
      return { items };
    },
  );

  app.post(
    "/guilds/:guildId/backups",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        components?: string[];
        label?: string;
        includeMessages?: boolean;
      };
      const components = (body.components ?? ["roles", "channels", "perms", "config"]).filter(
        (id) => VALID_COMPONENTS.has(id),
      );
      if (components.length === 0) {
        return reply.code(400).send({ error: "Elegi al menos un componente" });
      }
      void withBot((bridge) =>
        bridge.backupCapture(guildId, {
          components,
          label: body.label ?? undefined,
          includeMessages: body.includeMessages === true,
        }),
      )
        .then((result) => {
          if (!result.ok) {
            app.log.error({ guildId, error: result.error }, "Fallo la captura de backup");
            return;
          }
          if (!result.value.ok) {
            app.log.error(
              { guildId, error: result.value.error },
              "Fallo la captura de backup",
            );
          }
        })
        .catch((err) => {
          app.log.error({ guildId, err }, "Fallo la captura de backup");
        });
      return reply.code(202).send({ ok: true, pending: true });
    },
  );

  app.get(
    "/guilds/:guildId/backups/:backupId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, backupId } = request.params as {
        guildId: string;
        backupId: string;
      };
      const backup = await prisma.guildBackup.findFirst({
        where: { id: backupId, guildId },
        select: {
          id: true,
          guildId: true,
          label: true,
          components: true,
          includeMessages: true,
          iconContentType: true,
          sizeBytes: true,
          createdAt: true,
          assets: { select: { kind: true, name: true, contentType: true, sizeBytes: true } },
        },
      });
      if (!backup) {
        return reply.code(404).send({ error: "Backup no encontrado" });
      }
      return backup;
    },
  );

  app.delete(
    "/guilds/:guildId/backups/:backupId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, backupId } = request.params as {
        guildId: string;
        backupId: string;
      };
      const deleted = await prisma.guildBackup.deleteMany({
        where: { id: backupId, guildId },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: "Backup no encontrado" });
      }
      return reply.code(204).send();
    },
  );

  app.post(
    "/guilds/:guildId/backups/:backupId/restore",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, backupId } = request.params as {
        guildId: string;
        backupId: string;
      };
      const result = await withBot((bridge) =>
        bridge.backupRestore(guildId, backupId),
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

  app.post(
    "/guilds/:guildId/backups/:backupId/clone",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, backupId } = request.params as {
        guildId: string;
        backupId: string;
      };
      const body = (request.body ?? {}) as { targetGuildId?: string };
      if (!body.targetGuildId || !/^\d{17,20}$/.test(body.targetGuildId)) {
        return reply.code(400).send({ error: "Falta el targetGuildId (snowflake valido)" });
      }
      const result = await withBot((bridge) =>
        bridge.backupClone(guildId, backupId, body.targetGuildId!),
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
    "/guilds/:guildId/backups/schedules",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const items = await prisma.guildBackupSchedule.findMany({
        where: { guildId },
        orderBy: { createdAt: "desc" },
      });
      return { items };
    },
  );

  app.post(
    "/guilds/:guildId/backups/schedules",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = (request.body ?? {}) as {
        cron?: string;
        components?: string[];
        keepLast?: number;
      };
      if (!body.cron) {
        return reply.code(400).send({ error: "Falta el cron" });
      }
      const components = (body.components ?? ["roles", "channels", "perms", "config"]).filter(
        (id) => VALID_COMPONENTS.has(id),
      );
      const result = await withBot((bridge) =>
        bridge.backupCreateSchedule(guildId, {
          cron: body.cron!,
          components,
          keepLast: body.keepLast ?? 5,
        }),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return reply.code(201).send(result.value);
    },
  );

  app.post(
    "/guilds/:guildId/backups/schedules/:scheduleId/run",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, scheduleId } = request.params as {
        guildId: string;
        scheduleId: string;
      };
      const result = await withBot((bridge) =>
        bridge.backupRunSchedule(guildId, scheduleId),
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
    "/guilds/:guildId/backups/schedules/:scheduleId",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId, scheduleId } = request.params as {
        guildId: string;
        scheduleId: string;
      };
      const result = await withBot((bridge) =>
        bridge.backupDeleteSchedule(guildId, scheduleId),
      );
      if (!result.ok) {
        return reply.code(503).send({ error: result.error });
      }
      if (!result.value.ok) {
        return reply.code(400).send({ error: result.value.error });
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/guilds/:guildId/backups/components",
    { preHandler: [requireGuildAdmin] },
    async () => ({ components: BACKUP_COMPONENTS }),
  );
}
