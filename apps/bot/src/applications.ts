import { applicationService } from "./services.js";

export async function announceApplications(
  guildId: string,
  kind?: string,
) {
  return applicationService.announce(guildId, kind);
}

export async function terminateApplications(
  guildId: string,
  kind?: string,
) {
  return applicationService.terminate(guildId, kind);
}
