import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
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
  resolveApplicationImageUrls,
  ticketChannelName,
} from "@central-dev/shared";
import type { TranscriptService } from "./TranscriptService.js";
import type { ApplicationService } from "../applications/ApplicationService.js";
import type { ReviewService } from "../reviews/ReviewService.js";
import type { ReputationService } from "../reputation/ReputationService.js";
import {
  ensureAccessRoleOverwrites,
  ensureTicketRoleOverwrite,
  filterExistingRoleIds,
  loadAccessRoleIds,
  resolveTicketCategoryId,
  setChannelOverwrites,
  ticketMemberAllow,
  ticketMemberDeny,
  ticketOverwrites,
} from "./channelPermissions.js";
import { isGuildAdmin } from "../../util/admin.js";
import {
  materializeTicketOverwrites,
  parseChannelStyle,
} from "./channelStyle.js";
import { logger } from "../../logger.js";

export interface ReplyPayload {
  content?: string;
  embeds?: EmbedBuilder[];
}

export type ReplyFn = (
  payload: string | ReplyPayload,
) => Promise<unknown>;

export class TicketService {
  constructor(
    private transcriptService?: TranscriptService,
    private applicationService?: ApplicationService,
    private reviewService?: ReviewService,
    private reputationService?: ReputationService,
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

    const isAppReason = reason.isApplication || /postulaci/i.test(reason.label);
    const isMiddlemanApp = /middleman/i.test(reason.label);
    const guildRow = await this.ensureGuild(guild.id);
    if (
      isAppReason &&
      !(isMiddlemanApp ? guildRow.middlemanApplicationsOpen : guildRow.applicationsOpen)
    ) {
      await this.replyApplicationsClosed(reply, guildRow.applicationReceivedImageUrl);
      return;
    }

    const blacklisted = await prisma.ticketBlacklist.findUnique({
      where: {
        guildId_userId: { guildId: guild.id, userId: opener.id },
      },
    });
    if (blacklisted) {
      await reply(
        "No puedes crear tickets. Estas en la blacklist de este servidor.",
      );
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
        `Ya tienes ${openCount} ticket${openCount === 1 ? "" : "s"} abierto${openCount === 1 ? "" : "s"}. Cierra uno antes de abrir otro.`,
      );
      return;
    }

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

    const staffRoles = await prisma.staffRole.findMany({
      where: { guildId: guild.id },
    });
    await guild.roles.fetch().catch(() => undefined);
    const accessRoleIds = filterExistingRoleIds(
      guild,
      await loadAccessRoleIds(guild.id),
    );
    const style = parseChannelStyle(guildRow.channelStyle);
    const overwrites =
      style?.ticketOverwrites && style.ticketOverwrites.length > 0
        ? materializeTicketOverwrites(style.ticketOverwrites, guild, opener.id)
        : ticketOverwrites(guild, opener.id, accessRoleIds);
    ensureAccessRoleOverwrites(overwrites, guild, accessRoleIds);
    ensureTicketRoleOverwrite(overwrites, guild, reason.roleId);

    const resolved = await resolveTicketCategoryId(
      guild,
      reason.categoryId,
      guildRow.ticketCategoryId,
    );
    if (resolved.staleReason || reason.categoryId !== resolved.parentId) {
      await prisma.ticketReason
        .update({
          where: { id: reason.id },
          data: { categoryId: resolved.parentId },
        })
        .catch(() => undefined);
    }
    if (resolved.staleGuild || guildRow.ticketCategoryId !== resolved.parentId) {
      if (resolved.parentId || guildRow.ticketCategoryId) {
        await prisma.guild
          .update({
            where: { id: guild.id },
            data: { ticketCategoryId: resolved.parentId },
          })
          .catch(() => undefined);
      }
    }

    const channel = await guild.channels.create({
      name: ticketChannelName({
        label: reason.label,
        number,
        emoji: reason.emoji,
        template: style?.ticketNameTemplate,
      }),
      type: ChannelType.GuildText,
      parent: resolved.parentId ?? undefined,
      topic: `${reason.label} #${number} · ${opener.displayName}`,
      permissionOverwrites: overwrites,
    });
    await setChannelOverwrites(channel, overwrites);

