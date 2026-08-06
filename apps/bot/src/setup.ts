import { getClient } from "./clientStore.js";
import { setupService } from "./services.js";
import type {
  ApplyPermissionsResult,
  SetupResult,
} from "./modules/setup/SetupService.js";
import { captureChannelStyle } from "./modules/tickets/channelStyle.js";
import type { GuildChannelStyle } from "@central-dev/shared";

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

export async function captureGuildChannelStyle(
  guildId: string,
): Promise<
  { ok: true; style: GuildChannelStyle } | { ok: false; reason: string }
> {
  const guild = await getClient().guilds.fetch(guildId);
  return captureChannelStyle(guild);
}
