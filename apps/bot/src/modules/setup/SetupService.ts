import { prisma } from "@central-dev/db";
import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
} from "discord.js";
import {
  DEFAULT_TICKET_REASONS,
  PANEL_CHANNEL_NAME,
  TICKETS_CATEGORY_NAME,
  TRANSCRIPTS_CHANNEL_NAME,
} from "@central-dev/shared";
import type { PanelService } from "../tickets/PanelService.js";
import { logger } from "../../logger.js";

export interface SetupResult {
  ok: boolean;
  reason?: string;
  categoryId?: string;
  panelChannelId?: string;
  transcriptChannelId?: string;
  panelMessageId?: string;
  reasonsSeeded: number;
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

      const categoryName = TICKETS_CATEGORY_NAME.toLowerCase();
      const category =
        guild.channels.cache.find(
          (channel) =>
            channel.type === ChannelType.GuildCategory &&
            channel.name.toLowerCase() === categoryName,
        ) ??
        (await guild.channels.create({
          name: TICKETS_CATEGORY_NAME,
          type: ChannelType.GuildCategory,
        }));

      const adminRoles = await prisma.adminRole.findMany({
        where: { guildId: guild.id },
      });
      const staffRoles = await prisma.staffRole.findMany({
        where: { guildId: guild.id },
      });
      const closeRoles = await prisma.closeRole.findMany({
        where: { guildId: guild.id },
      });
      const accessRoleIds = [
        ...new Set([
          ...adminRoles.map((role) => role.roleId),
          ...staffRoles.map((role) => role.roleId),
          ...closeRoles.map((role) => role.roleId),
        ]),
      ];

      const panelChannelName = PANEL_CHANNEL_NAME.toLowerCase();
      const panelChannel =
        guild.channels.cache.find(
          (channel) =>
            channel.type === ChannelType.GuildText &&
            channel.name.toLowerCase() === panelChannelName,
        ) ??
        (await guild.channels.create({
          name: PANEL_CHANNEL_NAME,
          type: ChannelType.GuildText,
          parent: category.id,
        }));

      const transcriptChannelName = TRANSCRIPTS_CHANNEL_NAME.toLowerCase();
      const transcriptChannel =
        guild.channels.cache.find(
          (channel) =>
            channel.type === ChannelType.GuildText &&
            channel.name.toLowerCase() === transcriptChannelName,
        ) ??
        (await guild.channels.create({
          name: TRANSCRIPTS_CHANNEL_NAME,
          type: ChannelType.GuildText,
          parent: category.id,
          permissionOverwrites: [
            {
              id: guild.roles.everyone.id,
              deny: [PermissionFlagsBits.ViewChannel],
            },
            ...accessRoleIds.map((roleId) => ({
              id: roleId,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.ReadMessageHistory,
              ],
            })),
            ...(guild.members.me
              ? [
                  {
                    id: guild.members.me.id,
                    allow: [
                      PermissionFlagsBits.ViewChannel,
                      PermissionFlagsBits.ReadMessageHistory,
                      PermissionFlagsBits.SendMessages,
                      PermissionFlagsBits.AttachFiles,
                    ],
                  },
                ]
              : []),
          ],
        }));

      await prisma.guild.update({
        where: { id: guild.id },
        data: {
          panelChannelId: panelChannel.id,
          ticketCategoryId: category.id,
          transcriptChannelId: transcriptChannel.id,
        },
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
        panelMessageId,
        reasonsSeeded,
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
}