    const pingRoleIds = filterExistingRoleIds(guild, [
      ...new Set([
        ...(reason.roleId ? [reason.roleId] : []),
        ...staffRoles.map((staffRole) => staffRole.roleId),
      ]),
    ]);

    await channel.send({
      content: [
        `<@${opener.id}>`,
        ...pingRoleIds.map((roleId) => `<@&${roleId}>`),
      ].join(" "),
      allowedMentions: {
        parse: ["users", "roles"],
      },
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

    await channel.send({
      embeds: [embed],
      allowedMentions: { parse: [] },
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

    if (isAppReason && this.applicationService) {
      try {
        await prisma.application.upsert({
          where: { ticketId: ticket.id },
          update: {},
          create: {
            guildId: guild.id,
            ticketId: ticket.id,
            userId: opener.id,
            reasonId: reason.id,
            reasonLabel: reason.label,
            answers: [] as never,
            status: "PENDING",
          },
        });
        await this.applicationService.start(
          guild,
          channel,
          {
            id: ticket.id,
            number,
            label: reason.label,
          },
          opener.id,
        );
      } catch (err) {
        logger.error(
          { err, ticketId: ticket.id, channelId: channel.id },
          "Fallo al preparar la postulacion; el ticket abre sin formulario",
        );
      }
    }
    await channel.send({ components: [this.buildControls("OPEN")] });

    if (this.reputationService) {
      try {
        await this.reputationService.alertOnTicketOpen(guild, channel, opener.id);
      } catch (err) {
        logger.error(
          { err, guildId: guild.id, openerId: opener.id },
          "Fallo el aviso de reputacion al abrir el ticket",
        );
      }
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

    await reply(
      `Tu ticket se abrio en <#${channel.id}> (${reason.label} #${number}).`,
    );
  }

  private async replyApplicationsClosed(
    reply: ReplyFn,
    receivedImageUrl: string | null,
  ): Promise<void> {
    const images = resolveApplicationImageUrls({
      applicationReceivedImageUrl: receivedImageUrl,
    });
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Postulaciones cerradas")
      .setDescription(
        "En este momento las postulaciones a staff no estan abiertas. Quedan pendientes hasta que se anuncien; cuando pase, volve a intentarlo desde el panel.",
      )
      .setImage(images.received);
    await reply({
      content:
        "En este momento no hay postulaciones activas. Queda pendiente hasta que se anuncien.",
      embeds: [embed],
    });
  }

  async addParticipant(
    channel: TextChannel,
    actor: GuildMember,
    targetId: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (!("permissionOverwrites" in channel)) {
      return { ok: false, message: "Este canal no soporta permisos." };
    }

    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status === "CLOSED") {
      return { ok: false, message: "El ticket esta cerrado." };
    }

    const meId = channel.guild.members.me?.id;
    if (targetId === meId) {
      return { ok: false, message: "No puedes gestionar al bot." };
    }

    const target = await channel.guild.members
      .fetch(targetId)
      .catch(() => null);
    if (!target) {
      return {
        ok: false,
        message: "No encontre a ese miembro en el servidor.",
      };
    }
    if (target.user.bot) {
      return { ok: false, message: "No puedes añadir bots al ticket." };
    }

    await channel.permissionOverwrites.edit(target.id, ticketMemberAllow());

    await prisma.auditLog
      .create({
        data: {
          guildId: channel.guild.id,
          actorId: actor.id,
          action: "TICKET_MEMBER_ADDED",
          targetType: "USER",
          targetId: target.id,
        },
      })
      .catch(() => undefined);

    await channel
      .send({
        content: `<@${target.id}> fue añadido al ticket por <@${actor.id}>.`,
      })
      .catch(() => undefined);

    return { ok: true, message: `Añadido <@${target.id}> al ticket.` };
  }

  async removeParticipant(
    channel: TextChannel,
    actor: GuildMember,
    targetId: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (!("permissionOverwrites" in channel)) {
      return { ok: false, message: "Este canal no soporta permisos." };
    }

    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status === "CLOSED") {
      return { ok: false, message: "El ticket esta cerrado." };
    }

    const meId = channel.guild.members.me?.id;
    if (targetId === meId) {
      return { ok: false, message: "No puedes quitar al bot." };
    }
    if (targetId === ticket.openerId) {
      return {
        ok: false,
        message: "No puedes quitar a quien abrio el ticket.",
      };
    }

    await channel.permissionOverwrites.edit(targetId, ticketMemberDeny());

    await prisma.auditLog
      .create({
        data: {
          guildId: channel.guild.id,
          actorId: actor.id,
          action: "TICKET_MEMBER_REMOVED",
          targetType: "USER",
          targetId,
        },
      })
      .catch(() => undefined);

    await channel
      .send({
        content: `<@${targetId}> fue quitado del ticket por <@${actor.id}>.`,
      })
      .catch(() => undefined);

    return { ok: true, message: `Quitado <@${targetId}> del ticket.` };
  }

  private buildControls(status: "OPEN" | "CLAIMED" | "CLOSED") {
    const claimed = status === "CLAIMED";
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket-close")
        .setLabel("Cerrar ticket")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(status === "CLOSED"),
      new ButtonBuilder()
        .setCustomId(claimed ? "ticket-unclaim" : "ticket-claim")
        .setLabel(claimed ? "Liberar ticket" : "Reclamar ticket")
        .setEmoji(claimed ? "↩️" : "🤝")
        .setStyle(claimed ? ButtonStyle.Secondary : ButtonStyle.Success)
        .setDisabled(status === "CLOSED"),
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

    if (ticket.reviewRequestedAt) {
      if (!(await isGuildAdmin(closer))) {
        return {
          ok: false,
          message:
            "Ya enviamos la encuesta de reseña en el canal. Espera la respuesta del usuario, o pedí que un admin fuerce el cierre.",
        };
      }
      return this.finalizeClose(guild, channel, closer, "force");
    }

    if (this.reviewService) {
      const survey = await this.reviewService
        .requestInChannel(guild, channel, ticket, closer)
        .catch((err) => {
          logger.error(err, "Fallo la encuesta de reseña en canal");
          return { ok: false as const };
        });
      if (survey.ok) {
        await prisma.ticket.update({
          where: { id: ticket.id },
          data: {
            reviewRequestedAt: new Date(),
            reviewRequestedBy: closer.id,
          },
        });
        return {
          ok: true,
          message: survey.message ?? "Enviamos la encuesta de reseña.",
        };
      }
    }

    return this.finalizeClose(guild, channel, closer, "immediate");
  }

  async finalizeClose(
    guild: Guild,
    channel: TextChannel,
    closer: GuildMember,
    mode: "immediate" | "force" | "review" = "immediate",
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
        await this.transcriptService.buildAndPublish(guild, channel, ticket, {
          id: closer.id,
          displayName: closer.displayName,
        });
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
          details: { mode },
        },
      })
      .catch(() => undefined);

