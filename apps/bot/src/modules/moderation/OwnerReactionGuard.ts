import {
  type Client,
  type Guild,
  type Message,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from "discord.js";
import { config } from "../../env.js";
import { logger } from "../../logger.js";
import { isOwnerUser } from "../../util/admin.js";
import type { ForcedMuteService } from "./ForcedMuteService.js";

const MUTE_MINUTES = 5;
const REPEAT_WINDOW_MS = 60_000;

const OFFENSIVE_EMOJIS = new Set([
  "\u{1F3F3}‍\u{1F308}",
  "\u{1F308}",
  "\u{1F4A9}",
  "\u{1F92E}",
  "\u{1F922}",
  "\u{1F595}",
  "\u{1F921}",
]);

const OFFENSIVE_CUSTOM_NAME = /gay|lgbt|pride|rainbow|arcoiris|poop|mierda|vomit|puke|asco/i;

const SOFT_TERMS = new Set(["gay", "gei", "gai", "ogay", "oge", "ogei"]);

const HARD_SLUR_STEMS = [
  "maricon",
  "marica",
  "trava",
  "travesti",
  "travelo",
  "trolo",
  "joto",
  "jota",
  "afeminado",
];

const HARD_SLUR = new RegExp(
  `\\b(?:${HARD_SLUR_STEMS.map((stem) => `${stem}(?:es|s)?`).join("|")})\\b`,
);

const TARGET_PATTERN =
  /(?:sos|eres|pareces|seras|que|este|ese|esta|esa|callate|cerrate|basta)\s+(?:un|una|el|la|muy)?\s*(?:gay|gei|gai|ogay|oge|ogei)\b|\b(?:gay|gei|gai|ogay|oge|ogei)\s+(?:de|del)\s+(?:mierda|basura|porqueria)\b/;

const recentlyPunished = new Map<string, number>();

const stripVariation = (value: string): string => value.replace(/️/g, "");

const normalizeText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/[4@]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t")
    .replace(/(.)\1+/g, "$1");

const isOffensive = (reaction: MessageReaction | PartialMessageReaction): boolean => {
  const { id, name } = reaction.emoji;
  if (!name) return false;
  if (id) return OFFENSIVE_CUSTOM_NAME.test(name);
  return OFFENSIVE_EMOJIS.has(stripVariation(name));
};

export const isProtectedUser = (
  userId: string,
  guild: Guild | null,
  client: Client,
): boolean => {
  if (isOwnerUser(userId)) return true;
  if (client.user?.id === userId) return true;
  if (guild?.ownerId === userId) return true;
  return config.protectedUserIds.includes(userId);
};

const protectedLabel = (authorId: string, guild: Guild, client: Client): string => {
  if (client.user?.id === authorId) return "Central";
  if (isOwnerUser(authorId) || guild.ownerId === authorId) return "el dueno";
  return "un usuario protegido";
};

const punish = async (
  client: Client,
  forcedMuteService: ForcedMuteService,
  guild: Guild,
  userId: string,
  reason: string,
): Promise<boolean> => {
  const key = `${guild.id}:${userId}`;
  const last = recentlyPunished.get(key);
  if (last && Date.now() - last < REPEAT_WINDOW_MS) return false;
  recentlyPunished.set(key, Date.now());
  if (recentlyPunished.size > 1024) {
    const cutoff = Date.now() - REPEAT_WINDOW_MS;
    for (const [id, at] of recentlyPunished) {
      if (at < cutoff) recentlyPunished.delete(id);
    }
  }
  const result = await forcedMuteService.force(
    guild,
    client.user?.id ?? guild.ownerId,
    userId,
    MUTE_MINUTES,
    reason,
  );
  return result.ok;
};

export async function handleOwnerReaction(
  client: Client,
  forcedMuteService: ForcedMuteService,
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): Promise<void> {
  if (user.bot || !config.offenseGuardEnabled) return;
  if (!isOffensive(reaction)) return;
  const message = reaction.message.partial
    ? await reaction.message.fetch().catch(() => null)
    : reaction.message;
  if (!message?.guild || !message.author) return;
  if (isProtectedUser(user.id, message.guild, client)) return;
  if (!isProtectedUser(message.author.id, message.guild, client)) return;

  const ok = await punish(
    client,
    forcedMuteService,
    message.guild,
    user.id,
    "Reaccion ofensiva a un mensaje protegido",
  );
  logger.info(
    { userId: user.id, authorId: message.author.id, ok },
    "Reaccion ofensiva a un mensaje protegido",
  );
  if (!ok) return;

  await reaction.users.remove(user.id).catch(() => undefined);
  const channel = message.channel;
  if (!channel.isTextBased() || !("send" in channel)) return;
  await channel
    .send({
      content: `<@${user.id}> ${reaction.emoji.toString()} muteado ${MUTE_MINUTES} minutos por reaccionar asi al mensaje de ${protectedLabel(message.author.id, message.guild, client)}.`,
      allowedMentions: { users: [user.id] },
    })
    .catch(() => undefined);
}

export const detectOffensiveText = (
  content: string,
): { term: string; strong: boolean; direct: boolean } | null => {
  const normalized = normalizeText(content);
  const compact = normalized.replace(/[^a-z]+/g, "");
  const hardStem = HARD_SLUR_STEMS.find((stem) => compact.includes(stem));
  if (hardStem) return { term: hardStem, strong: true, direct: true };
  const hard = normalized.match(HARD_SLUR);
  if (hard) return { term: hard[0], strong: true, direct: true };
  if (SOFT_TERMS.has(compact)) {
    return { term: compact, strong: false, direct: true };
  }
  const soft = normalized.match(/\b(?:gay|gei|gai|ogay|oge|ogei)\b/);
  if (!soft) return null;
  return {
    term: soft[0],
    strong: false,
    direct: TARGET_PATTERN.test(normalized),
  };
};

export async function handleProtectedMessage(
  client: Client,
  forcedMuteService: ForcedMuteService,
  message: Message,
): Promise<boolean> {
  if (!config.offenseGuardEnabled) return false;
  if (!message.inGuild() || !message.guild) return false;
  if (message.author.bot || message.webhookId) return false;
  if (isProtectedUser(message.author.id, message.guild, client)) return false;
  const verdict = detectOffensiveText(message.content ?? "");
  if (!verdict) return false;

  let confirmed = verdict.strong || verdict.direct;
  if (!confirmed) {
    const mentionsProtected = message.mentions.users.some((user) =>
      isProtectedUser(user.id, message.guild!, client),
    );
    const mentionsCentral = /\bcentral\b/i.test(message.content ?? "");
    let repliedProtected = false;
    if (!mentionsProtected && !mentionsCentral && message.reference?.messageId) {
      const referenced = await message.fetchReference().catch(() => null);
      repliedProtected =
        !!referenced &&
        isProtectedUser(referenced.author.id, message.guild, client);
    }
    confirmed = mentionsProtected || mentionsCentral || repliedProtected;
  }
  if (!confirmed) return false;

  const ok = await punish(
    client,
    forcedMuteService,
    message.guild,
    message.author.id,
    `Lenguaje ofensivo: ${verdict.term}`,
  );
  logger.info(
    { userId: message.author.id, term: verdict.term, ok },
    "Lenguaje ofensivo en mensaje",
  );
  if (!ok) return false;

  await message.delete().catch(() => undefined);
  await message.channel
    .send({
      content: `<@${message.author.id}> ${verdict.strong ? "insulto" : "uso despectivo de"} "${verdict.term}": mensaje eliminado y muteado ${MUTE_MINUTES} minutos.`,
      allowedMentions: { users: [message.author.id] },
    })
    .catch(() => undefined);
  return true;
}
