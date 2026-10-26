import { prisma } from "@central-dev/db";
import type { GuildMember, Message, TextBasedChannel } from "discord.js";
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
    const content = built.content ?? "";
    if (await this.alreadySent(channel as unknown as TextBasedChannel, content, member.id)) {
      return;
    }
    await channel
      .send({ content: built.content, embeds: built.embeds, files: built.files })
      .catch((err) => logger.error(err, "No se pudo enviar el mensaje de entrada/salida"));
  }

  private async alreadySent(
    channel: TextBasedChannel,
    content: string,
    memberId: string,
  ): Promise<boolean> {
    const text = content.trim();
    if (!text) return false;
    if (!text.includes(`<@${memberId}>`) && !text.includes(`<@!${memberId}>`)) return false;
    if (!("messages" in channel)) return false;
    const recent = await channel.messages.fetch({ limit: 10 }).catch(() => null);
    if (!recent) return false;
    const cutoff = Date.now() - 600_000;
    return recent.some(
      (message: Message) =>
        message.author?.bot === true &&
        message.createdTimestamp >= cutoff &&
        message.content.trim() === text,
    );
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