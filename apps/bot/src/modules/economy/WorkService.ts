import { prisma } from "@central-dev/db";
import type { EconomyJob } from "@central-dev/db";
import { defaultJobs } from "@central-dev/shared";
import { config } from "../../env.js";
import type { EconomyService } from "./EconomyService.js";

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatMs(ms: number): string {
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

export class WorkService {
  constructor(private readonly economyService: EconomyService) {}

  private async seedJobsIfMissing(guildId: string): Promise<EconomyJob[]> {
    const existing = await prisma.economyJob.findMany({
      where: { guildId, enabled: true },
    });
    if (existing.length > 0) {
      return existing;
    }
    for (const job of defaultJobs()) {
      await prisma.economyJob
        .create({ data: { guildId, ...job } })
        .catch(() => undefined);
    }
    return prisma.economyJob.findMany({ where: { guildId, enabled: true } });
  }

  async work(
    guildId: string,
    userId: string,
  ): Promise<{
    ok: boolean;
    message: string;
    pay?: number;
    job?: string;
    balance?: number;
  }> {
    const config = await this.economyService.getConfig(guildId);
    const user = await this.economyService.ensureUser(guildId, userId);

    if (user.lastWorkAt) {
      const elapsed = Date.now() - user.lastWorkAt.getTime();
      if (elapsed < config.workCooldownMs) {
        const remaining = config.workCooldownMs - elapsed;
        return {
          ok: false,
          message: `Todavia no podes trabajar. Reintenta en ${formatMs(remaining)}.`,
        };
      }
    }

    const jobs = await this.seedJobsIfMissing(guildId);
    const available = jobs.filter((job) => user.level >= job.minLevel);
    if (available.length === 0) {
      return { ok: false, message: "No hay trabajos disponibles para tu nivel." };
    }
    const job = available[randomInt(0, available.length - 1)];
    const pay = randomInt(job.minPay, job.maxPay);
    const now = new Date();

    const guarded = await prisma.economyUser.updateMany({
      where: {
        guildId,
        userId,
        lastWorkAt: user.lastWorkAt,
      },
      data: { lastWorkAt: now },
    });
    if (guarded.count === 0) {
      return { ok: false, message: "Reintenta en un momento." };
    }

    try {
      const result = await this.economyService.credit(
        guildId,
        userId,
        pay,
        "WORK",
        { job: job.name },
      );
      await this.checkAchievements(guildId, userId);
      return {
        ok: true,
        message: `Trabajaste de ${job.name} y ganaste ${pay} ${config.currencyName}.`,
        pay,
        job: job.name,
        balance: result.balance,
      };
    } catch (err) {
      await prisma.economyUser
        .updateMany({
          where: { guildId, userId, lastWorkAt: now },
          data: { lastWorkAt: user.lastWorkAt },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  private async checkAchievements(guildId: string, userId: string): Promise<void> {
    if (!config.retentionEnabled) {
      return;
    }
    const { achievementService } = await import("../../services.js");
    await achievementService.checkUnlocks(guildId, userId).catch(() => undefined);
  }

  async listJobs(
    guildId: string,
    userId: string,
  ): Promise<{ name: string; minPay: number; maxPay: number; minLevel: number; unlocked: boolean }[]> {
    const user = await this.economyService.ensureUser(guildId, userId);
    const jobs = await this.seedJobsIfMissing(guildId);
    return jobs.map((job) => ({
      name: job.name,
      minPay: job.minPay,
      maxPay: job.maxPay,
      minLevel: job.minLevel,
      unlocked: user.level >= job.minLevel,
    }));
  }
}
