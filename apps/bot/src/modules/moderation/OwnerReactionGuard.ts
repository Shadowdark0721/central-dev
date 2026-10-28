import {
  type Client,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from "discord.js";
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

const recentlyPunished = new Map<string, number>();

const stripVariation = (value: string): string => value.replace(/️/g, "");

const isOffensive = (reaction: MessageReaction | PartialMessageReaction): boolean => {
  const { id, name } = reaction.emoji;
  if (!name) return false;
  if (id) return OFFENSIVE_CUSTOM_NAME.test(name);
  return OFFENSIVE_EMOJIS.has(stripVariation(name));
};

export async function handleOwnerReaction(
  client: Client,
  forcedMuteService: ForcedMuteService,
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): Promise<void> {
  if (user.bot || isOwnerUser(user.id)) return;
  if (!isOffensive(reaction)) return;
  const message = reaction.message.partial
    ? await reaction.message.fetch().catch(() => null)
    : reaction.message;
  if (!message?.guild || !message.author) return;
  if (!isOwnerUser(message.author.id)) return;

  const last = recentlyPunished.get(user.id);
  if (last && Date.now() - last < REPEAT_WINDOW_MS) return;
  recentlyPunished.set(user.id, Date.now());

  const result = await forcedMuteService.force(
    message.guild,
    client.user?.id ?? message.author.id,
    user.id,
    MUTE_MINUTES,
    "Reaccion ofensiva a un mensaje del dueno",
  );
  logger.info({ userId: user.id, ok: result.ok }, "Reaccion ofensiva al dueno");
  if (!result.ok) return;

  await reaction.users.remove(user.id).catch(() => undefined);
  const channel = message.channel;
  if (!channel.isTextBased() || !("send" in channel)) return;
  await channel
    .send({
      content: `<@${user.id}> ${reaction.emoji.toString()} muteado ${MUTE_MINUTES} minutos por reaccionar asi al mensaje del dueno.`,
      allowedMentions: { users: [user.id] },
    })
    .catch(() => undefined);
}
