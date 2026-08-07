import { prisma, Prisma } from "@central-dev/db";
import {
  EmbedBuilder,
  type Message,
  type PartialMessage,
  type ReadonlyCollection,
} from "discord.js";
import { DANGER_COLOR, EMBED_COLOR } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { sweepExpiredNumbers } from "../../util/expiry.js";

function truncate(value: string, max = 1024): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 3)}...`;
}

const CHANNEL_COOLDOWN_MS = 2000;

export class MessageLogService {
  private lastLogAt = new Map<string, number>();

  private throttled(channelId: string): boolean {
    const last = this.lastLogAt.get(channelId) ?? 0;
    if (Date.now() - last < CHANNEL_COOLDOWN_MS) {
      return true;
    }
    this.lastLogAt.set(channelId, Date.now());
    sweepExpiredNumbers(this.lastLogAt, CHANNEL_COOLDOWN_MS);
    return false;
  }

  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  private async shouldLog(
    guildId: string,
    channelId: string,
    authorIsBot: boolean,
  ): Promise<boolean> {
    if (authorIsBot) {
      return false;
    }
    const config = await this.loadConfig(guildId);
    if (!config.messageLogEnabled || !config.messageLogChannelId) {
      return false;
    }
    if (config.messageLogChannelId === channelId) {
      return false;
    }
    const ignored = Array.isArray(config.messageLogIgnoreChannels)
      ? (config.messageLogIgnoreChannels as string[])
      : [];
    if (ignored.includes(channelId)) {
      return false;
    }
    return true;
  }

  private async logEmbed(
    guildId: string,
    channelId: string,
    embed: EmbedBuilder,
    action: string,
    targetId: string,
    details: Record<string, unknown>,
  ): Promise<void> {
    if (this.throttled(channelId)) {
      return;
    }
    const config = await this.loadConfig(guildId);
    if (!config.messageLogChannelId) {
      return;
    }
    await prisma.auditLog
      .create({
        data: {
          guildId,
          action,
          targetType: "MESSAGE",
          targetId,
          details: details as Prisma.InputJsonValue,
        },
      })
      .catch(() => undefined);
    const discordGuild = await getClient()
      .guilds.fetch(guildId)
      .catch(() => null);
    if (!discordGuild) {
      return;
    }
    const channel = await discordGuild.channels
      .fetch(config.messageLogChannelId)
      .catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [embed] }).catch(() => undefined);
    }
  }

  async onMessageUpdate(
    oldMessage: Message | PartialMessage,
    newMessage: Message | PartialMessage,
  ): Promise<void> {
    if (!newMessage.guildId || !newMessage.channelId) {
      return;
    }
    if (oldMessage.content === newMessage.content) {
      return;
    }
    const author = newMessage.author;
    if (!author || author.bot) {
      return;
    }
    const shouldLog = await this.shouldLog(
      newMessage.guildId,
      newMessage.channelId,
      author.bot,
    );
    if (!shouldLog) {
      return;
    }
    const before = truncate(oldMessage.content || "*sin contenido en cache*");
    const after = truncate(newMessage.content || "*mensaje vacio*");
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Mensaje editado")
      .setAuthor({
        name: author.displayName,
        iconURL: author.displayAvatarURL(),
      })
      .addFields(
        { name: "Canal", value: `<#${newMessage.channelId}>`, inline: true },
        { name: "Autor", value: `<@${author.id}>`, inline: true },
        { name: "Antes", value: before },
        { name: "Despues", value: after },
      )
      .setTimestamp(new Date());
    if (newMessage.url) {
      embed.setURL(newMessage.url);
    }
    await this.logEmbed(
      newMessage.guildId,
      newMessage.channelId,
      embed,
      "MESSAGE_EDITED",
      newMessage.id ?? "",
      {
        channelId: newMessage.channelId,
        authorId: author.id,
        before,
        after,
      },
    );
  }

  async onMessageDelete(message: Message | PartialMessage): Promise<void> {
    if (!message.guildId || !message.channelId) {
      return;
    }
    const author = message.author;
    if (!author) {
      return;
    }
    const shouldLog = await this.shouldLog(
      message.guildId,
      message.channelId,
      author.bot,
    );
    if (!shouldLog) {
      return;
    }
    const content = truncate(message.content || "*sin contenido en cache*");
    const attachments =
      message.attachments && message.attachments.size > 0
        ? [...message.attachments.values()]
            .map((attachment) => attachment.url)
            .join("\n")
        : null;
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle("Mensaje borrado")
      .setAuthor({
        name: author.displayName,
        iconURL: author.displayAvatarURL(),
      })
      .addFields(
        { name: "Canal", value: `<#${message.channelId}>`, inline: true },
        { name: "Autor", value: `<@${author.id}>`, inline: true },
        { name: "Contenido", value: content },
      )
      .setTimestamp(new Date());
    if (attachments) {
      embed.addFields({ name: "Adjuntos", value: truncate(attachments) });
    }
    await this.logEmbed(
      message.guildId,
      message.channelId,
      embed,
      "MESSAGE_DELETED",
      message.id ?? "",
      { channelId: message.channelId, authorId: author.id, content },
    );
  }

  async onMessageBulkDelete(
    messages: ReadonlyCollection<string, Message | PartialMessage>,
  ): Promise<void> {
    const first = messages.first();
    if (!first?.guildId || !first.channelId) {
      return;
    }
    const shouldLog = await this.shouldLog(first.guildId, first.channelId, false);
    if (!shouldLog) {
      return;
    }
    const samples = messages
      .first(5)
      .map((message) =>
        truncate(
          message.content ||
            (message.attachments && message.attachments.size > 0
              ? "(adjuntos)"
              : "*sin contenido*"),
          200,
        ),
      )
      .join("\n");
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle(`Borrado masivo: ${messages.size} mensajes`)
      .addFields(
        { name: "Canal", value: `<#${first.channelId}>`, inline: true },
        { name: "Ejemplos", value: samples || "(ninguno)" },
      )
      .setTimestamp(new Date());
    await this.logEmbed(
      first.guildId,
      first.channelId,
      embed,
      "MESSAGE_BULK_DELETED",
      first.channelId,
      { channelId: first.channelId, count: messages.size },
    );
  }
}
