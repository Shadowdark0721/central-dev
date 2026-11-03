import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  type ButtonInteraction,
  type Guild,
  type GuildMember,
  type Message,
  type ThreadChannel,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";
import { canModerateForums } from "../../util/admin.js";
import { getClient } from "../../clientStore.js";

const EMBED_COLOR = 0xe67e22;
const EMBED_COLOR_CANCELLED = 0x95a5a6;
const EMBED_COLOR_DELETED = 0xe74c3c;
const EMBED_COLOR_RESPONDED = 0x2ecc71;
const MAX_DURATION_SECONDS = 7 * 24 * 60 * 60;
const MIN_DURATION_SECONDS = 5;
const DELETE_REASON = "Aviso de foro: sin respuesta del dueno";
const BUTTON_PREFIX = "foro-aviso-cancel:";

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

function buildCancelRow(warningId: string) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${BUTTON_PREFIX}${warningId}`)
      .setLabel("Cancelar aviso")
      .setStyle(ButtonStyle.Danger),
  );
}

export class ForumDeleteWarningService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private sweeping = false;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de avisos de eliminacion de foro"),
      );
    }, 15_000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  isCancelButton(customId: string): boolean {
    return customId.startsWith(BUTTON_PREFIX);
  }

  buildActiveEmbed(input: {
    ownerId: string;
    actorId: string;
    reason: string | null;
    durationSeconds: number;
    expiresAt: Date;
    threadName: string;
    kind?: string;
  }) {
    const unix = Math.floor(input.expiresAt.getTime() / 1000);
    const reasonText = input.reason?.trim() || "Incumplimiento de las reglas del foro";
    const kind = input.kind ?? "FORUM";
    const title =
      kind === "PAYMENT"
        ? "Falta aclarar el pago"
        : kind === "DODGE"
          ? "Post fuera de comisiones"
          : "Aviso de eliminacion de foro";
    const description =
      kind === "PAYMENT"
        ? `<@${input.ownerId}>, este post de comisiones no dice cuanto pagas.\n` +
          "Responde aca con el monto y la moneda (Robux, USD o porcentaje). " +
          `Si el precio es razonable, el aviso se cancela solo. Se elimina <t:${unix}:R>.\n` +
          "Si es gratis, va en el canal de ayuda, no en comisiones."
        : kind === "DODGE"
          ? `<@${input.ownerId}>, esto no es una comision real: el pago no cubre el trabajo pedido.\n` +
            "Va en el canal de ayuda, con pago opcional, no en comisiones. " +
            `Se elimina <t:${unix}:R>.`
          : `<@${input.ownerId}>, este post no corresponde a este foro.\n` +
            `Se elimina <t:${unix}:R>. Responder aqui no cancela el aviso: ` +
            "si quieres conservar el contenido, publicalo en el foro correcto.";
    const cancelHint =
      kind === "PAYMENT"
        ? "Responde con el monto y la moneda. Si el precio es razonable, el aviso se cancela solo. El staff tambien puede cancelarlo."
        : "Solo el staff con acceso al dashboard puede cancelar este aviso.";
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(title)
      .setDescription(description)
      .addFields(
        { name: "Foro", value: input.threadName.slice(0, 100) || "Sin nombre", inline: true },
        { name: "Plazo", value: formatDuration(input.durationSeconds), inline: true },
        { name: "Eliminacion", value: `<t:${unix}:F>\n<t:${unix}:R>`, inline: true },
        { name: "Motivo", value: reasonText.slice(0, 1000) },
        { name: "Iniciado por", value: `<@${input.actorId}>`, inline: true },
        { name: "Como cancelar", value: cancelHint },
      )
      .setTimestamp(input.expiresAt);
  }

  private buildClosedEmbed(input: {
    title: string;
    description: string;
    color: number;
    actorLabel: string;
  }) {
    return new EmbedBuilder()
      .setColor(input.color)
      .setTitle(input.title)
      .setDescription(input.description)
      .addFields({ name: "Cerrado por", value: input.actorLabel })
      .setTimestamp(new Date());
  }

  async startWarning(
    guild: Guild,
    actor: GuildMember,
    thread: ThreadChannel,
    durationSeconds: number,
    reason?: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    if (!(await canModerateForums(actor))) {
      return {
        ok: false,
        message: "Solo el staff del servidor o alguien con acceso de edicion al dashboard puede iniciar este aviso.",
      };
    }

    if (
      thread.type !== ChannelType.PublicThread &&
      thread.type !== ChannelType.PrivateThread &&
      thread.type !== ChannelType.AnnouncementThread
    ) {
      return { ok: false, message: "El objetivo debe ser un post de foro o hilo." };
    }

    const clamped = Math.max(
      MIN_DURATION_SECONDS,
      Math.min(durationSeconds, MAX_DURATION_SECONDS),
    );
    if (durationSeconds < MIN_DURATION_SECONDS) {
      return {
        ok: false,
        message: `El plazo minimo es ${MIN_DURATION_SECONDS} segundos.`,
      };
    }

    let ownerId = thread.ownerId;
    if (!ownerId) {
      try {
        const fetched = await thread.fetch();
        ownerId = fetched.ownerId;
      } catch {
      }
    }
    if (!ownerId) {
      return { ok: false, message: "No pude resolver al dueno de este foro." };
    }

    const existing = await prisma.forumDeleteWarning.findUnique({
      where: { guildId_threadId: { guildId: guild.id, threadId: thread.id } },
    });
    if (existing?.status === "ACTIVE") {
      return {
        ok: false,
        message: "Ya hay un aviso activo en este foro. Cancelalo antes de iniciar otro.",
      };
    }

    const expiresAt = new Date(Date.now() + clamped * 1000);
    const cleanReason = reason?.trim() || null;
    const embed = this.buildActiveEmbed({
      ownerId,
      actorId: actor.id,
      reason: cleanReason,
      durationSeconds: clamped,
      expiresAt,
      threadName: thread.name,
    });

    const warningMessage = await thread.send({
      content: `<@${ownerId}>`,
      embeds: [embed],
      components: [],
      allowedMentions: { users: [ownerId] },
    });

    const warning = existing
      ? await prisma.forumDeleteWarning.update({
          where: { id: existing.id },
          data: {
            ownerId,
            actorId: actor.id,
            reason: cleanReason,
            parentChannelId: thread.parentId,
            warningMessageId: warningMessage.id,
            durationSeconds: clamped,
            expiresAt,
            status: "ACTIVE",
            cancelledById: null,
          },
        })
      : await prisma.forumDeleteWarning.create({
          data: {
            guildId: guild.id,
            threadId: thread.id,
            parentChannelId: thread.parentId,
            ownerId,
            actorId: actor.id,
            reason: cleanReason,
            warningMessageId: warningMessage.id,
            durationSeconds: clamped,
            expiresAt,
            status: "ACTIVE",
          },
        });

    await warningMessage
      .edit({ components: [buildCancelRow(warning.id)] })
      .catch(() => undefined);

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: actor.id,
          action: "FORUM_DELETE_WARNING_STARTED",
          targetType: "CHANNEL",
          targetId: thread.id,
          details: {
            ownerId,
            durationSeconds: clamped,
            expiresAt: expiresAt.toISOString(),
            reason: cleanReason,
            warningId: warning.id,
          },
        },
      })
      .catch(() => undefined);

      return {
        ok: true,
        message: `Aviso iniciado. <@${ownerId}> tiene ${formatDuration(clamped)} para mover el post al foro correcto o se elimina.`,
      };
  }

  async startSystemWarning(
    guild: Guild,
    thread: ThreadChannel,
    ownerId: string,
    reason: string,
    durationSeconds: number,
    options: { kind?: "FORUM" | "PAYMENT" | "DODGE"; displaySeconds?: number } = {},
  ): Promise<string | null> {
    const kind = options.kind ?? "FORUM";
    const clamped = Math.max(
      MIN_DURATION_SECONDS,
      Math.min(durationSeconds, MAX_DURATION_SECONDS),
    );
    const expiresAt = new Date(Date.now() + clamped * 1000);
    const displaySeconds = Math.max(
      MIN_DURATION_SECONDS,
      Math.min(options.displaySeconds ?? clamped, MAX_DURATION_SECONDS),
    );
    const displayExpiresAt = new Date(Date.now() + displaySeconds * 1000);
    const embed = this.buildActiveEmbed({
      ownerId,
      actorId: guild.client.user?.id ?? "sistema",
      reason,
      durationSeconds: displaySeconds,
      expiresAt: displayExpiresAt,
      threadName: thread.name,
      kind,
    });

    const warningMessage = await thread
      .send({
        content: `<@${ownerId}>`,
        embeds: [embed],
        components: [],
        allowedMentions: { users: [ownerId] },
      })
      .catch(() => null);
    if (!warningMessage) return null;

    const existing = await prisma.forumDeleteWarning.findUnique({
      where: { guildId_threadId: { guildId: guild.id, threadId: thread.id } },
    });
    const data = {
      ownerId,
      actorId: guild.client.user?.id ?? "sistema",
      reason,
      parentChannelId: thread.parentId,
      warningMessageId: warningMessage.id,
      durationSeconds: clamped,
      expiresAt,
      kind,
      status: "ACTIVE" as const,
      cancelledById: null,
    };
    const warning = existing
      ? await prisma.forumDeleteWarning.update({ where: { id: existing.id }, data })
      : await prisma.forumDeleteWarning.create({
          data: { guildId: guild.id, threadId: thread.id, ...data },
        });

    await warningMessage
      .edit({ components: [buildCancelRow(warning.id)] })
      .catch(() => undefined);

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: "system",
          action: "FORUM_DELETE_WARNING_STARTED",
          targetType: "CHANNEL",
          targetId: thread.id,
          details: { ownerId, durationSeconds: clamped, expiresAt: expiresAt.toISOString(), reason, warningId: warning.id, source: "ai" },
        },
      })
      .catch(() => undefined);

    return warning.id;
  }

  async cancelByStaff(
    guildId: string,
    actor: GuildMember,
    threadId: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (!(await canModerateForums(actor))) {
      return {
        ok: false,
        message: "Solo el staff del servidor o alguien con acceso de edicion al dashboard puede cancelar este aviso.",
      };
    }

    const warning = await prisma.forumDeleteWarning.findFirst({
      where: { guildId, threadId, status: "ACTIVE" },
    });
    if (!warning) {
      return { ok: false, message: "No hay un aviso activo en ese foro." };
    }

    await this.finalizeCancel(warning.id, actor.id, "CANCELLED", "Staff cancelo el aviso.");
    return { ok: true, message: "Aviso cancelado. El foro ya no sera eliminado por este temporizador." };
  }

  async list(guildId: string) {
    return prisma.forumDeleteWarning.findMany({
      where: { guildId, status: "ACTIVE" },
      orderBy: { expiresAt: "asc" },
    });
  }

  async activePaymentWarning(guildId: string, threadId: string, ownerId: string) {
    return prisma.forumDeleteWarning.findFirst({
      where: { guildId, threadId, ownerId, status: "ACTIVE", kind: "PAYMENT" },
    });
  }

  async cancelByPoster(warningId: string, posterId: string, note: string): Promise<void> {
    await this.finalizeCancel(warningId, posterId, "RESPONDED", note);
  }

  async escalateToDodge(
    warningId: string,
    reason: string,
    durationSeconds: number,
  ): Promise<boolean> {
    const warning = await prisma.forumDeleteWarning.findUnique({ where: { id: warningId } });
    if (!warning || warning.status !== "ACTIVE") return false;

    const clamped = Math.max(
      MIN_DURATION_SECONDS,
      Math.min(durationSeconds, MAX_DURATION_SECONDS),
    );
    const expiresAt = new Date(Date.now() + clamped * 1000);

    await prisma.forumDeleteWarning.update({
      where: { id: warningId },
      data: {
        kind: "DODGE",
        reason,
        durationSeconds: clamped,
        expiresAt,
      },
    });

    await this.editWarningMessage(
      warning.guildId,
      warning.threadId,
      warning.warningMessageId,
      this.buildActiveEmbed({
        ownerId: warning.ownerId,
        actorId: warning.actorId,
        reason,
        durationSeconds: clamped,
        expiresAt,
        threadName: warning.threadId,
        kind: "DODGE",
      }),
    );

    await prisma.auditLog
      .create({
        data: {
          guildId: warning.guildId,
          actorId: "system",
          action: "FORUM_DELETE_WARNING_ESCALATED",
          targetType: "CHANNEL",
          targetId: warning.threadId,
          details: { warningId, reason, durationSeconds: clamped },
        },
      })
      .catch(() => undefined);

    return true;
  }

  async onOwnerMessage(message: Message): Promise<void> {
    if (!message.guild || message.author.bot) return;
    if (!message.channel.isThread()) return;

    const warning = await prisma.forumDeleteWarning.findFirst({
      where: {
        guildId: message.guild.id,
        threadId: message.channel.id,
        status: "ACTIVE",
        ownerId: message.author.id,
      },
    });
    if (!warning) return;
    if (warning.warningMessageId && message.id === warning.warningMessageId) return;

    await prisma.auditLog
      .create({
        data: {
          guildId: warning.guildId,
          actorId: message.author.id,
          action: "FORUM_DELETE_WARNING_OWNER_REPLIED",
          targetType: "CHANNEL",
          targetId: warning.threadId,
          details: {
            warningId: warning.id,
            expiresAt: warning.expiresAt.toISOString(),
            note: "Responder no cancela el aviso",
          },
        },
      })
      .catch(() => undefined);
  }

  async onCancelButton(interaction: ButtonInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.member) return;
    const warningId = interaction.customId.slice(BUTTON_PREFIX.length);
    if (!warningId) return;

    const member =
      interaction.member && "permissions" in interaction.member
        ? (interaction.member as GuildMember)
        : null;
    if (!member) {
      await interaction.reply({
        content: "No pude resolver tu membresia.",
        flags: "Ephemeral",
      });
      return;
    }

    if (!(await canModerateForums(member))) {
      await interaction.reply({
        content: "Solo el staff del servidor o alguien con acceso de edicion al dashboard puede cancelar este aviso.",
        flags: "Ephemeral",
      });
      return;
    }

    await interaction.deferReply({ flags: "Ephemeral" });
    const warning = await prisma.forumDeleteWarning.findFirst({
      where: { id: warningId, guildId: interaction.guildId!, status: "ACTIVE" },
    });
    if (!warning) {
      await interaction.editReply({ content: "Ese aviso ya no esta activo." });
      return;
    }

    await this.finalizeCancel(warning.id, member.id, "CANCELLED", "Staff cancelo el aviso.");
    await interaction.editReply({
      content: "Aviso cancelado. El foro ya no sera eliminado por este temporizador.",
    });
  }

  private async finalizeCancel(
    warningId: string,
    cancelledById: string,
    status: "CANCELLED" | "RESPONDED",
    description: string,
  ): Promise<void> {
    const warning = await prisma.forumDeleteWarning.findUnique({ where: { id: warningId } });
    if (!warning || warning.status !== "ACTIVE") return;

    await prisma.forumDeleteWarning.update({
      where: { id: warningId },
      data: { status, cancelledById },
    });

    await this.editWarningMessage(
      warning.guildId,
      warning.threadId,
      warning.warningMessageId,
      this.buildClosedEmbed({
        title: status === "RESPONDED" ? "Aviso cancelado por respuesta" : "Aviso cancelado",
        description,
        color: status === "RESPONDED" ? EMBED_COLOR_RESPONDED : EMBED_COLOR_CANCELLED,
        actorLabel: `<@${cancelledById}>`,
      }),
    );

    await prisma.auditLog
      .create({
        data: {
          guildId: warning.guildId,
          actorId: cancelledById,
          action:
            status === "RESPONDED"
              ? "FORUM_DELETE_WARNING_RESPONDED"
              : "FORUM_DELETE_WARNING_CANCELLED",
          targetType: "CHANNEL",
          targetId: warning.threadId,
          details: { warningId, status },
        },
      })
      .catch(() => undefined);
  }

  private async editWarningMessage(
    _guildId: string,
    threadId: string,
    warningMessageId: string | null,
    embed: EmbedBuilder,
  ): Promise<void> {
    if (!warningMessageId) return;
    const client = getClient();
    const channel = await client.channels.fetch(threadId).catch(() => null);
    if (!channel || !channel.isThread()) return;
    const message = await channel.messages.fetch(warningMessageId).catch(() => null);
    if (!message) return;
    await message
      .edit({ embeds: [embed], components: [] })
      .catch(() => undefined);
  }

  async sweep(): Promise<{ deleted: number }> {
    if (this.sweeping) return { deleted: 0 };
    this.sweeping = true;
    let deleted = 0;
    try {
      const due = await prisma.forumDeleteWarning.findMany({
        where: { status: "ACTIVE", expiresAt: { lte: new Date() } },
        take: 25,
      });
      for (const warning of due) {
        const ok = await this.executeDelete(warning.id);
        if (ok) deleted += 1;
      }
    } finally {
      this.sweeping = false;
    }
    return { deleted };
  }

  private async executeDelete(warningId: string): Promise<boolean> {
    const warning = await prisma.forumDeleteWarning.findUnique({ where: { id: warningId } });
    if (!warning || warning.status !== "ACTIVE") return false;
    if (warning.expiresAt.getTime() > Date.now()) return false;

    const claimed = await prisma.forumDeleteWarning.updateMany({
      where: { id: warningId, status: "ACTIVE" },
      data: { status: "DELETED" },
    });
    if (claimed.count === 0) return false;

    const client = getClient();
    const channel = await client.channels.fetch(warning.threadId).catch(() => null);

      await this.editWarningMessage(
        warning.guildId,
        warning.threadId,
        warning.warningMessageId,
        this.buildClosedEmbed({
            title: "Foro eliminado",
            description:
              warning.kind === "PAYMENT"
                ? "El post de comisiones nunca aclaro cuanto paga. Se elimino al vencer el aviso."
                : warning.kind === "DODGE"
                  ? "El pago no cubre el trabajo pedido. Se elimino al vencer el aviso; va en el canal de ayuda."
                  : "El post no corresponde a este foro. Se elimino al vencer el aviso.",
          color: EMBED_COLOR_DELETED,
          actorLabel: "sistema",
        }),
      );

    if (channel?.isThread()) {
      try {
        await channel.delete(DELETE_REASON);
      } catch (err) {
        logger.warn(
          { err, guildId: warning.guildId, threadId: warning.threadId },
          "No se pudo eliminar el foro tras el aviso",
        );
        await prisma.forumDeleteWarning
          .update({
            where: { id: warningId },
            data: { status: "ACTIVE" },
          })
          .catch(() => undefined);
        return false;
      }
    }

    await prisma.auditLog
      .create({
        data: {
          guildId: warning.guildId,
          actorId: "system",
          action: "FORUM_DELETE_WARNING_EXECUTED",
          targetType: "CHANNEL",
          targetId: warning.threadId,
          details: {
            warningId,
            ownerId: warning.ownerId,
            actorId: warning.actorId,
            reason: warning.reason,
          },
        },
      })
      .catch(() => undefined);

    logger.info(
      { guildId: warning.guildId, threadId: warning.threadId, ownerId: warning.ownerId },
      "Foro eliminado por aviso sin respuesta",
    );
    return true;
  }
}
