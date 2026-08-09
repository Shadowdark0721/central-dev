import { prisma } from "@central-dev/db";
import {
  ChannelType,
  type Guild,
  type GuildChannel,
} from "discord.js";
import {
  DEFAULT_TICKET_REASONS,
  MODERATION_LOGS_CHANNEL_NAME,
  PANEL_CHANNEL_NAME,
  TICKETS_CATEGORY_NAME,
  TRANSCRIPTS_CHANNEL_NAME,
} from "@central-dev/shared";
import type { PanelService } from "../tickets/PanelService.js";
import {
  ensureTicketRoleOverwrite,
  filterExistingRoleIds,
  loadAccessRoleIds,
  panelOverwrites,
  setChannelOverwrites,
  ticketOverwrites,
  transcriptOverwrites,
} from "../tickets/channelPermissions.js";
import {
  parseChannelStyle,
  snapshotsToOverwrites,
} from "../tickets/channelStyle.js";
import { logger } from "../../logger.js";

export interface SetupResult {
  ok: boolean;
  reason?: string;
  categoryId?: string;
  panelChannelId?: string;
  transcriptChannelId?: string;
  logsChannelId?: string;
  panelMessageId?: string;
  reasonsSeeded: number;
  categoryAction?: "created" | "reused";
  panelAction?: "created" | "moved" | "kept";
  transcriptAction?: "created" | "moved" | "kept";
  logsAction?: "created" | "moved" | "kept";
}

export interface ApplyPermissionsResult {
  ok: boolean;
  reason?: string;
  panelUpdated: boolean;
  transcriptUpdated: boolean;
  logsUpdated: boolean;
  ticketsFixed: number;
}

export class SetupService {
  constructor(private panelService: PanelService) {}

