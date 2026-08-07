import { activityService } from "./services.js";

export async function runActivitySetup(
  guildId: string,
): Promise<{
  ok: boolean;
  reason?: string;
  created: string[];
  existing: string[];
  registered: number;
  assigned: number;
}> {
  return activityService.runSetup(guildId);
}

export async function runActivityDailyJob(): Promise<void> {
  await activityService.runDailyJob();
}

export async function runActivityRecalc(
  guildId: string,
): Promise<{ ok: boolean; reason?: string }> {
  return activityService.recalcGuild(guildId);
}

export async function runActivityWeekly(
  guildId?: string,
): Promise<{ ok: boolean; reason?: string; announced: number }> {
  return activityService.runWeeklyJob(guildId);
}
