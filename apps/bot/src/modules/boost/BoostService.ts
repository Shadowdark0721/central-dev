import { prisma } from "@central-dev/db";
import { type GuildMember, type Message } from "discord.js";
import { MessageType } from "discord-api-types/v10";
import {
  DEFAULT_BOOST_MESSAGE,
  resolveCardStyle,
  resolveEmbedStyle,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import { messageStyleBuilder, contextFromGuild } from "../welcome/MessageStyleBuilder.js";

const BOOST_MESSAGE_TYPES = new Set<number>([
  MessageType.GuildBoost,
  MessageType.GuildBoostTier1,
  MessageType.GuildBoostTier2,
  MessageType.GuildBoostTier3,
]);

export class BoostService {
  private processedMessageIds = new Set<string>();
  private recentMemberUpdates = new Map<string, number>();

  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  async sendBoostMessage(member: GuildMember): Promise<void> {
    const raw = await this.loadConfig(member.guild.id);
    if (!raw.boostEnabled || !raw.boostChannelId) {
      return;
    }
    if (member.user.bot && raw.boostIgnoreBots) {
      return;
    }
    const style: "TEXT" | "EMBED" | "CARD" =
      raw.boostStyle === "TEXT" || raw.boostStyle === "EMBED" || raw.boostStyle === "CARD"
        ? raw.boostStyle
        : "TEXT";
    const channel = await member.guild.channels
      .fetch(raw.boostChannelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const built = await messageStyleBuilder.build(
      {
        style,
        content: raw.boostMessage ?? DEFAULT_BOOST_MESSAGE,
        embed: resolveEmbedStyle(raw.boostEmbedJson),
        card: resolveCardStyle(raw.boostCardJson),
      },
      {
        user: member.user.username,
        userMention: `<@${member.id}>`,
        username: member.user.username,
        avatarUrl: member.user.displayAvatarURL({ extension: "png", size: 512 }),
        ...contextFromGuild(member.guild, member.guild.memberCount),
      },
    );
    await channel.send(built).catch((err) => {
      logger.error(err, "No se pudo enviar mensaje de boost");
    });
  }

  async onMemberUpdate(oldMember: GuildMember, newMember: GuildMember): Promise<void> {
    const becameBooster = !oldMember.premiumSince && Boolean(newMember.premiumSince);
    if (!becameBooster) {
      return;
    }
    const key = `${newMember.guild.id}:${newMember.id}`;
    const last = this.recentMemberUpdates.get(key);
    if (last && Date.now() - last < 10000) {
      return;
    }
    const now = Date.now();
    this.recentMemberUpdates.set(key, now);
    setTimeout(() => {
      if (this.recentMemberUpdates.get(key) === now) {
        this.recentMemberUpdates.delete(key);
      }
    }, 15000);
    await this.sendBoostMessage(newMember);
  }

  async onMessage(message: Message): Promise<void> {
    if (!message.guild || !BOOST_MESSAGE_TYPES.has(message.type)) {
      return;
    }
    if (this.processedMessageIds.has(message.id)) {
      return;
    }
    this.processedMessageIds.add(message.id);
    setTimeout(() => {
      this.processedMessageIds.delete(message.id);
    }, 60000);
    let member = message.member;
    if (!member && message.author) {
      member = await message.guild.members
        .fetch(message.author.id)
        .catch(() => null);
    }
    if (!member) {
      return;
    }
    const key = `${message.guild.id}:${member.id}`;
    const last = this.recentMemberUpdates.get(key);
    if (last && Date.now() - last < 10000) {
      return;
    }
    const now = Date.now();
    this.recentMemberUpdates.set(key, now);
    setTimeout(() => {
      if (this.recentMemberUpdates.get(key) === now) {
        this.recentMemberUpdates.delete(key);
      }
    }, 15000);
    await this.sendBoostMessage(member);
  }
}