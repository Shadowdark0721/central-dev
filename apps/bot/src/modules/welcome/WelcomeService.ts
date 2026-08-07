import { prisma } from "@central-dev/db";
import { EmbedBuilder, type GuildMember } from "discord.js";
import { renderTemplate, EMBED_COLOR } from "@central-dev/shared";
import { logger } from "../../logger.js";

const DEFAULT_WELCOME_MESSAGE =
  "Bienvenido {userMention} a {server}! Ya somos {memberCount} miembros.";
const DEFAULT_GOODBYE_MESSAGE =
  "{user} abandono {server}. Nos quedamos en {memberCount} miembros.";

export class WelcomeService {
  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  async onMemberAdd(member: GuildMember): Promise<void> {
    if (member.user.bot) {
      return;
    }
    const config = await this.loadConfig(member.guild.id);
    if (!config.welcomeEnabled || !config.welcomeChannelId) {
      return;
    }
    const channel = await member.guild.channels
      .fetch(config.welcomeChannelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const template =
      config.welcomeServerMessage || DEFAULT_WELCOME_MESSAGE;
    const content = renderTemplate(template, {
      user: member.displayName,
      userMention: `<@${member.id}>`,
      server: member.guild.name,
      memberCount: member.guild.memberCount,
    });
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setAuthor({
        name: member.displayName,
        iconURL: member.user.displayAvatarURL(),
      })
      .setDescription(content);
    await channel.send({ embeds: [embed] }).catch((err) => {
      logger.error(err, "No se pudo enviar la bienvenida");
    });
  }

  async onMemberRemove(member: GuildMember): Promise<void> {
    if (member.user.bot) {
      return;
    }
    const config = await this.loadConfig(member.guild.id);
    if (!config.goodbyeEnabled || !config.goodbyeChannelId) {
      return;
    }
    const channel = await member.guild.channels
      .fetch(config.goodbyeChannelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const template = config.goodbyeMessage || DEFAULT_GOODBYE_MESSAGE;
    const content = renderTemplate(template, {
      user: member.displayName,
      userMention: `<@${member.id}>`,
      server: member.guild.name,
      memberCount: member.guild.memberCount,
    });
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setAuthor({
        name: member.displayName,
        iconURL: member.user.displayAvatarURL(),
      })
      .setDescription(content);
    await channel.send({ embeds: [embed] }).catch((err) => {
      logger.error(err, "No se pudo enviar la despedida");
    });
  }
}
