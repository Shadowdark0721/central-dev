import { prisma, Prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Guild,
  type ModalSubmitInteraction,
  type TextChannel,
} from "discord.js";
import {
  EMBED_COLOR,
  SUCCESS_COLOR,
  normalizeApplicationAnswers,
  normalizeApplicationQuestions,
} from "@central-dev/shared";
import type {
  ApplicationBatchResultDTO,
  ApplicationStatusValue,
} from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

const FIELD_VALUE_LIMIT = 1024;
const FIELDS_PER_EMBED = 25;
const EMBED_TOTAL_LIMIT = 6000;
const EMBED_SAFE_TOTAL = EMBED_TOTAL_LIMIT - 500;
const MODAL_QUESTION_LIMIT = 5;

function splitLong(value: string): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < value.length; index += FIELD_VALUE_LIMIT) {
    chunks.push(value.slice(index, index + FIELD_VALUE_LIMIT));
  }
  return chunks;
}

function buildAnswerEmbeds(
  label: string,
  number: number,
  answers: Array<{ label: string; answer: string }>,
): EmbedBuilder[] {
  const embeds: EmbedBuilder[] = [];
  let currentFields: Array<{ name: string; value: string }> = [];
  let currentChars = 0;

  const startEmbed = () => {
    currentFields = [];
    currentChars = 0;
  };

  const flush = () => {
    if (currentFields.length === 0) {
      return;
    }
    const part = embeds.length + 1;
    embeds.push(
      new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(`${label} #${number} - Postulacion`)
        .setDescription(
          part > 1
            ? `Respuestas de la postulacion (parte ${part})`
            : "Respuestas de la postulacion",
        )
        .addFields(currentFields),
    );
  };

  for (const answer of answers) {
    const value = answer.answer.trim() ? answer.answer : "(sin respuesta)";
    const chunks = splitLong(value);
    for (let index = 0; index < chunks.length; index++) {
      const name =
        chunks.length > 1
          ? `${answer.label} (${index + 1}/${chunks.length})`
          : answer.label;
      const field = { name: name.slice(0, 256), value: chunks[index]! };
      if (
        currentFields.length >= FIELDS_PER_EMBED ||
        currentChars + field.name.length + field.value.length >
          EMBED_SAFE_TOTAL
      ) {
        flush();
        startEmbed();
      }
      currentFields.push(field);
      currentChars += field.name.length + field.value.length;
    }
  }
  flush();
  return embeds;
}

