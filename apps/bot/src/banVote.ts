import { banVoteService } from "./services.js";

export async function cancelBanVoteFromApi(
  guildId: string,
  banVoteId: string,
  actorId: string,
): Promise<{ ok: boolean; reason?: string }> {
  const result = await banVoteService.cancel(guildId, banVoteId, actorId);
  return { ok: result.ok, reason: result.ok ? undefined : result.message };
}
