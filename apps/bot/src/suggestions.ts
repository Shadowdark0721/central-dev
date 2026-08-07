import { prisma } from "@central-dev/db";
import { getClient } from "./clientStore.js";
import { suggestionService, suggestionSetupService } from "./services.js";
import type { SuggestionSetupResult } from "./modules/suggestions/SuggestionSetupService.js";

export async function setupSuggestions(
  guildId: string,
): Promise<SuggestionSetupResult> {
  const guild = await getClient().guilds.fetch(guildId);
  return suggestionSetupService.run(guild);
}

export async function decideSuggestionFromApi(
  guildId: string,
  suggestionId: string,
  decision: "approve" | "reject",
  actorId: string,
): Promise<{ ok: boolean; reason?: string }> {
  const suggestion = await prisma.suggestion.findFirst({
    where: { id: suggestionId, guildId },
  });
  if (!suggestion) {
    return { ok: false, reason: "Sugerencia no encontrada" };
  }
  const result = await suggestionService.decide(
    suggestionId,
    actorId,
    decision,
  );
  return { ok: result.ok, reason: result.ok ? undefined : result.message };
}