  async run(guild: Guild): Promise<SetupResult> {
    try {
      const guildRow = await prisma.guild.upsert({
        where: { id: guild.id },
        update: {},
        create: { id: guild.id },
      });

      await guild.channels.fetch();
      await guild.roles.fetch().catch(() => undefined);

      const style = parseChannelStyle(guildRow.channelStyle);
      const categoryDisplayName = style?.categoryName ?? TICKETS_CATEGORY_NAME;
      const panelDisplayName = style?.panelName ?? PANEL_CHANNEL_NAME;
      const transcriptDisplayName =
        style?.transcriptName ?? TRANSCRIPTS_CHANNEL_NAME;
      const logsDisplayName = style?.logsName ?? MODERATION_LOGS_CHANNEL_NAME;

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

      const accessRoleIds = filterExistingRoleIds(
        guild,
        await loadAccessRoleIds(guild.id),
      );

      const panel = await this.ensureTextChannelInCategory(
        guild,
        panelDisplayName,
        category.id,
      );
      const transcript = await this.ensureTextChannelInCategory(
        guild,
        transcriptDisplayName,
        category.id,
      );
      const logs = await this.ensureTextChannelInCategory(
        guild,
        logsDisplayName,
        category.id,
      );
      const panelChannel = panel.channel;
      const transcriptChannel = transcript.channel;

      await setChannelOverwrites(
        panelChannel as GuildChannel,
        style?.panelOverwrites?.length
          ? snapshotsToOverwrites(style.panelOverwrites)
          : panelOverwrites(guild),
      );
      await setChannelOverwrites(
        transcriptChannel as GuildChannel,
        style?.transcriptOverwrites?.length
          ? snapshotsToOverwrites(style.transcriptOverwrites)
          : transcriptOverwrites(guild, accessRoleIds),
      );
      await setChannelOverwrites(
        logs.channel,
        style?.logsOverwrites?.length
          ? snapshotsToOverwrites(style.logsOverwrites)
          : transcriptOverwrites(guild, accessRoleIds),
      );

      if (
        style?.panelTopic != null &&
        "setTopic" in panelChannel &&
        typeof panelChannel.setTopic === "function"
      ) {
        await panelChannel.setTopic(style.panelTopic).catch(() => undefined);
      }
      if (
        style?.transcriptTopic != null &&
        "setTopic" in transcriptChannel &&
        typeof transcriptChannel.setTopic === "function"
      ) {
        await transcriptChannel
          .setTopic(style.transcriptTopic)
          .catch(() => undefined);
      }
      if (
        style?.logsTopic != null &&
        "setTopic" in logs.channel &&
        typeof logs.channel.setTopic === "function"
      ) {
        await logs.channel.setTopic(style.logsTopic).catch(() => undefined);
      }

      await prisma.guild.update({
        where: { id: guild.id },
        data: {
          panelChannelId: panelChannel.id,
          ticketCategoryId: category.id,
          transcriptChannelId: transcriptChannel.id,
          moderationLogChannelId: logs.channel.id,
        },
      });

      await prisma.ticketReason.updateMany({
        where: { guildId: guild.id },
        data: { categoryId: category.id },
      });

      const existingReasons = await prisma.ticketReason.count({
        where: { guildId: guild.id },
      });
      let reasonsSeeded = 0;
      if (existingReasons === 0) {
        const seeded = await prisma.ticketReason.createMany({
          data: DEFAULT_TICKET_REASONS.map((reason, index) => ({
            guildId: guild.id,
            label: reason.label,
            description: reason.description,
            emoji: reason.emoji,
            isApplication:
              reason.isApplication ?? /postulaci/i.test(reason.label),
            categoryId: category.id,
            sortOrder: index,
          })),
        });
        reasonsSeeded = seeded.count;
      }

      let panelMessageId = guildRow.panelMessageId;
      if (panelMessageId) {
        const syncResult = await this.panelService.sync(guild.id);
        if (syncResult.ok) {
          const row = await prisma.guild.findUnique({
            where: { id: guild.id },
          });
          panelMessageId = row?.panelMessageId ?? panelMessageId;
        } else {
          const message = await this.panelService.render(
            guild,
            panelChannel.id,
          );
          panelMessageId = message.id;
        }
      } else {
        const message = await this.panelService.render(guild, panelChannel.id);
        panelMessageId = message.id;
      }

      return {
        ok: true,
        categoryId: category.id,
        panelChannelId: panelChannel.id,
        transcriptChannelId: transcriptChannel.id,
        logsChannelId: logs.channel.id,
        panelMessageId,
        reasonsSeeded,
        categoryAction,
        panelAction: panel.action,
        transcriptAction: transcript.action,
        logsAction: logs.action,
      };
    } catch (err) {
      logger.error(err, "Fallo el auto-setup del servidor");
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Error desconocido",
        reasonsSeeded: 0,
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

  async applyPermissions(guild: Guild): Promise<ApplyPermissionsResult> {
    try {
      await guild.channels.fetch();
      await guild.roles.fetch().catch(() => undefined);

      const guildRow = await prisma.guild.findUnique({
        where: { id: guild.id },
      });
      if (!guildRow) {
        return {
          ok: false,
          reason: "El servidor no esta configurado",
          panelUpdated: false,
          transcriptUpdated: false,
          logsUpdated: false,
          ticketsFixed: 0,
        };
      }

      const style = parseChannelStyle(guildRow.channelStyle);
      const accessRoleIds = filterExistingRoleIds(
        guild,
        await loadAccessRoleIds(guild.id),
      );

      let categoryId = guildRow.ticketCategoryId;
      if (categoryId) {
        const category = await guild.channels
          .fetch(categoryId)
          .catch(() => null);
        if (category?.type !== ChannelType.GuildCategory) {
          const categoryName = (
            style?.categoryName ?? TICKETS_CATEGORY_NAME
          ).toLowerCase();
          const byName = guild.channels.cache.find(
            (channel) =>
              channel.type === ChannelType.GuildCategory &&
              channel.name.toLowerCase() === categoryName,
          );
          categoryId = byName?.id ?? null;
          await prisma.guild.update({
            where: { id: guild.id },
            data: { ticketCategoryId: categoryId },
          });
        }
      }

      if (categoryId) {
        await prisma.ticketReason.updateMany({
          where: { guildId: guild.id },
          data: { categoryId },
        });
      }

      let panelUpdated = false;
      if (guildRow.panelChannelId) {
        let panel = await guild.channels
          .fetch(guildRow.panelChannelId)
          .catch(() => null);
        if (panel && panel.type === ChannelType.GuildText) {
          if (
            categoryId &&
            panel.parentId !== categoryId &&
            "setParent" in panel
          ) {
            panel = await panel.setParent(categoryId, {
              lockPermissions: false,
            });
          }
          await setChannelOverwrites(
            panel as GuildChannel,
            style?.panelOverwrites?.length
              ? snapshotsToOverwrites(style.panelOverwrites)
              : panelOverwrites(guild),
          );
          panelUpdated = true;
        }
      }

      let transcriptUpdated = false;
      let logsUpdated = false;
      if (guildRow.moderationLogChannelId) {
        const logs = await guild.channels
          .fetch(guildRow.moderationLogChannelId)
          .catch(() => null);
        if (logs && logs.type === ChannelType.GuildText) {
          await setChannelOverwrites(
            logs as GuildChannel,
            style?.logsOverwrites?.length
              ? snapshotsToOverwrites(style.logsOverwrites)
              : transcriptOverwrites(guild, accessRoleIds),
          );
          logsUpdated = true;
        }
      }

      if (guildRow.transcriptChannelId) {
        let transcript = await guild.channels
          .fetch(guildRow.transcriptChannelId)
          .catch(() => null);
        if (transcript && transcript.type === ChannelType.GuildText) {
          if (
            categoryId &&
            transcript.parentId !== categoryId &&
            "setParent" in transcript
          ) {
            transcript = await transcript.setParent(categoryId, {
              lockPermissions: false,
            });
          }
          await setChannelOverwrites(
            transcript as GuildChannel,
            style?.transcriptOverwrites?.length
              ? snapshotsToOverwrites(style.transcriptOverwrites)
              : transcriptOverwrites(guild, accessRoleIds),
          );
          transcriptUpdated = true;
        }
      }

      const openTickets = await prisma.ticket.findMany({
        where: {
          guildId: guild.id,
          status: { in: ["OPEN", "CLAIMED"] },
        },
      });
      const openerIds = [
        ...new Set(openTickets.map((ticket) => ticket.openerId)),
      ];
      if (openerIds.length > 0) {
        await guild.members.fetch({ user: openerIds }).catch(() => undefined);
      }
      const reasonIds = openTickets
        .map((ticket) => ticket.reasonId)
        .filter((reasonId): reasonId is string => Boolean(reasonId));
      const reasonRoleByReasonId = new Map<string, string | null>(
        (
          await prisma.ticketReason.findMany({
            where: { guildId: guild.id, id: { in: reasonIds } },
          })
        ).map((reason) => [reason.id, reason.roleId]),
      );
      let ticketsFixed = 0;
      for (const ticket of openTickets) {
        const channel = await guild.channels
          .fetch(ticket.channelId)
          .catch(() => null);
        if (!channel || channel.type !== ChannelType.GuildText) {
          continue;
        }
        const overwrites = ticketOverwrites(
          guild,
          ticket.openerId,
          accessRoleIds,
        );
        ensureTicketRoleOverwrite(
          overwrites,
          guild,
          reasonRoleByReasonId.get(ticket.reasonId ?? ""),
        );
        try {
          await setChannelOverwrites(channel as GuildChannel, overwrites);
          ticketsFixed += 1;
        } catch (err) {
          logger.warn(
            { err, channelId: ticket.channelId },
            "No se pudieron aplicar permisos a un ticket",
          );
        }
      }

      return {
        ok: true,
        panelUpdated,
        transcriptUpdated,
        logsUpdated,
        ticketsFixed,
      };
    } catch (err) {
      logger.error(err, "Fallo al aplicar permisos de canales");
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Error desconocido",
        panelUpdated: false,
        transcriptUpdated: false,
        logsUpdated: false,
        ticketsFixed: 0,
      };
    }
  }
}
