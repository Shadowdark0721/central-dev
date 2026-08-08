import { prisma } from "@central-dev/db";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";
import { BackupService, isCronDue } from "./BackupService.js";

const TICK_MS = 60_000;

export class BackupScheduleService {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly backupService: BackupService) {}

  start(): void {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick().catch((err) =>
        logger.error(err, "Fallo el tick de backups"),
      );
    }, TICK_MS);
  }

  async tick(): Promise<{ ran: number }> {
    const now = new Date();
    const schedules = await prisma.guildBackupSchedule.findMany({
      where: { enabled: true },
    });
    let ran = 0;
    for (const schedule of schedules) {
      if (schedule.lastRunAt) {
        const last = new Date(schedule.lastRunAt);
        if (last.getMinutes() === now.getMinutes() && last.getHours() === now.getHours()) {
          continue;
        }
      }
      if (!isCronDue(schedule.cron, now)) {
        continue;
      }
      const client = getClient();
      const guild = await client.guilds.fetch(schedule.guildId).catch(() => null);
      if (!guild) {
        continue;
      }
      const components = Array.isArray(schedule.components)
        ? (schedule.components as string[])
        : ["roles", "channels", "perms", "config"];
      const result = await this.backupService.capture(guild, {
        components,
        label: `auto:${schedule.cron}`,
      });
      if (result.ok) {
        await this.backupService.prune(schedule.guildId, schedule.keepLast);
      }
      await prisma.guildBackupSchedule
        .update({
          where: { id: schedule.id },
          data: { lastRunAt: now },
        })
        .catch(() => undefined);
      ran += 1;
    }
    return { ran };
  }

  async runSchedule(
    guildId: string,
    scheduleId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const schedule = await prisma.guildBackupSchedule.findFirst({
      where: { id: scheduleId, guildId },
    });
    if (!schedule) {
      return { ok: false, error: "Schedule no encontrado." };
    }
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return { ok: false, error: "No tengo acceso al servidor." };
    }
    const components = Array.isArray(schedule.components)
      ? (schedule.components as string[])
      : ["roles", "channels", "perms", "config"];
    const result = await this.backupService.capture(guild, {
      components,
      label: `manual:${schedule.cron}`,
    });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    await prisma.guildBackupSchedule
      .update({
        where: { id: schedule.id },
        data: { lastRunAt: new Date() },
      })
      .catch(() => undefined);
    return { ok: true };
  }
}
