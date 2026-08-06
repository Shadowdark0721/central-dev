import { applicationService } from "./services.js";

export async function announceApplications(guildId: string) {
  return applicationService.announce(guildId);
}

export async function terminateApplications(guildId: string) {
  return applicationService.terminate(guildId);
}
