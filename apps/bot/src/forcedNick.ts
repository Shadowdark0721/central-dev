import { getClient } from "./clientStore.js";
import { forcedNickService } from "./services.js";

export async function listForcedNicks(guildId: string) {
  return forcedNickService.list(guildId);
}

export async function forceNickname(
  guildId: string,
  actorId: string,
  userId: string,
  nickname: string,
) {
  const guild = await getClient().guilds.fetch(guildId);
  return forcedNickService.force(guild, actorId, userId, nickname);
}

export async function releaseForcedNickname(
  guildId: string,
  actorId: string,
  userId: string,
) {
  const guild = await getClient().guilds.fetch(guildId);
  return forcedNickService.release(guild, actorId, userId);
}