export class ApplicationService {
  async start(
    guild: Guild,
    channel: TextChannel,
    ticket: { id: string; number: number; label: string },
  ): Promise<void> {
    const guildRow = await prisma.guild.findUnique({
      where: { id: guild.id },
    });
    const questions = normalizeApplicationQuestions(
      guildRow?.applicationQuestions,
    );
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(`${ticket.label} #${ticket.number} - Postulacion`)
      .setDescription(
        questions.length === 0
          ? "El formulario de postulacion no esta configurado. Avisa al staff."
          : "Completa el formulario para postularte. Tus respuestas se publicaran tal cual en este canal.",
      );

    if (questions.length === 0) {
      await channel.send({ embeds: [embed] });
      return;
    }

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`application-start:${ticket.id}`)
        .setLabel("Comenzar formulario")
        .setStyle(ButtonStyle.Primary),
    );
    await channel.send({ embeds: [embed], components: [row] });
  }

  async onStart(interaction: ButtonInteraction): Promise<void> {
    const ticketId = interaction.customId.replace("application-start:", "");
    if (
      !interaction.inGuild() ||
      !interaction.member ||
      !interaction.channel?.isTextBased()
    ) {
      await interaction.reply({
        content: "Esto solo funciona dentro de un servidor.",
        flags: "Ephemeral",
      });
      return;
    }
    const guildRow = await prisma.guild.findUnique({
      where: { id: interaction.guildId },
    });
    const questions = normalizeApplicationQuestions(
      guildRow?.applicationQuestions,
    );
    if (questions.length === 0) {
      await interaction.reply({
        content:
          "El formulario de postulacion no esta configurado. Avisa al staff.",
        flags: "Ephemeral",
      });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(`application-form:${ticketId}`)
      .setTitle("Postulacion a staff");

    for (const [index, question] of questions
      .slice(0, MODAL_QUESTION_LIMIT)
      .entries()) {
      const input = new TextInputBuilder()
        .setCustomId(`q${index}`)
        .setLabel(question.label.slice(0, 45))
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(question.required)
        .setMaxLength(question.maxLength ?? 1024);
      if (question.placeholder) {
        input.setPlaceholder(question.placeholder.slice(0, 100));
      }
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(input),
      );
    }

    await interaction.showModal(modal);
  }

  async onSubmit(interaction: ModalSubmitInteraction): Promise<void> {
    const ticketId = interaction.customId.replace("application-form:", "");
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket || ticket.guildId !== interaction.guildId) {
      await interaction.reply({
        content: "El ticket de esta postulacion ya no existe.",
        flags: "Ephemeral",
      });
      return;
    }

    const existing = await prisma.application.findUnique({
      where: { ticketId },
    });
    if (existing) {
      await interaction.reply({
        content: "Ya enviaste el formulario para este ticket.",
        flags: "Ephemeral",
      });
      return;
    }

    const guildRow = await prisma.guild.findUnique({
      where: { id: interaction.guildId },
    });
    const questions = normalizeApplicationQuestions(
      guildRow?.applicationQuestions,
    )
      .slice(0, MODAL_QUESTION_LIMIT);
    const answers = questions.map((question, index) => ({
      label: question.label,
      answer: interaction.fields.getTextInputValue(`q${index}`),
    }));

    await prisma.application.create({
      data: {
        guildId: interaction.guildId,
        ticketId,
        userId: interaction.user.id,
        reasonId: ticket.reasonId,
        reasonLabel: ticket.reason ?? "Postulacion",
        answers: answers as unknown as Prisma.InputJsonValue,
        status: "PENDING",
      },
    });

    if (interaction.channel?.isTextBased()) {
      await interaction.channel.send({
        embeds: buildAnswerEmbeds(
          ticket.reason ?? "Postulacion",
          ticket.number,
          answers,
        ),
      });
    }
    await interaction.reply({
      content: "Formulario enviado. El staff lo revisara.",
      flags: "Ephemeral",
    });
  }

  async decide(
    applicationId: string,
    decision: "approve" | "reject",
    actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
    });
    if (!application) {
      return { ok: false, message: "Postulacion no encontrada." };
    }
    if (application.status !== "PENDING") {
      return { ok: false, message: "Esta postulacion ya fue decidida." };
    }
    const status: ApplicationStatusValue =
      decision === "approve" ? "ACCEPTED" : "REJECTED";
    const updated = await prisma.application.updateMany({
      where: { id: applicationId, status: "PENDING" },
      data: {
        status,
        decidedById: actorId,
        decidedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      return { ok: false, message: "Esta postulacion ya fue decidida." };
    }
    return {
      ok: true,
      message:
        decision === "approve"
          ? "Postulacion aprobada."
          : "Postulacion rechazada.",
    };
  }

  async announce(guildId: string): Promise<ApplicationBatchResultDTO> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    const applications = await prisma.application.findMany({
      where: { guildId, status: "ACCEPTED", announced: false },
    });
    let assigned = 0;
    let dmSent = 0;

    if (applications.length > 0) {
      let guild: Guild;
      try {
        guild = await getClient().guilds.fetch(guildId);
      } catch (err) {
        logger.error(err, "No se pudo cargar el servidor para anunciar");
        return { ok: false, reason: "El bot no tiene acceso al servidor" };
      }

      for (const application of applications) {
        try {
          const member = await guild.members.fetch(application.userId);
          if (guildRow?.applicationRoleId) {
            await member.roles.add(guildRow.applicationRoleId);
            assigned += 1;
          }
          const dmEmbed = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setTitle("Bienvenido al staff")
            .setDescription(
              "Tu postulacion fue aceptada. Bienvenido al equipo.",
            );
          if (guildRow?.applicationAcceptImageUrl) {
            dmEmbed.setImage(guildRow.applicationAcceptImageUrl);
          }
          await member.send({ embeds: [dmEmbed] });
          dmSent += 1;
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "Fallo el anuncio individual",
          );
        }
        await prisma.application.update({
          where: { id: application.id },
          data: { announced: true },
        });
      }
    }

    let announced = 0;
    if (guildRow?.announcementChannelId) {
      try {
        const guild = await getClient().guilds.fetch(guildId);
        const channel = await guild.channels.fetch(
          guildRow.announcementChannelId,
        );
        if (channel?.isTextBased()) {
          await channel.send({
            content: "@everyone",
            embeds: [
              new EmbedBuilder()
                .setColor(SUCCESS_COLOR)
                .setTitle("Nuevos miembros del staff")
                .setDescription(
                  applications.length > 0
                    ? `Se sumaron ${applications.length} nuevos miembros al equipo.`
                    : "Se sumaron nuevos miembros al equipo.",
                ),
            ],
          });
          announced = applications.length;
        }
      } catch (err) {
        logger.warn(err, "No se pudo publicar el anuncio");
      }
    }

    return { ok: true, total: applications.length, assigned, dmSent, announced };
  }

  async terminate(guildId: string): Promise<ApplicationBatchResultDTO> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    const applications = await prisma.application.findMany({
      where: { guildId, status: "REJECTED", notified: false },
    });
    let dmSent = 0;

    if (applications.length > 0) {
      let guild: Guild;
      try {
        guild = await getClient().guilds.fetch(guildId);
      } catch (err) {
        logger.error(err, "No se pudo cargar el servidor para terminar");
        return { ok: false, reason: "El bot no tiene acceso al servidor" };
      }

      for (const application of applications) {
        try {
          const member = await guild.members.fetch(application.userId);
          const dmEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle("Gracias por postularte")
            .setDescription(
              "Esta vez no fuiste seleccionado, pero sigue intentando. Buena suerte la proxima.",
            );
          if (guildRow?.applicationRejectImageUrl) {
            dmEmbed.setImage(guildRow.applicationRejectImageUrl);
          }
          await member.send({ embeds: [dmEmbed] });
          dmSent += 1;
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "Fallo el DM de rechazo",
          );
        }
        await prisma.application.update({
          where: { id: application.id },
          data: { notified: true },
        });
      }
    }

    return { ok: true, total: applications.length, dmSent };
  }
}
