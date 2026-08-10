import { prisma } from "@central-dev/db";
import type { GuildMember } from "discord.js";
import {
  DEFAULT_BOOST_MESSAGE,
  resolveCardStyle,
  resolveEmbedStyle,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import { messageStyleBuilder, contextFromGuild } from "../welcome/MessageStyleBuilder.js";

export class BoostService {
  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  async onMemberUpdate(oldMember: GuildMember, newMember: GuildMember): Promise<void> {
    const becameBooster = !oldMember.premiumSince && Boolean(newMember.premiumSince);
    if (!becameBooster) {
      return;
    }
    const raw = await this.loadConfig(newMember.guild.id);
    if (!raw.boostEnabled || !raw.boostChannelId) {
      return;
    }
    if (newMember.user.bot && raw.boostIgnoreBots) {
      return;
    }
    const style: "TEXT" | "EMBED" | "CARD" =
      raw.boostStyle === "TEXT" || raw.boostStyle === "EMBED" || raw.boostStyle === "CARD"
        ? raw.boostStyle
        : "TEXT";
    const channel = await newMember.guild.channels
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
        ...contextFromGuild(newMember.guild, newMember.guild.memberCount),
        user: newMember.displayName,
        userMention: `<@${newMember.id}>`,
        username: newMember.user.username,
        avatarUrl: newMember.user.displayAvatarURL({ size: 256 }),
      },
    );
    await channel
      .send({ content: built.content, embeds: built.embeds, files: built.files })
      .catch((err) => logger.error(err, "No se pudo enviar el mensaje de boost"));
  }
}