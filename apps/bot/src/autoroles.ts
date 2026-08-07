import { getClient } from "./clientStore.js";
import { reactionRoleService, joinRoleService } from "./services.js";
import { parseEmoji } from "./modules/autoroles/ReactionRoleService.js";

export { parseEmoji };

export async function applyJoinRoleToAll(
  guildId: string,
): Promise<{ ok: boolean; reason?: string; assigned: number; bots: number }> {
  const guild = await getClient().guilds.fetch(guildId);
  return joinRoleService.applyToAll(guild);
}

export interface ReactionEntryInput {
  emoji: string;
  roleId: string;
}

export interface ReactionPublishInput {
  title?: string;
  description?: string;
  color?: number | null;
  entries?: ReactionEntryInput[];
}

export interface ReactionUpdateInput {
  title?: string | null;
  description?: string | null;
  color?: number | null;
  active?: boolean;
}

export async function publishReactionMessage(
  guildId: string,
  channelId: string,
  input: ReactionPublishInput,
) {
  const guild = await getClient().guilds.fetch(guildId);
  return reactionRoleService.publish(guild, channelId, input);
}

export async function updateReactionMessage(
  guildId: string,
  messageId: string,
  patch: ReactionUpdateInput,
) {
  const guild = await getClient().guilds.fetch(guildId);
  return reactionRoleService.update(guild, messageId, patch);
}

export interface ReactionEntryResult {
  ok: boolean;
  message: string;
  key?: string;
}

export async function addReactionEntry(
  messageId: string,
  emoji: string,
  roleId: string,
): Promise<ReactionEntryResult> {
  return reactionRoleService.addEntry(messageId, emoji, roleId);
}

export async function removeReactionEntry(
  messageId: string,
  emoji: string,
): Promise<ReactionEntryResult> {
  return reactionRoleService.removeEntry(messageId, emoji);
}
