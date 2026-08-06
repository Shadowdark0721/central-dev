import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
  type Message,
  type TextChannel,
} from "discord.js";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  SUCCESS_COLOR,
  TICKET_OPEN_LIMIT_PER_USER,
  ticketChannelSlug,
} from "@central-dev/shared";
import type { TranscriptService } from "./TranscriptService.js";
import type { ApplicationService } from "../applications/ApplicationService.js";
import { logger } from "../../logger.js";

export type ReplyFn = (content: string) => Promise<unknown>;

export class TicketService {
  constructor(
    private transcriptService?: TranscriptService,
    private applicationService?: ApplicationService,
  ) {}

  async ensureGuild(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  async getByChannel(channelId: string) {
    return prisma.ticket.findUnique({ where: { channelId } });
  }

  async open(
    guild: Guild,
    opener: GuildMember,
    reasonId: string,
    reply: ReplyFn,
  ): Promise<void> {
    const reason = await prisma.ticketReason.findFirst({
      where: { id: reasonId, guildId: guild.id, enabled: true },
    });
    if (!reason) {
      await reply("La razon seleccionada ya no esta disponible.");
      return;
    }

    const openCount = await prisma.ticket.count({
      where: {
        guildId: guild.id,
        openerId: opener.id,
        status: { in: ["OPEN", "CLAIMED"] },
      },
    });
    if (openCount >= TICKET_OPEN_LIMIT_PER_USER) {
      await reply(
        `Ya tienes ${openCount} tickets abiertos. Cierra uno antes de abrir otro.`,
      );
      return;
    }

    const guildRow = await this.ensureGuild(guild.id);
    const activeTickets = await prisma.ticket.count({
      where: {
        guildId: guild.id,
        reasonId: reason.id,
        status: { in: ["OPEN", "CLAIMED"] },
      },
    });
    if (activeTickets === 0) {
      await prisma.ticketReason.update({
        where: { id: reason.id },
        data: { ticketCounter: 0, ticketCycle: { increment: 1 } },
      });
    }
    const updatedReason = await prisma.ticketReason.update({
      where: { id: reason.id },
      data: { ticketCounter: { increment: 1 } },
      select: { ticketCounter: true, ticketCycle: true },
    });
    const number = updatedReason.ticketCounter;
    const cycle = updatedReason.ticketCycle;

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

    const overwrites = [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: opener.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
      ...accessRoleIds.map((roleId) => ({
        id: roleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      })),
    ];

    if (guild.members.me) {
      overwrites.push({
        id: guild.members.me.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ManageMessages,
        ],
      });
    }

    const categoryId = reason.categoryId ?? guildRow.ticketCategoryId;
    const channel = await guild.channels.create({
      name: `${ticketChannelSlug(reason.label)}-${number}`,
      type: ChannelType.GuildText,
      parent: categoryId ?? undefined,
      topic: `${reason.label} #${number} · ${opener.displayName}`,
      permissionOverwrites: overwrites,
    });

    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(`${reason.label} #${number}`)
      .setDescription(
        guildRow.welcomeMessage ??
          "Bienvenido a tu ticket. Describe tu problema y espera al equipo.",
      )
      .addFields(
        { name: "Razon", value: reason.label, inline: true },
        { name: "Abierto por", value: opener.displayName, inline: true },
      );

    const pingRoles = [
      reason.roleId,
      ...staffRoles.map((staffRole) => staffRole.roleId),
    ].filter((roleId): roleId is string => Boolean(roleId));

    const ping = pingRoles.map((roleId) => `<@&${roleId}>`).join(" ");
    await channel.send({
      ...(ping ? { content: ping } : {}),
      embeds: [embed],
    });

    const ticket = await prisma.ticket.create({
      data: {
        number,
        cycle,
        guildId: guild.id,
        channelId: channel.id,
        openerId: opener.id,
        reasonId: reason.id,
        reason: reason.label,
        status: "OPEN",
      },
    });

    if (reason.isApplication && this.applicationService) {
      await this.applicationService.start(guild, channel, {
        id: ticket.id,
        number,
        label: reason.label,
      });
    } else {
      await channel.send({ components: [this.buildControls("OPEN")] });
    }

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: opener.id,
          action: "TICKET_OPENED",
          targetType: "TICKET",
          targetId: channel.id,
        },
      })
      .catch(() => undefined);

    await reply(`Ticket abierto en <#${channel.id}>.`);
  }

  private buildControls(status: "OPEN" | "CLAIMED" | "CLOSED") {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket-close")
        .setLabel("Cerrar ticket")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(status === "CLOSED"),
      new ButtonBuilder()
        .setCustomId("ticket-claim")
        .setLabel(status === "CLAIMED" ? "Reclamado" : "Reclamar ticket")
        .setEmoji(status === "CLAIMED" ? "✅" : "🤝")
        .setStyle(ButtonStyle.Success)
        .setDisabled(status !== "OPEN"),
      new ButtonBuilder()
        .setCustomId("ticket-reopen")
        .setLabel("Reabrir ticket")
        .setEmoji("🔓")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(status !== "CLOSED"),
    );
  }

  private async refreshControls(channel: TextChannel, status: "OPEN" | "CLAIMED" | "CLOSED") {
    try {
      const fetched = await channel.messages.fetch({ limit: 10 });
      for (const message of fetched.values()) {
        if (this.isControlMessage(message)) {
          await message.edit({ components: [this.buildControls(status)] });
          return;
        }
      }
    } catch {
      void 0;
    }
  }

  private isControlMessage(message: Message): boolean {
    const rows = message.components as Array<{
      components?: Array<{ customId?: string }>;
    }>;
    return rows.some(
      (row) =>
        Array.isArray(row.components) &&
        row.components.some(
          (component) => component.customId === "ticket-close",
        ),
    );
  }

  async close(
    guild: Guild,
    channel: TextChannel,
    closer: GuildMember,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status === "CLOSED") {
      return { ok: false, message: "Este ticket ya esta cerrado." };
    }

    if (this.transcriptService) {
      try {
        await this.transcriptService.buildAndPublish(guild, channel, ticket);
      } catch (err) {
        logger.error(err, "No se pudo generar la transcripcion");
      }
    }

    const guildRow = await this.ensureGuild(guild.id);
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: "CLOSED",
        closedById: closer.id,
        closedAt: new Date(),
        transcriptUrl: `/api/guilds/${guild.id}/transcripts/${ticket.id}`,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: closer.id,
          action: "TICKET_CLOSED",
          targetType: "TICKET",
          targetId: ticket.id,
        },
      })
      .catch(() => undefined);

    const closeEmbed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle(`${ticket.reason ?? "Ticket"} #${ticket.number} cerrado`)
      .setDescription(
        guildRow.closeMessage ??
          "Ticket cerrado. Gracias por tu paciencia.",
      );

    await channel
      .send({
        content: `<@${closer.id}>`,
        embeds: [closeEmbed],
      })
      .catch(() => undefined);

    await channel.delete("Ticket cerrado").catch(() => undefined);

    return {
      ok: true,
      message: `${ticket.reason ?? "Ticket"} #${ticket.number} cerrado.`,
    };
  }

  async claim(
    channel: TextChannel,
    member: GuildMember,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status === "CLOSED") {
      return { ok: false, message: "No puedes reclamar un ticket cerrado." };
    }
    if (ticket.claimedById) {
      return {
        ok: false,
        message: `El ticket ya fue reclamado por <@${ticket.claimedById}>.`,
      };
    }

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { status: "CLAIMED", claimedById: member.id },
    });
    await this.refreshControls(channel, "CLAIMED");

    await prisma.auditLog
      .create({
        data: {
          guildId: member.guild.id,
          actorId: member.id,
          action: "TICKET_CLAIMED",
          targetType: "TICKET",
          targetId: ticket.id,
        },
      })
      .catch(() => undefined);

    await channel
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle(`${ticket.reason ?? "Ticket"} #${ticket.number} reclamado`)
            .setDescription(`Reclamado por <@${member.id}>`),
        ],
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `${ticket.reason ?? "Ticket"} #${ticket.number} reclamado.`,
    };
  }

  async reopen(
    channel: TextChannel,
    member: GuildMember,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status !== "CLOSED") {
      return { ok: false, message: "El ticket no esta cerrado." };
    }

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: "OPEN",
        claimedById: null,
        closedById: null,
        closedAt: null,
      },
    });
    await this.refreshControls(channel, "OPEN");

    await prisma.auditLog
      .create({
        data: {
          guildId: member.guild.id,
          actorId: member.id,
          action: "TICKET_REOPENED",
          targetType: "TICKET",
          targetId: ticket.id,
        },
      })
      .catch(() => undefined);

    await channel
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(DANGER_COLOR)
            .setTitle(`${ticket.reason ?? "Ticket"} #${ticket.number} reabierto`),
        ],
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `${ticket.reason ?? "Ticket"} #${ticket.number} reabierto.`,
    };
  }
}
