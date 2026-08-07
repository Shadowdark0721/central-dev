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
