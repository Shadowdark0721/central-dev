import { prisma } from "@central-dev/db";
import type { GuildMember } from "discord.js";
import {
  DEFAULT_GOODBYE_MESSAGE,
  DEFAULT_WELCOME_SERVER_MESSAGE,
  resolveCardStyle,
  resolveEmbedStyle,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import {
  messageStyleBuilder,
  contextFromGuild,
  type EventMessageConfig,
} from "./MessageStyleBuilder.js";

interface EventPiece {
  enabled: boolean;
  channelId: string | null;
  ignoreBots: boolean;
  style: "TEXT" | "EMBED" | "CARD";
  content: string;
  embed: ReturnType<typeof resolveEmbedStyle>;
  card: ReturnType<typeof resolveCardStyle>;
}

function buildConfig(from: {
  enabled: boolean;
  channelId: string | null;
  ignoreBots: boolean;
  style: string | null;
  content: string | null;
  defaultContent: string;
  embedJson: unknown;
  cardJson: unknown;
}): EventPiece {
  return {
    enabled: from.enabled,
    channelId: from.channelId,
    ignoreBots: from.ignoreBots,
    style: from.style === "TEXT" || from.style === "EMBED" || from.style === "CARD"
      ? from.style
      : "TEXT",
    content: from.content?.trim() || from.defaultContent,
    embed: resolveEmbedStyle(from.embedJson),
    card: resolveCardStyle(from.cardJson),
  };
}

export class WelcomeService {
  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  private async send(
    channelId: string,
    member: GuildMember,
    config: EventMessageConfig,
  ): Promise<void> {
    const channel = await member.guild.channels
      .fetch(channelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const built = await messageStyleBuilder.build(config, {
      ...contextFromGuild(member.guild, member.guild.memberCount),
      user: member.displayName,
      userMention: `<@${member.id}>`,
      username: member.user.username,
      avatarUrl: member.user.displayAvatarURL({ size: 256 }),
    });
    await channel
      .send({ content: built.content, embeds: built.embeds, files: built.files })
      .catch((err) => logger.error(err, "No se pudo enviar el mensaje de entrada/salida"));
  }

  async onMemberAdd(member: GuildMember): Promise<void> {
    const raw = await this.loadConfig(member.guild.id);
    const welcome = buildConfig({
      enabled: raw.welcomeEnabled,
      channelId: raw.welcomeChannelId,
      ignoreBots: raw.welcomeIgnoreBots,
      style: raw.welcomeStyle,
      content: raw.welcomeServerMessage,
      defaultContent: DEFAULT_WELCOME_SERVER_MESSAGE,
      embedJson: raw.welcomeEmbedJson,
      cardJson: raw.welcomeCardJson,
    });
    if (!welcome.enabled || !welcome.channelId) {
      return;
    }
    if (member.user.bot && welcome.ignoreBots) {
      return;
    }
    await this.send(welcome.channelId, member, {
      content: welcome.content,
      style: welcome.style,
      embed: welcome.embed,
      card: welcome.card,
    });
  }

  async onMemberRemove(member: GuildMember): Promise<void> {
    const raw = await this.loadConfig(member.guild.id);
    const goodbye = buildConfig({
      enabled: raw.goodbyeEnabled,
      channelId: raw.goodbyeChannelId,
      ignoreBots: raw.goodbyeIgnoreBots,
      style: raw.goodbyeStyle,
      content: raw.goodbyeMessage,
      defaultContent: DEFAULT_GOODBYE_MESSAGE,
      embedJson: raw.goodbyeEmbedJson,
      cardJson: raw.goodbyeCardJson,
    });
    if (!goodbye.enabled || !goodbye.channelId) {
      return;
    }
    if (member.user.bot && goodbye.ignoreBots) {
      return;
    }
    await this.send(goodbye.channelId, member, {
      content: goodbye.content,
      style: goodbye.style,
      embed: goodbye.embed,
      card: goodbye.card,
    });
  }
}