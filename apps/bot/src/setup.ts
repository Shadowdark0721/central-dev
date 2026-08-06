import { getClient } from "./clientStore.js";
import { setupService } from "./services.js";
import type {
  ApplyPermissionsResult,
  SetupResult,
} from "./modules/setup/SetupService.js";

export async function runSetup(guildId: string): Promise<SetupResult> {
  const guild = await getClient().guilds.fetch(guildId);
  return setupService.run(guild);
}

export async function applyGuildPermissions(
  guildId: string,
): Promise<ApplyPermissionsResult> {
  const guild = await getClient().guilds.fetch(guildId);
  return setupService.applyPermissions(guild);
}
