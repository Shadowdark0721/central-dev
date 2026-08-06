import { getClient } from "./clientStore.js";
import { reactionRoleService } from "./services.js";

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
