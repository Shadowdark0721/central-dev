import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  type Guild,
  type GuildChannel,
  type Message,
  type TextChannel,
} from "discord.js";
import {
  EMBED_COLOR,
  SUGGESTIONS_CATEGORY_NAME,
  SUGGESTIONS_PANEL_CHANNEL_NAME,
  SUGGESTIONS_CHANNEL_NAME,
  SUGGESTIONS_REVIEW_CHANNEL_NAME,
} from "@central-dev/shared";
import {
  setChannelOverwrites,
  suggestionChannelOverwrites,
  suggestionReviewOverwrites,
  loadAccessRoleIds,
  filterExistingRoleIds,
} from "../tickets/channelPermissions.js";
import {
  parseChannelStyle,
  snapshotsToOverwrites,
} from "../tickets/channelStyle.js";
import { logger } from "../../logger.js";

export interface SuggestionSetupResult {
  ok: boolean;
  reason?: string;
  categoryId?: string;
  panelChannelId?: string;
  channelId?: string;
  reviewChannelId?: string;
  messageId?: string;
  categoryAction?: "created" | "reused";
  panelAction?: "created" | "moved" | "kept";
  channelAction?: "created" | "moved" | "kept";
  reviewChannelAction?: "created" | "moved" | "kept";
  messageAction?: "created" | "synced";
}

export class SuggestionSetupService {
  async run(guild: Guild): Promise<SuggestionSetupResult> {
    try {
      const guildRow = await prisma.guild.upsert({
        where: { id: guild.id },
        update: {},
        create: { id: guild.id },
      });

      await guild.channels.fetch();

      const style = parseChannelStyle(guildRow.channelStyle);
      const categoryDisplayName =
        style?.suggestionCategoryName ?? SUGGESTIONS_CATEGORY_NAME;
      const panelDisplayName =
        style?.suggestionPanelName ?? SUGGESTIONS_PANEL_CHANNEL_NAME;
      const channelDisplayName =
        style?.suggestionName ?? SUGGESTIONS_CHANNEL_NAME;
      const reviewDisplayName =
        style?.suggestionReviewName ?? SUGGESTIONS_REVIEW_CHANNEL_NAME;

      const categoryName = categoryDisplayName.toLowerCase();
      const existingCategory = guild.channels.cache.find(
        (channel) =>
          channel.type === ChannelType.GuildCategory &&
          channel.name.toLowerCase() === categoryName,
      );
      const category =
        existingCategory ??
        (await guild.channels.create({
          name: categoryDisplayName,
          type: ChannelType.GuildCategory,
        }));
      const categoryAction: "created" | "reused" = existingCategory
        ? "reused"
        : "created";

      const panel = await this.ensureTextChannelInCategory(
        guild,
        panelDisplayName,
        category.id,
      );
      const channel = await this.ensureTextChannelInCategory(
        guild,
        channelDisplayName,
        category.id,
      );
      const review = await this.ensureTextChannelInCategory(
        guild,
        reviewDisplayName,
        category.id,
      );

      await setChannelOverwrites(
        panel.channel,
        style?.suggestionPanelOverwrites?.length
          ? snapshotsToOverwrites(style.suggestionPanelOverwrites)
          : suggestionChannelOverwrites(guild),
      );
      await setChannelOverwrites(
        channel.channel,
        style?.suggestionOverwrites?.length
          ? snapshotsToOverwrites(style.suggestionOverwrites)
          : suggestionChannelOverwrites(guild),
      );
      const reviewRoles = await prisma.suggestionReviewRole.findMany({
        where: { guildId: guild.id },
      });
      const accessRoleIds = filterExistingRoleIds(
        guild,
        reviewRoles.length > 0
          ? reviewRoles.map((role) => role.roleId)
          : await loadAccessRoleIds(guild.id),
      );
      await setChannelOverwrites(
        review.channel,
        style?.suggestionReviewOverwrites?.length
          ? snapshotsToOverwrites(style.suggestionReviewOverwrites)
          : suggestionReviewOverwrites(guild, accessRoleIds),
      );

      if (
        style?.suggestionPanelTopic != null &&
        "setTopic" in panel.channel &&
        typeof panel.channel.setTopic === "function"
      ) {
        await panel.channel.setTopic(style.suggestionPanelTopic).catch(() => undefined);
      }
      if (
        style?.suggestionTopic != null &&
        "setTopic" in channel.channel &&
        typeof channel.channel.setTopic === "function"
      ) {
        await channel.channel.setTopic(style.suggestionTopic).catch(() => undefined);
      }

      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle("Hacer una sugerencia")
        .setDescription(
          "Pulsa el boton para abrir el formulario. Tu idea se publicara en el canal de sugerencias y la comunidad podra votarla.",
        );
      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId("sugerencia-open")
          .setLabel("Hacer una sugerencia")
          .setStyle(ButtonStyle.Primary),
      );

      let message: Message | null = null;
      let messageAction: "created" | "synced" = "created";
      if (
        guildRow.suggestionPanelMessageId &&
        panel.channel.isTextBased()
      ) {
        const existing = await panel.channel.messages
          .fetch(guildRow.suggestionPanelMessageId)
          .catch(() => null);
        if (existing && "edit" in existing) {
          await existing.edit({ embeds: [embed], components: [row] });
          message = existing;
          messageAction = "synced";
        }
      }
      if (!message) {
        message = await (panel.channel as TextChannel).send({
          embeds: [embed],
          components: [row],
        });
      }

      await prisma.guild.update({
        where: { id: guild.id },
        data: {
          suggestionChannelId: channel.channel.id,
          suggestionPanelChannelId: panel.channel.id,
          suggestionPanelMessageId: message.id,
          suggestionReviewChannelId: review.channel.id,
        },
      });

      await prisma.auditLog
        .create({
          data: {
            guildId: guild.id,
            actorId: null,
            action: "SUGGESTIONS_SETUP",
            targetType: "GUILD",
            targetId: guild.id,
            details: {
              categoryAction,
              panelAction: panel.action,
              channelAction: channel.action,
              reviewChannelAction: review.action,
              messageAction,
            },
          },
        })
        .catch(() => undefined);

      logger.info(
        { guildId: guild.id, panelChannelId: panel.channel.id, channelId: channel.channel.id, reviewChannelId: review.channel.id },
        "Setup de sugerencias completado",
      );

      return {
        ok: true,
        categoryId: category.id,
        panelChannelId: panel.channel.id,
        channelId: channel.channel.id,
        reviewChannelId: review.channel.id,
        messageId: message.id,
        categoryAction,
        panelAction: panel.action,
        channelAction: channel.action,
        reviewChannelAction: review.action,
        messageAction,
      };
    } catch (err) {
      logger.error(err, "Fallo el setup de sugerencias");
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Error desconocido",
      };
    }
  }

  private async ensureTextChannelInCategory(
    guild: Guild,
    name: string,
    categoryId: string,
  ): Promise<{
    channel: GuildChannel;
    action: "created" | "moved" | "kept";
  }> {
    const existing = guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === name.toLowerCase(),
    );

    if (!existing) {
      const created = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: categoryId,
      });
      return { channel: created as GuildChannel, action: "created" };
    }

    if (existing.type !== ChannelType.GuildText) {
      const created = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: categoryId,
      });
      return { channel: created as GuildChannel, action: "created" };
    }

    if (existing.parentId === categoryId) {
      return { channel: existing as GuildChannel, action: "kept" };
    }

    const moved = await existing.setParent(categoryId, {
      lockPermissions: false,
    });
    return { channel: moved as GuildChannel, action: "moved" };
  }
}
