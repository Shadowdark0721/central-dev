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
  MessageType.UserPremiumGuildSubscription,
  MessageType.UserPremiumGuildSubscriptionTier1,
  MessageType.UserPremiumGuildSubscriptionTier2,
  MessageType.UserPremiumGuildSubscriptionTier3,
]);

export class BoostService {
  private recentBoostTimestamps = new Map<string, number>();

  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  private isDuplicate(guildId: string, userId: string): boolean {
    const key = `${guildId}:${userId}`;
    const last = this.recentBoostTimestamps.get(key);
    const now = Date.now();
    if (last && now - last < 2500) {
      return true;
    }
    this.recentBoostTimestamps.set(key, now);
    setTimeout(() => {
      if (this.recentBoostTimestamps.get(key) === now) {
        this.recentBoostTimestamps.delete(key);
      }
    }, 5000);
    return false;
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
        content: raw.boostMessage?.trim() || DEFAULT_BOOST_MESSAGE,
        style,
        embed: resolveEmbedStyle(raw.boostEmbedJson),
        card: resolveCardStyle(raw.boostCardJson),
      },
      {
        ...contextFromGuild(member.guild, member.guild.memberCount),
        user: member.displayName,
        userMention: `<@${member.id}>`,
        username: member.user.username,
        avatarUrl: member.user.displayAvatarURL({ size: 256 }),
      },
    );
    await channel
      .send({ content: built.content, embeds: built.embeds, files: built.files })
      .catch((err) => logger.error(err, "No se pudo enviar el mensaje de boost"));
  }

  async onMemberUpdate(oldMember: GuildMember, newMember: GuildMember): Promise<void> {
    const becameBooster = !oldMember.premiumSince && Boolean(newMember.premiumSince);
    if (!becameBooster) {
      return;
    }
    if (this.isDuplicate(newMember.guild.id, newMember.id)) {
      return;
    }
    await this.sendBoostMessage(newMember);
  }

  async onMessage(message: Message): Promise<void> {
    if (!message.guild || !BOOST_MESSAGE_TYPES.has(message.type)) {
      return;
    }
    const member =
      message.member ??
      (await message.guild.members.fetch(message.author.id).catch(() => null));
    if (!member) {
      return;
    }
    if (this.isDuplicate(message.guild.id, member.id)) {
      return;
    }
    await this.sendBoostMessage(member);
  }
}