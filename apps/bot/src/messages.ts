import { prisma } from "@central-dev/db";
import {
  DEFAULT_BOOST_MESSAGE,
  DEFAULT_GOODBYE_MESSAGE,
  DEFAULT_WELCOME_SERVER_MESSAGE,
  renderTemplate,
  resolveCardStyle,
  resolveEmbedStyle,
  type CardStyleDTO,
} from "@central-dev/shared";
import { getClient } from "./clientStore.js";
import { CardRenderer } from "./modules/welcome/CardRenderer.js";
import {
  messageStyleBuilder,
  contextFromGuild,
  type EventMessageConfig,
} from "./modules/welcome/MessageStyleBuilder.js";

export type PreviewKind = "welcome" | "goodbye" | "boost";

interface PreviewResult {
  ok: boolean;
  error?: string;
}

const cardRenderer = new CardRenderer();

export async function renderCardPreview(input: {
  card: unknown;
  username?: string;
  server?: string;
  memberCount?: number;
  boost?: number;
  avatarUrl?: string | null;
}): Promise<{ ok: true; png: Buffer } | { ok: false; error: string }> {
  const style: CardStyleDTO = resolveCardStyle(input.card);
  const username = input.username?.trim() || "tu-usuario";
  const server = input.server?.trim() || "Servidor";
  const memberCount = input.memberCount ?? 100;
  const boost = input.boost ?? 0;
  const vars = {
    user: username,
    userMention: `@${username}`,
    username,
    server,
    memberCount,
    boost,
  };
  const png = await cardRenderer.renderWithFallback(style, {
    avatarUrl: input.avatarUrl ?? null,
    username,
    title: renderTemplate(style.title || "WELCOME", vars),
    subtitle: renderTemplate(style.subtitle || "", vars),
  });
  if (!png) {
    return { ok: false, error: "No se pudo renderizar la tarjeta" };
  }
  return { ok: true, png };
}

function pickConfig(
  raw: NonNullable<unknown> & {
    welcomeEnabled: boolean;
    welcomeChannelId: string | null;
    welcomeStyle: string | null;
    welcomeServerMessage: string | null;
    welcomeEmbedJson: unknown;
    welcomeCardJson: unknown;
    goodbyeEnabled: boolean;
    goodbyeChannelId: string | null;
    goodbyeStyle: string | null;
    goodbyeMessage: string | null;
    goodbyeEmbedJson: unknown;
    goodbyeCardJson: unknown;
    boostEnabled: boolean;
    boostChannelId: string | null;
    boostStyle: string | null;
    boostMessage: string | null;
    boostEmbedJson: unknown;
    boostCardJson: unknown;
  },
  kind: PreviewKind,
): EventMessageConfig | null {
  const normalize = (
    style: string | null,
  ): "TEXT" | "EMBED" | "CARD" =>
    style === "TEXT" || style === "EMBED" || style === "CARD" ? style : "TEXT";

  if (kind === "welcome") {
    if (!raw.welcomeEnabled) {
      return null;
    }
    return {
      content: raw.welcomeServerMessage?.trim() || DEFAULT_WELCOME_SERVER_MESSAGE,
      style: normalize(raw.welcomeStyle),
      embed: resolveEmbedStyle(raw.welcomeEmbedJson),
      card: resolveCardStyle(raw.welcomeCardJson),
    };
  }
  if (kind === "goodbye") {
    if (!raw.goodbyeEnabled) {
      return null;
    }
    return {
      content: raw.goodbyeMessage?.trim() || DEFAULT_GOODBYE_MESSAGE,
      style: normalize(raw.goodbyeStyle),
      embed: resolveEmbedStyle(raw.goodbyeEmbedJson),
      card: resolveCardStyle(raw.goodbyeCardJson),
    };
  }
  if (!raw.boostEnabled) {
    return null;
  }
  return {
    content: raw.boostMessage?.trim() || DEFAULT_BOOST_MESSAGE,
    style: normalize(raw.boostStyle),
    embed: resolveEmbedStyle(raw.boostEmbedJson),
    card: resolveCardStyle(raw.boostCardJson),
  };
}

export async function sendPreview(
  guildId: string,
  kind: PreviewKind,
  channelId: string,
  userId?: string,
): Promise<PreviewResult> {
  let client;
  try {
    client = getClient();
  } catch {
    return { ok: false, error: "El bot esta offline" };
  }

  const [guild, raw] = await Promise.all([
    client.guilds.fetch(guildId).catch(() => null),
    prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    }),
  ]);
  if (!guild) {
    return { ok: false, error: "El bot no conoce ese servidor" };
  }

  const config = pickConfig(raw, kind);
  if (!config) {
    return {
      ok: false,
      error:
        "Ese mensaje esta desactivado. Activalo, Guarda, y vuelve a probar.",
    };
  }

  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    return { ok: false, error: "Canal invalido o sin permisos para enviar ahi" };
  }

  let member = null;
  if (userId) {
    member = await guild.members.fetch(userId).catch(() => null);
  }
  const user = member?.user ?? (userId ? await client.users.fetch(userId).catch(() => null) : null);

  const displayName = member?.displayName ?? user?.displayName ?? user?.username ?? "Prueba";
  const username = user?.username ?? "usuario";
  const avatarUrl = user?.displayAvatarURL({ size: 256 }) ?? null;

  const built = await messageStyleBuilder.build(config, {
    ...contextFromGuild(guild, guild.memberCount),
    user: displayName,
    userMention: user ? `<@${user.id}>` : "@usuario",
    username,
    avatarUrl,
  });

  const prefix = "[PRUEBA]";
  const content = built.content
    ? `${prefix} ${built.content}`
    : built.files.length > 0 || built.embeds.length > 0
      ? prefix
      : `${prefix} Ver este mensaje en el canal configurado`;
  await channel.send({
    content,
    embeds: built.embeds,
    files: built.files,
  });

  return { ok: true };
}