    const closeEmbed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle(`${ticket.reason ?? "Ticket"} #${ticket.number} cerrado`)
      .setDescription(
        guildRow.closeMessage ??
          "Ticket cerrado. Gracias por tu paciencia.",
      )
      .addFields({
        name: "Cerrado por",
        value: `<@${closer.id}>`,
        inline: true,
      });

    await channel
      .send({
        content: `<@${closer.id}>`,
        embeds: [closeEmbed],
      })
      .catch(() => undefined);

    await channel.delete("Ticket cerrado").catch(() => undefined);

    return {
      ok: true,
      message: `${ticket.reason ?? "Ticket"} #${ticket.number} cerrado por <@${closer.id}>.`,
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

  async unclaim(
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
      return { ok: false, message: "No puedes liberar un ticket cerrado." };
    }
    if (!ticket.claimedById) {
      return { ok: false, message: "Este ticket no está reclamado." };
    }
    if (
      ticket.claimedById !== member.id &&
      !(await isGuildAdmin(member))
    ) {
      return {
        ok: false,
        message: "Solo quien lo reclamó o un admin puede liberarlo.",
      };
    }

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { status: "OPEN", claimedById: null },
    });
    await this.refreshControls(channel, "OPEN");

    await prisma.auditLog
      .create({
        data: {
          guildId: member.guild.id,
          actorId: member.id,
          action: "TICKET_UNCLAIMED",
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
            .setTitle(`${ticket.reason ?? "Ticket"} #${ticket.number} liberado`)
            .setDescription(`Liberado por <@${member.id}>`),
        ],
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `${ticket.reason ?? "Ticket"} #${ticket.number} liberado.`,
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
