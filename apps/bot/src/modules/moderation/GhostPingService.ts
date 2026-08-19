import { Routes } from "discord.js";
import { prisma } from "@central-dev/db";
import { isOwnerUser } from "../../util/admin.js";
import { logger } from "../../logger.js";
import { getClient } from "../../clientStore.js";

const INTERVAL_MS = 1200;

type GhostJob = {
  guildId: string;
  userId: string;
  channelId: string;
  content: string | null;
  hitCount: number;
  lastAliveCheck?: number;
};

export class GhostPingService {
  private jobs = new Map<string, GhostJob>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastSendAtByChannel = new Map<string, number>();
  private channelTail = new Map<string, Promise<unknown>>();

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

  private runInChannel(channelId: string, fn: () => Promise<void>): Promise<void> {
    const prev = this.channelTail.get(channelId) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    this.channelTail.set(
      channelId,
      run.then(() => undefined).catch(() => undefined),
    );
    return run;
  }

  private stop(key: string): void {
    this.jobs.delete(key);
    this.clearTimer(key);
  }

  private persistHits(job: GhostJob): void {
    void prisma.ghostPing
      .update({
        where: { guildId_userId: { guildId: job.guildId, userId: job.userId } },
        data: { hitCount: job.hitCount },
      })
      .catch(() => {
        this.stop(this.key(job.guildId, job.userId));
      });
  }

  private async tick(key: string): Promise<void> {
    const job = this.jobs.get(key);
    if (!job) return;
    const started = Date.now();
    let ok = false;
    try {
      await this.runInChannel(job.channelId, async () => {
        const gap =
          INTERVAL_MS - (Date.now() - (this.lastSendAtByChannel.get(job.channelId) ?? 0));
        if (gap > 0) {
          await new Promise((resolve) => setTimeout(resolve, gap));
        }
        if (!this.jobs.has(key)) return;
        const now = Date.now();
        if (now - (job.lastAliveCheck ?? 0) >= 4000) {
          job.lastAliveCheck = now;
          const row = await prisma.ghostPing.findUnique({
            where: { guildId_userId: { guildId: job.guildId, userId: job.userId } },
            select: { id: true },
          });
          if (!row) {
            this.stop(key);
            return;
          }
        }
        if (!this.jobs.has(key)) return;
        const client = getClient();
        const created = (await client.rest.post(
          Routes.channelMessages(job.channelId),
          {
            body: {
              content: job.content
                ? `<@${job.userId}> ${job.content}`
                : `<@${job.userId}>`,
              allowed_mentions: { parse: [], users: [job.userId] },
            },
          },
        )) as { id: string };
        this.lastSendAtByChannel.set(job.channelId, Date.now());
        ok = true;
        job.hitCount += 1;
        if (job.hitCount % 10 === 0) {
          this.persistHits(job);
        }
        if (created?.id) {
          void client.rest
            .delete(Routes.channelMessage(job.channelId, created.id))
            .catch(() => undefined);
        }
      });
    } catch (err) {
      logger.warn({ err, key }, "Fallo un ping fantasma");
    }
    if (!this.jobs.has(key)) return;
    this.arm(
      key,
      ok ? Math.max(50, INTERVAL_MS - (Date.now() - started)) : INTERVAL_MS,
    );
  }

  async start(): Promise<void> {
    try {
      const rows = await prisma.ghostPing.findMany({
        select: { guildId: true, userId: true, channelId: true, content: true, hitCount: true },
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
    const key = this.key(guildId, userId);
    const existingRow = await prisma.ghostPing.findUnique({
      where: { guildId_userId: { guildId, userId } },
      select: { hitCount: true },
    });
    const hitCount = this.jobs.get(key)?.hitCount ?? existingRow?.hitCount ?? 0;
    await prisma.ghostPing.upsert({
      where: { guildId_userId: { guildId, userId } },
      create: { guildId, userId, actorId, channelId, content: text },
      update: { actorId, channelId, content: text },
    });
    this.jobs.set(key, { guildId, userId, channelId, content: text, hitCount });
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
    const key = this.key(guildId, userId);
    const live = this.jobs.get(key);
    this.stop(key);
    const existing = await prisma.ghostPing.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!existing && !live) {
      return {
        ok: false,
        message: `<@${userId}> no tiene ping fantasma activo.`,
      };
    }
    if (existing) {
      await prisma.ghostPing.delete({
        where: { guildId_userId: { guildId, userId } },
      });
    }
    const hits = live?.hitCount ?? existing?.hitCount ?? 0;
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
      message: `Ping fantasma desactivado para <@${userId}>. Le cayeron ${hits} pings.`,
    };
  }

  async list(guildId: string) {
    const rows = await prisma.ghostPing.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      ...row,
      hitCount: this.jobs.get(this.key(row.guildId, row.userId))?.hitCount ?? row.hitCount,
    }));
  }
}
