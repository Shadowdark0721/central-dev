import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Guild,
  type GuildMember,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type TextChannel,
} from "discord.js";
import { EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import { isGuildAdmin } from "../../util/admin.js";
import { logger } from "../../logger.js";

interface SurveyTicket {
  id: string;
  openerId: string;
  claimedById: string | null;
  reviewRequestedBy: string | null;
  reason: string | null;
  number: number;
}

const STAR = "⭐";

function stars(rating: number): string {
  return `${STAR.repeat(rating)}${"☆".repeat(5 - rating)}`;
}

type CloseHandler = (
  guild: Guild,
  channel: TextChannel,
  actor: GuildMember,
) => Promise<void>;

export class ReviewService {
  private closeHandler: CloseHandler | null = null;

  setCloseHandler(handler: CloseHandler): void {
    this.closeHandler = handler;
  }

  private async collectStaffIds(
    guild: Guild,
    ticket: SurveyTicket,
  ): Promise<string[]> {
    const [staffRoles, adminRoles] = await Promise.all([
      prisma.staffRole.findMany({ where: { guildId: guild.id } }),
      prisma.adminRole.findMany({ where: { guildId: guild.id } }),
    ]);
    const roleIds = new Set(
      [...staffRoles, ...adminRoles].map((role) => role.roleId),
    );
    const authors = await prisma.ticketMessage.findMany({
      where: { ticketId: ticket.id },
      select: { authorId: true },
      distinct: ["authorId"],
    });
    const candidates = new Set<string>([
      ...(ticket.claimedById ? [ticket.claimedById] : []),
      ...authors.map((author) => author.authorId),
    ]);
    const staffIds = new Set<string>();
    for (const userId of candidates) {
      if (userId === ticket.openerId || userId === guild.members.me?.id) {
        continue;
      }
      const member = await guild.members.fetch(userId).catch(() => null);
      if (!member || member.user.bot) {
        continue;
      }
      if (member.roles.cache.some((role) => roleIds.has(role.id))) {
        staffIds.add(userId);
      }
    }
    return [...staffIds];
  }

  private starRow(ticketId: string, staffId: string) {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      ...Array.from({ length: 5 }, (_, index) => {
        const rating = index + 1;
        return new ButtonBuilder()
          .setCustomId(`review-rate:${ticketId}:${staffId}:${rating}`)
          .setEmoji(STAR)
          .setLabel(String(rating))
          .setStyle(ButtonStyle.Primary);
      }),
    );
  }

  private actionRow(ticketId: string, staffId?: string) {
    const row = new ActionRowBuilder<ButtonBuilder>();
    if (staffId) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`review-comment:${ticketId}:${staffId}`)
          .setLabel("Dejar comentario")
          .setStyle(ButtonStyle.Secondary),
      );
    }
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`review-skip:${ticketId}`)
        .setLabel("No quiero calificar")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`review-force:${ticketId}`)
        .setLabel("Forzar cierre")
        .setStyle(ButtonStyle.Danger),
    );
    return row;
  }

  private async pickRow(
    guild: Guild,
    ticketId: string,
    staffIds: string[],
  ) {
    const options: StringSelectMenuOptionBuilder[] = [];
    for (const staffId of staffIds) {
      const member = await guild.members.fetch(staffId).catch(() => null);
      options.push(
        new StringSelectMenuOptionBuilder()
          .setLabel(member?.displayName ?? staffId.slice(0, 20))
          .setValue(staffId),
      );
    }
    return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`review-pick:${ticketId}`)
        .setPlaceholder("¿A quién querés calificar?")
        .addOptions(options),
    );
  }

  async requestInChannel(
    guild: Guild,
    channel: TextChannel,
    ticket: SurveyTicket,
    closer: GuildMember,
  ): Promise<{ ok: boolean; message?: string }> {
    const config = await prisma.guild.findUnique({
      where: { id: guild.id },
    });
    if (!config?.reviewEnabled) {
      return { ok: false };
    }
    const opener = await guild.members.fetch(ticket.openerId).catch(() => null);
    if (!opener || opener.user.bot) {
      return { ok: false };
    }
    const staffIds = await this.collectStaffIds(guild, ticket);
    if (staffIds.length === 0) {
      return { ok: false };
    }

    const label = `${ticket.reason ?? "Ticket"} #${ticket.number}`;
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(`Tu ticket se va a cerrar`)
      .setDescription(
        `<@${ticket.openerId}>, ¿cómo calificás la atención que recibiste? Elegí de 1 a 5 estrellas.`,
      )
      .addFields(
        { name: "Ticket", value: label, inline: true },
        { name: "Solicitado por", value: `<@${closer.id}>`, inline: true },
      );

    const rows: Array<
      ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>
    > = [];
    if (staffIds.length > 1) {
      rows.push(await this.pickRow(guild, ticket.id, staffIds));
      rows.push(this.actionRow(ticket.id));
    } else {
      rows.push(this.starRow(ticket.id, staffIds[0]));
      rows.push(this.actionRow(ticket.id, staffIds[0]));
    }

    await channel
      .send({
        content: `<@${ticket.openerId}>`,
        embeds: [embed],
        components: rows as never,
        allowedMentions: { users: [ticket.openerId] },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message:
        "Enviamos la encuesta de reseña en el canal. El ticket se cerrará cuando el usuario responda.",
    };
  }

  async onPickStaff(interaction: StringSelectMenuInteraction): Promise<void> {
    const [, ticketId] = interaction.customId.split(":");
    const staffId = interaction.values[0];
    if (!ticketId || !staffId) {
      return;
    }
    await interaction
      .update({
        components: [
          this.starRow(ticketId, staffId),
          this.actionRow(ticketId, staffId),
        ] as never,
      })
      .catch(() => undefined);
  }

  private async closeAfterReview(
    guild: Guild,
    channel: TextChannel,
    actorId: string,
  ): Promise<void> {
    if (!this.closeHandler) {
      return;
    }
    const actor =
      (await guild.members.fetch(actorId).catch(() => null)) ??
      guild.members.me;
    if (!actor) {
      return;
    }
    await this.closeHandler(guild, channel, actor).catch((err) =>
      logger.error(err, "Fallo el cierre del ticket tras la reseña"),
    );
  }

  async onRate(interaction: ButtonInteraction): Promise<void> {
    const [, ticketId, staffId, rawRating] = interaction.customId.split(":");
    const rating = Number(rawRating);
    if (
      !ticketId ||
      !staffId ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return;
    }
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) {
      await interaction.reply({
        content: "Ese ticket ya no existe.",
        flags: "Ephemeral",
      });
      return;
    }
    if (ticket.openerId !== interaction.user.id) {
      await interaction.reply({
        content: "Solo quien abrió el ticket puede calificar.",
        flags: "Ephemeral",
      });
      return;
    }
    if (!interaction.channel?.isTextBased()) {
      return;
    }
    await prisma.ticketReview.upsert({
      where: { ticketId_staffId: { ticketId, staffId } },
      update: { rating },
      create: {
        ticketId,
        guildId: ticket.guildId,
        reviewerId: interaction.user.id,
        staffId,
        rating,
      },
    });
    await prisma.auditLog
      .create({
        data: {
          guildId: ticket.guildId,
          actorId: interaction.user.id,
          action: "REVIEW_SUBMITTED",
          targetType: "TICKET",
          targetId: ticket.id,
          details: { staffId, rating },
        },
      })
      .catch(() => undefined);

    await interaction
      .update({
        content: `¡Gracias! Calificaste a <@${staffId}> con ${stars(rating)}`,
        embeds: [],
        components: [],
      })
      .catch(() => undefined);

    await this.closeAfterReview(
      interaction.guild!,
      interaction.channel as TextChannel,
      staffId,
    );
  }

  async onSkip(interaction: ButtonInteraction): Promise<void> {
    const [, ticketId] = interaction.customId.split(":");
    if (!ticketId) {
      return;
    }
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) {
      await interaction.reply({
        content: "Ese ticket ya no existe.",
        flags: "Ephemeral",
      });
      return;
    }
    if (ticket.openerId !== interaction.user.id) {
      await interaction.reply({
        content: "Solo quien abrió el ticket puede decidir no calificar.",
        flags: "Ephemeral",
      });
      return;
    }
    if (!interaction.channel?.isTextBased()) {
      return;
    }
    await interaction
      .update({
        content: "Entendido, cerramos el ticket sin reseña.",
        embeds: [],
        components: [],
      })
      .catch(() => undefined);
    await this.closeAfterReview(
      interaction.guild!,
      interaction.channel as TextChannel,
      ticket.reviewRequestedBy ?? ticket.openerId,
    );
  }

  async onForceClose(interaction: ButtonInteraction): Promise<void> {
    const [, ticketId] = interaction.customId.split(":");
    if (!ticketId) {
      return;
    }
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const member = interaction.member as GuildMember;
    if (!(await isGuildAdmin(member))) {
      await interaction.deferReply({ flags: "Ephemeral" });
      await interaction.editReply({
        content:
          "Solo un admin (rol configurable en el dashboard) puede forzar el cierre sin reseña.",
      });
      return;
    }
    if (!interaction.channel?.isTextBased()) {
      return;
    }
    await interaction
      .update({
        content: "Ticket cerrado por un admin sin esperar la reseña.",
        embeds: [],
        components: [],
      })
      .catch(() => undefined);
    await this.closeAfterReview(
      interaction.guild!,
      interaction.channel as TextChannel,
      member.id,
    );
  }

  async onCommentRequest(interaction: ButtonInteraction): Promise<void> {
    const [, ticketId, staffId] = interaction.customId.split(":");
    if (!ticketId || !staffId) {
      return;
    }
    const modal = new ModalBuilder()
      .setCustomId(`review-comment-modal:${ticketId}:${staffId}`)
      .setTitle("Comentario de la reseña");
    const input = new TextInputBuilder()
      .setCustomId("review-comment-text")
      .setLabel("Comentario (opcional)")
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(2000)
      .setRequired(false);
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(input),
    );
    await interaction.showModal(modal);
  }

  async onCommentModal(interaction: ModalSubmitInteraction): Promise<void> {
    const [, ticketId, staffId] = interaction.customId.split(":");
    if (!ticketId || !staffId) {
      return;
    }
    const comment = interaction.fields.getTextInputValue(
      "review-comment-text",
    );
    const updated = await prisma.ticketReview.updateMany({
      where: {
        ticketId,
        staffId,
        reviewerId: interaction.user.id,
      },
      data: { comment: comment || null },
    });
    await interaction.reply({
      content:
        updated.count > 0
          ? "Comentario guardado. Ya podés dar tus estrellas."
          : "Primero calificá con estrellas para poder dejar comentario.",
      flags: "Ephemeral",
    });
  }
}
