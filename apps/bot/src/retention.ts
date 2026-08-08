import type { GiveawayPrizeType, GuildBackup, GuildBackupSchedule } from "@central-dev/db";
import {
  achievementService,
  backupService,
  dailyQuestService,
  giveawayService,
  seasonalEventService,
} from "./services.js";
import { getClient } from "./clientStore.js";

export async function retentionGiveawayCreate(
  guildId: string,
  input: {
    channelId: string;
    prizeType: GiveawayPrizeType;
    prizeValue?: number;
    prizeRoleId?: string;
    winners?: number;
    durationMs: number;
  },
): Promise<{ ok: boolean; error?: string; id?: string }> {
  const result = await giveawayService.create(guildId, input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, id: result.giveaway?.id };
}

export async function retentionGiveawayCancel(
  guildId: string,
  giveawayId: string,
): Promise<{ ok: boolean; error?: string }> {
  return giveawayService.cancel(guildId, giveawayId);
}

export async function retentionGiveawayReroll(
  guildId: string,
  giveawayId: string,
): Promise<{ ok: boolean; error?: string; winners?: string[] }> {
  const result = await giveawayService.reroll(guildId, giveawayId);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, winners: result.winners };
}

export async function retentionGiveawayList(guildId: string) {
  return giveawayService.list(guildId);
}

export async function retentionQuestsToday(guildId: string, userId: string) {
  return dailyQuestService.listWithProgress(guildId, userId);
}

export async function retentionQuestClaim(
  guildId: string,
  userId: string,
  questId: string,
): Promise<{ ok: boolean; message: string; rewardCoins?: number; rewardGems?: number }> {
  return dailyQuestService.claim(guildId, userId, questId);
}

export async function retentionAchievementsSeed(guildId: string) {
  return achievementService.seed(guildId);
}

export async function retentionAchievementsProfile(guildId: string, userId: string) {
  return achievementService.profile(guildId, userId);
}

export async function retentionAchievementsCheck(
  guildId: string,
  userId: string,
): Promise<{ unlocked: number }> {
  const fresh = await achievementService.checkUnlocks(guildId, userId);
  return { unlocked: fresh.length };
}

export async function retentionEventCreate(
  guildId: string,
  input: {
    name: string;
    startsAt: Date;
    endsAt: Date;
    rewardRoleId?: string;
    leaderboardPeriod?: "WEEKLY" | "MONTHLY";
    maxPosition?: number;
  },
) {
  return seasonalEventService.create(guildId, input);
}

export async function retentionEventCancel(
  guildId: string,
  eventId: string,
): Promise<{ ok: boolean; error?: string }> {
  return seasonalEventService.cancel(guildId, eventId);
}

export async function retentionEventList(guildId: string) {
  return seasonalEventService.list(guildId);
}

export async function backupCapture(
  guildId: string,
  options: { components: string[]; label?: string; includeMessages?: boolean },
): Promise<{ ok: boolean; error?: string; backupId?: string }> {
  const client = getClient();
  const guild = await client.guilds.fetch(guildId).catch(() => null);
  if (!guild) {
    return { ok: false, error: "No tengo acceso al servidor." };
  }
  return backupService.capture(guild, options);
}

export async function backupRestore(
  guildId: string,
  backupId: string,
): Promise<{ ok: boolean; error?: string }> {
  const client = getClient();
  const guild = await client.guilds.fetch(guildId).catch(() => null);
  if (!guild) {
    return { ok: false, error: "No tengo acceso al servidor." };
  }
  const backup = await backupService.detail(backupId);
  if (!backup || backup.guildId !== guildId) {
    return { ok: false, error: "Backup no encontrado." };
  }
  const result = await backupService.restore(guild, backup);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true };
}

export async function backupClone(
  guildId: string,
  backupId: string,
  targetGuildId: string,
): Promise<{ ok: boolean; error?: string }> {
  const client = getClient();
  const backup = await backupService.detail(backupId);
  if (!backup || backup.guildId !== guildId) {
    return { ok: false, error: "Backup no encontrado." };
  }
  const targetGuild = await client.guilds.fetch(targetGuildId).catch(() => null);
  if (!targetGuild) {
    return { ok: false, error: "No tengo acceso al servidor destino." };
  }
  const result = await backupService.cloneToGuild(backup, targetGuild);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true };
}

export async function backupCreateSchedule(
  guildId: string,
  input: { cron: string; components?: string[]; keepLast?: number },
): Promise<{ ok: boolean; error?: string; id?: string }> {
  return backupService.createSchedule(guildId, input);
}

export async function backupDeleteSchedule(
  guildId: string,
  scheduleId: string,
): Promise<{ ok: boolean; error?: string }> {
  return backupService.deleteSchedule(guildId, scheduleId);
}

export async function backupListSchedules(guildId: string): Promise<GuildBackupSchedule[]> {
  return backupService.listSchedules(guildId);
}

export async function backupRunSchedule(
  guildId: string,
  scheduleId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { backupScheduleService } = await import("./services.js");
  return backupScheduleService.runSchedule(guildId, scheduleId);
}

export type BackupRow = GuildBackup;
