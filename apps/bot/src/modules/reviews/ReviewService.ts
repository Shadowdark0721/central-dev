import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Guild,
  type ModalSubmitInteraction,
} from "discord.js";
import { logger } from "../../logger.js";

interface SurveyTicket {
  id: string;
  openerId: string;
  claimedById: string | null;
  reason: string | null;
  number: number;
}

function stars(rating: number): string {
  return `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
}

export class ReviewService {
  async sendSurvey(guild: Guild, ticket: SurveyTicket): Promise<void> {
    const config = await prisma.guild.findUnique({
      where: { id: guild.id },
    });
    if (!config?.reviewEnabled) {
      return;
    }
    const opener = await guild.members.fetch(ticket.openerId).catch(() => null);
    if (!opener || opener.user.bot) {
      return;
    }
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
    if (staffIds.size === 0) {
      return;
    }
    const label = `${ticket.reason ?? "Ticket"} #${ticket.number}`;
    for (const staffId of staffIds) {
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (let rating = 1; rating <= 5; rating += 1) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`review-rate:${ticket.id}:${staffId}:${rating}`)
            .setLabel(String(rating))
            .setStyle(
              rating <= 2
                ? ButtonStyle.Danger
                : rating === 3
                  ? ButtonStyle.Secondary
                  : ButtonStyle.Success,
            ),
        );
      }
      await opener
        .send({
          content: `Tu ticket "${label}" se cerro. Como calificas la atencion de <@${staffId}>?`,
          components: [row],
        })
        .catch(() => undefined);
    }
  }

  async onRate(interaction: ButtonInteraction): Promise<void> {
    const [, ticketId, staffId, rawRating] = interaction.customId.split(":");
    const rating = Number(rawRating);
    if (!ticketId || !staffId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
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
        content: "Solo quien abrio el ticket puede calificar.",
        flags: "Ephemeral",
      });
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
        content: `Calificaste con ${stars(rating)} (${rating}/5). Gracias!`,
        components: [],
      })
      .catch(() => undefined);
    await interaction
      .followUp({
        content: "Quieres dejar un comentario sobre la atencion?",
        flags: "Ephemeral",
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(`review-comment:${ticketId}:${staffId}`)
              .setLabel("Dejar comentario")
              .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
              .setCustomId(`review-done:${ticketId}:${staffId}`)
              .setLabel("No, gracias")
              .setStyle(ButtonStyle.Secondary),
          ),
        ],
      })
      .catch(() => undefined);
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
    const comment = interaction.fields.getTextInputValue("review-comment-text");
    await prisma.ticketReview.updateMany({
      where: {
        ticketId,
        staffId,
        reviewerId: interaction.user.id,
      },
      data: { comment: comment || null },
    });
    await interaction.reply({
      content: "Comentario guardado. Gracias por tu reseña.",
      flags: "Ephemeral",
    });
  }

  async onDone(interaction: ButtonInteraction): Promise<void> {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ components: [] }).catch(() => undefined);
    } else {
      await interaction.update({ components: [] }).catch(() => undefined);
    }
  }
}
