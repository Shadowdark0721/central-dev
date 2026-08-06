import { getClient } from "./clientStore.js";
import { setupService } from "./services.js";
import type { SetupResult } from "./modules/setup/SetupService.js";

export async function runSetup(guildId: string): Promise<SetupResult> {
  const guild = await getClient().guilds.fetch(guildId);
  return setupService.run(guild);
}
