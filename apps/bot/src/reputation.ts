import { reputationService } from "./services.js";
import { getClient } from "./clientStore.js";

export { reputationService };

export async function reputationSearchMembers(
  guildId: string,
  query: string,
  limit = 25,
): Promise<Array<{ id: string; username: string | null; avatar: string | null }>> {
  try {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId);
    return await reputationService.searchMembers(guild, query, limit);
  } catch {
    return [];
  }
}

export async function reputationGuildNames(
  guildIds: string[],
): Promise<Array<{ id: string; name: string | null }>> {
  const names = await reputationService.resolveGuildNames(guildIds);
  return [...names.entries()].map(([id, name]) => ({ id, name }));
}

export async function reputationProfiles(
  guildId: string | null,
  userIds: string[],
): Promise<Array<{ id: string; username: string | null; avatar: string | null }>> {
  let guild = null;
  if (guildId) {
    try {
      const client = getClient();
      guild = await client.guilds.fetch(guildId);
    } catch {
      guild = null;
    }
  }
  const profiles = await reputationService.resolveProfiles(guild, userIds);
  return [...profiles.entries()].map(([id, profile]) => ({
    id,
    username: profile.username,
    avatar: profile.avatar,
  }));
}

export async function reputationProfileForGuild(
  guildId: string,
  userId: string,
) {
  let guild = null;
  try {
    const client = getClient();
    guild = await client.guilds.fetch(guildId);
  } catch {
    guild = null;
  }
  return reputationService.profileForGuild(guildId, userId, guild);
}

export async function reputationNotifyEntry(
  guildId: string,
  userId: string,
  actorName: string,
  kind: "BLACKLIST" | "WATCHLIST" | "SCAM",
): Promise<void> {
  try {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId);
    await reputationService.notifyEntry(guild, userId, actorName, kind);
  } catch {
    void 0;
  }
}
