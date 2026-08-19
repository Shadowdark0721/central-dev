import { prisma } from "@central-dev/db";
import { isOwnerUser } from "../../util/admin.js";
import { logger } from "../../logger.js";

const INTERVAL_MS = 1250;

type GhostJob = {
  guildId: string;
  userId: string;
  channelId: string;
  content: string | null;
};

export class GhostPingService {
  private jobs = new Map<string, GhostJob>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  private clearTimer(key: string): void {
    const timer = this.timers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(key);
    }
  }

  private arm(key: string, delay: number): void {
    this.clearTimer(key);
    const timer = setTimeout(() => {
      void this.tick(key);
    }, delay);
    this.timers.set(key, timer);
  }

  private async tick(key: string): Promise<void> {
    const job = this.jobs.get(key);
    if (!job) return;
    try {
      const { getClient } = await import("../../clientStore.js");
      const client = getClient();
      const channel = await client.channels.fetch(job.channelId).catch(() => null);
      if (channel && channel.isTextBased() && "send" in channel) {
        const sent = await channel.send({
          content: job.content
            ? `<@${job.userId}> ${job.content}`
            : `<@${job.userId}>`,
          allowedMentions: { users: [job.userId] },
        });
        void sent.delete().catch(() => undefined);
      }
    } catch (err) {
      logger.warn({ err, key }, "Fallo un ping fantasma");
    }
    if (this.jobs.has(key)) {
      this.arm(key, INTERVAL_MS);
    }
  }

  async start(): Promise<void> {
    try {
      const rows = await prisma.ghostPing.findMany({
        select: { guildId: true, userId: true, channelId: true, content: true },
      });
      for (const row of rows) {
        const key = this.key(row.guildId, row.userId);
        this.jobs.set(key, row);
        this.arm(key, 250);
      }
      logger.info({ count: this.jobs.size }, "Pings fantasma cargados");
    } catch (err) {
      logger.error(err, "No se pudieron cargar los pings fantasma");
    }
  }

  async enable(
    guildId: string,
    actorId: string,
    userId: string,
    channelId: string,
    content?: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    if (isOwnerUser(userId)) {
      return { ok: false, message: "No puedes ponerle ping fantasma al dueno del bot." };
    }
    if (userId === actorId) {
      return { ok: false, message: "No puedes ponerte ping fantasma a ti mismo." };
    }
    const text = content?.trim() ? content.trim().slice(0, 1800) : null;
    await prisma.ghostPing.upsert({
      where: { guildId_userId: { guildId, userId } },
      create: { guildId, userId, actorId, channelId, content: text },
      update: { actorId, channelId, content: text },
    });
    const key = this.key(guildId, userId);
    this.jobs.set(key, { guildId, userId, channelId, content: text });
    this.arm(key, 0);
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "MOD_GHOST_PING_ON",
          targetType: "USER",
          targetId: userId,
          details: { channelId, content: text },
        },
      })
      .catch(() => undefined);
    return {
      ok: true,
      message: text
        ? `Ping fantasma activo para <@${userId}> en <#${channelId}> con texto.`
        : `Ping fantasma activo para <@${userId}> en <#${channelId}>. Menciona y borra hasta que lo desactives.`,
    };
  }

  async disable(
    guildId: string,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.ghostPing.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!existing) {
      return {
        ok: false,
        message: `<@${userId}> no tiene ping fantasma activo.`,
      };
    }
    await prisma.ghostPing.delete({
      where: { guildId_userId: { guildId, userId } },
    });
    const key = this.key(guildId, userId);
    this.jobs.delete(key);
    this.clearTimer(key);
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "MOD_GHOST_PING_OFF",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);
    return {
      ok: true,
      message: `Ping fantasma desactivado para <@${userId}>.`,
    };
  }

  async list(guildId: string) {
    return prisma.ghostPing.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
  }
}
