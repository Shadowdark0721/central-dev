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
  MIDDLEMAN_APPLICATION_FORM,
  normalizeApplicationAnswers,
  normalizeApplicationQuestions,
  resolveApplicationImageUrls,
  STAFF_MODERATOR_APPLICATION_FORM,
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
const MODAL_PAGE_SIZE = 5;

const MIDDLEMAN_LABEL_FILTER = { reasonLabel: { contains: "iddleman" } };

function applicationKindFilter(kind?: string) {
  if (kind === "middleman") return { ...MIDDLEMAN_LABEL_FILTER };
  if (kind === "staff") return { NOT: { ...MIDDLEMAN_LABEL_FILTER } };
  return {};
}

function applicationRoleIdFor(
  guildRow: {
    applicationRoleId: string | null;
    middlemanApplicationRoleId: string | null;
  } | null,
  reasonLabel: string | null | undefined,
): string | null {
  if (!guildRow) return null;
  return /middleman/i.test(reasonLabel ?? "")
    ? guildRow.middlemanApplicationRoleId
    : guildRow.applicationRoleId;
}

type DraftAnswer = { label: string; answer: string };
const formDrafts = new Map<string, DraftAnswer[]>();

function draftKey(ticketId: string, userId: string): string {
  return `${ticketId}:${userId}`;
}

function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / MODAL_PAGE_SIZE));
}

async function sendTicketAndDm(options: {
  userId: string;
  ticketChannelId: string | null | undefined;
  title: string;
  description: string;
  color: number;
  imageUrl: string;
  extra?: { title: string; description: string; imageUrl: string };
}): Promise<{ ticket: boolean; dm: boolean }> {
  const client = getClient();
  const embed = new EmbedBuilder()
    .setColor(options.color)
    .setTitle(options.title)
    .setDescription(options.description)
    .setImage(options.imageUrl);
  const embeds = [embed];
  if (options.extra) {
    embeds.push(
      new EmbedBuilder()
        .setColor(options.color)
        .setTitle(options.extra.title)
        .setDescription(options.extra.description)
        .setImage(options.extra.imageUrl),
    );
  }

  let ticket = false;
  let dm = false;

  if (options.ticketChannelId) {
    try {
      const channel = await client.channels
        .fetch(options.ticketChannelId)
        .catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        await channel.send({
          content: `<@${options.userId}>`,
          embeds,
          allowedMentions: { users: [options.userId] },
        });
        ticket = true;
      }
    } catch (err) {
      logger.warn({ err, userId: options.userId }, "Fallo aviso en ticket");
    }
  }

  try {
    const user = await client.users.fetch(options.userId);
    await user.send({ embeds });
    dm = true;
  } catch (err) {
    logger.warn({ err, userId: options.userId }, "Fallo aviso por DM");
  }

  return { ticket, dm };
}

function buildFormModal(options: {
  ticketId: string;
  page: number;
  questions: ReturnType<typeof normalizeApplicationQuestions>;
  username: string;
}): ModalBuilder {
  const start = options.page * MODAL_PAGE_SIZE;
  const slice = options.questions.slice(start, start + MODAL_PAGE_SIZE);
  const totalPages = pageCount(options.questions.length);
  const modal = new ModalBuilder()
    .setCustomId(`application-form:${options.ticketId}:${options.page}`)
    .setTitle(
      totalPages > 1
        ? `Postulacion (${options.page + 1}/${totalPages})`.slice(0, 45)
        : "Postulacion a moderador",
    );

  for (const [index, question] of slice.entries()) {
    const absoluteIndex = start + index;
    const input = new TextInputBuilder()
      .setCustomId(`q${absoluteIndex}`)
      .setLabel(question.label.slice(0, 45))
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(question.required)
      .setMaxLength(Math.min(question.maxLength ?? 1024, 1024));
    if (question.placeholder) {
      input.setPlaceholder(question.placeholder.slice(0, 100));
    }
    if (
      absoluteIndex === 0 &&
      question.label.toLowerCase().includes("usuario")
    ) {
      input.setValue(options.username.slice(0, 100));
    }
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(input),
    );
  }

  return modal;
}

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
    _guild: Guild,
    channel: TextChannel,
    ticket: { id: string; number: number; label: string },
    openerId: string,
  ): Promise<void> {
    await channel.send({
      content: `<@${openerId}>\n**${ticket.label} #${ticket.number}**\nCompleta el formulario en este canal (copia, responde y envia):`,
      allowedMentions: { users: [openerId] },
    });

    const formText = /middleman/i.test(ticket.label)
      ? MIDDLEMAN_APPLICATION_FORM
      : STAFF_MODERATOR_APPLICATION_FORM;
    const lines = formText.split("\n");
    let currentChunk: string[] = [];
    let currentLen = 0;

    for (const line of lines) {
      if (currentLen + line.length + 1 > 1900) {
        await channel.send({ content: currentChunk.join("\n") });
        currentChunk = [];
        currentLen = 0;
      }
      currentChunk.push(line);
      currentLen += line.length + 1;
    }

    if (currentChunk.length > 0) {
      await channel.send({ content: currentChunk.join("\n") });
    }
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

    formDrafts.delete(draftKey(ticketId, interaction.user.id));
    await interaction.showModal(
      buildFormModal({
        ticketId,
        page: 0,
        questions,
        username: interaction.user.username,
      }),
    );
  }

  async onContinue(interaction: ButtonInteraction): Promise<void> {
    const parts = interaction.customId.split(":");
    const ticketId = parts[1];
    const page = Number(parts[2] ?? "0");
    if (!ticketId || Number.isNaN(page)) {
      await interaction.reply({
        content: "No se pudo continuar el formulario.",
        flags: "Ephemeral",
      });
      return;
    }
    if (!interaction.inGuild() || !interaction.guildId) {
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

    await interaction.showModal(
      buildFormModal({
        ticketId,
        page,
        questions,
        username: interaction.user.username,
      }),
    );
  }

  async onSubmit(interaction: ModalSubmitInteraction): Promise<void> {
    const parts = interaction.customId.split(":");
    const ticketId = parts[1];
    const page = Number(parts[2] ?? "0");
    if (!ticketId || Number.isNaN(page)) {
      return;
    }
    if (!interaction.inGuild() || !interaction.member || !interaction.guildId) {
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
    );
    const start = page * MODAL_PAGE_SIZE;
    const slice = questions.slice(start, start + MODAL_PAGE_SIZE);
    const pageAnswers = slice.map((question, index) => ({
      label: question.label,
      answer: interaction.fields.getTextInputValue(`q${start + index}`),
    }));

    const key = draftKey(ticketId, interaction.user.id);
    const previous = formDrafts.get(key) ?? [];
    const merged = [...previous, ...pageAnswers];
    formDrafts.set(key, merged);

    const totalPages = pageCount(questions.length);
    if (page + 1 < totalPages) {
      const nextPage = page + 1;
      await interaction.reply({
        content: `Parte ${page + 1}/${totalPages} guardada. Continua con la siguiente.`,
        flags: "Ephemeral",
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(`application-continue:${ticketId}:${nextPage}`)
              .setLabel(`Continuar parte ${nextPage + 1}/${totalPages}`)
              .setStyle(ButtonStyle.Primary),
          ),
        ],
      });
      return;
    }

    const answers = merged;
    formDrafts.delete(key);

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

  async decideByChannel(
    channelId: string,
    decision: "approve" | "reject",
    actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }

    let application = await prisma.application.findUnique({
      where: { ticketId: ticket.id },
    });

    if (!application) {
      const reason = ticket.reasonId
        ? await prisma.ticketReason.findUnique({
            where: { id: ticket.reasonId },
          })
        : null;
      const looksLikeApplication =
        reason?.isApplication === true ||
        (ticket.reason ?? "").toLowerCase().includes("postul");
      if (!looksLikeApplication) {
        return {
          ok: false,
          message: "Este ticket no es una postulacion.",
        };
      }
      application = await prisma.application.create({
        data: {
          guildId: ticket.guildId,
          ticketId: ticket.id,
          userId: ticket.openerId,
          reasonId: ticket.reasonId,
          reasonLabel: ticket.reason ?? "Postulacion",
          answers: [] as unknown as Prisma.InputJsonValue,
          status: "PENDING",
        },
      });
    }

    return this.decide(application.id, decision, actorId);
  }

  async undoDecisionByChannel(
    channelId: string,
    _actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }

    const application = await prisma.application.findUnique({
      where: { ticketId: ticket.id },
    });
    if (!application) {
      return { ok: false, message: "Este ticket no es una postulacion." };
    }
    if (application.status === "PENDING") {
      return {
        ok: false,
        message: "Esta postulacion sigue pendiente; no hay decision que cancelar.",
      };
    }

    const previous = application.status;
    const wasAnnounced = application.announced;
    const wasNotified = application.notified;

    await prisma.application.update({
      where: { id: application.id },
      data: {
        status: "PENDING",
        decidedById: null,
        decidedAt: null,
        announced: false,
        notified: false,
      },
    });

    const notes: string[] = [];
    if (previous === "ACCEPTED" && wasAnnounced) {
      const guildRow = await prisma.guild.findUnique({
        where: { id: ticket.guildId },
      });
      const roleId = applicationRoleIdFor(guildRow, application.reasonLabel);
      if (roleId) {
        try {
          const guild = await getClient().guilds.fetch(ticket.guildId);
          const member = await guild.members.fetch(application.userId);
          await member.roles.remove(
            roleId,
            "Decision de postulacion cancelada",
          );
          notes.push("se quito el rol de postulacion");
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "No se pudo quitar el rol al cancelar la decision",
          );
          notes.push(
            "no se pudo quitar el rol (revisa jerarquia del bot o quitalo a mano)",
          );
        }
      }
      notes.push("ya se habia anunciado; avisa al usuario si hace falta");
    } else if (previous === "REJECTED" && wasNotified) {
      notes.push("ya se habia avisado el rechazo; avisa al usuario si hace falta");
    }

    const label = previous === "ACCEPTED" ? "aprobacion" : "rechazo";
    const extra = notes.length > 0 ? ` (${notes.join("; ")})` : "";
    return {
      ok: true,
      message: `Decision cancelada: volvio a pendiente (antes era ${label})${extra}.`,
    };
  }

  async acknowledgeByChannel(
    channelId: string,
    actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }

    const reason = ticket.reasonId
      ? await prisma.ticketReason.findUnique({
          where: { id: ticket.reasonId },
        })
      : null;
    const looksLikeApplication =
      reason?.isApplication === true ||
      (ticket.reason ?? "").toLowerCase().includes("postul");
    if (!looksLikeApplication) {
      return {
        ok: false,
        message: "Este ticket no es una postulacion.",
      };
    }

    const guildRow = await prisma.guild.findUnique({
      where: { id: ticket.guildId },
    });
    const images = resolveApplicationImageUrls(guildRow ?? {});
    const sent = await sendTicketAndDm({
      userId: ticket.openerId,
      ticketChannelId: ticket.channelId,
      title: "Postulacion recibida",
      description: [
        "Recibimos tu postulacion.",
        "El equipo la va a revisar y te avisamos por este canal.",
        `Revisado por <@${actorId}>.`,
      ].join("\n"),
      color: EMBED_COLOR,
      imageUrl: images.received,
    });

    if (!sent.ticket && !sent.dm) {
      return { ok: false, message: "No se pudo avisar en ticket ni por DM." };
    }
    return {
      ok: true,
      message: `Aviso de recepcion enviado${sent.ticket ? " al ticket" : ""}${sent.dm ? " y por DM" : ""}.`,
    };
  }

  async convertByChannel(
    channelId: string,
    _actorId: string,
    kind: "staff" | "middleman" = "staff",
  ): Promise<{ ok: boolean; message: string }> {
    const ticket = await prisma.ticket.findUnique({
      where: { channelId },
    });
    if (!ticket) {
      return { ok: false, message: "Este canal no es un ticket." };
    }
    if (ticket.status === "CLOSED") {
      return { ok: false, message: "El ticket esta cerrado." };
    }

    const existing = await prisma.application.findUnique({
      where: { ticketId: ticket.id },
    });
    if (existing) {
      return { ok: false, message: "Este ticket ya es una postulacion." };
    }

    const candidates = await prisma.ticketReason.findMany({
      where: {
        guildId: ticket.guildId,
        isApplication: true,
        enabled: true,
      },
      orderBy: { sortOrder: "asc" },
    });
    const reason = candidates.find((candidate) =>
      kind === "middleman"
        ? /middleman/i.test(candidate.label)
        : !/middleman/i.test(candidate.label),
    );
    if (!reason) {
      return {
        ok: false,
        message:
          kind === "middleman"
            ? "No hay una razon de postulacion middleman habilitada. Configurala en el dashboard."
            : "No hay una razon de postulacion staff habilitada. Configurala en el dashboard.",
      };
    }

    let number = ticket.number;
    let cycle = ticket.cycle;
    const needsRenumber = ticket.reasonId !== reason.id;

    try {
      if (needsRenumber) {
        const activeTickets = await prisma.ticket.count({
          where: {
            guildId: ticket.guildId,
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
        number = updatedReason.ticketCounter;
        cycle = updatedReason.ticketCycle;
      }

      await prisma.$transaction([
        prisma.ticket.update({
          where: { id: ticket.id },
          data: {
            reasonId: reason.id,
            reason: reason.label,
            number,
            cycle,
          },
        }),
        prisma.application.create({
          data: {
            guildId: ticket.guildId,
            ticketId: ticket.id,
            userId: ticket.openerId,
            reasonId: reason.id,
            reasonLabel: reason.label,
            answers: [] as never,
            status: "PENDING",
          },
        }),
      ]);
    } catch (err) {
      logger.error(
        { err, ticketId: ticket.id, reasonId: reason.id },
        "Fallo al convertir ticket a postulacion",
      );
      return {
        ok: false,
        message:
          "No se pudo convertir el ticket a postulacion. Reintenta; si persiste avisa al equipo.",
      };
    }

    try {
      const client = getClient();
      const guild = await client.guilds.fetch(ticket.guildId);
      const channel = await guild.channels.fetch(channelId);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        await this.start(
          guild,
          channel as TextChannel,
          {
            id: ticket.id,
            number,
            label: reason.label,
          },
          ticket.openerId,
        );
      }
    } catch (err) {
      logger.warn(
        { err, ticketId: ticket.id },
        "Ticket convertido pero no se pudo publicar el formulario",
      );
      return {
        ok: true,
        message: `Convertido a ${reason.label} #${number}, pero no se pudo publicar el formulario en el canal.`,
      };
    }

    return {
      ok: true,
      message: `Ticket convertido a postulacion (${reason.label} #${number}). Formulario enviado.`,
    };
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
          ? "Postulacion aprobada. El aviso al usuario sale al anunciar."
          : "Postulacion rechazada. El aviso al usuario sale al anunciar.",
    };
  }

  async announce(guildId: string, kind?: string): Promise<ApplicationBatchResultDTO> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    const images = resolveApplicationImageUrls(guildRow ?? {});
    const applications = await prisma.application.findMany({
      where: {
        guildId,
        status: "ACCEPTED",
        announced: false,
        ...applicationKindFilter(kind),
      },
      include: { ticket: true },
    });
    const rejected = await prisma.application.findMany({
      where: {
        guildId,
        status: "REJECTED",
        notified: false,
        ...applicationKindFilter(kind),
      },
      include: { ticket: true },
    });
    let assigned = 0;
    let dmSent = 0;
    let notified = 0;
    const acceptedMentions: string[] = [];

    if (applications.length > 0 || rejected.length > 0) {
      let guild: Guild;
      try {
        guild = await getClient().guilds.fetch(guildId);
      } catch (err) {
        logger.error(err, "No se pudo cargar el servidor para anunciar");
        return { ok: false, reason: "El bot no tiene acceso al servidor" };
      }

      for (const application of applications) {
        const claimed = await prisma.application.updateMany({
          where: {
            id: application.id,
            status: "ACCEPTED",
            announced: false,
          },
          data: { announced: true },
        });
        if (claimed.count === 0) {
          continue;
        }

        let sentOk = false;
        try {
          try {
            const member = await guild.members.fetch(application.userId);
            const roleId = applicationRoleIdFor(
              guildRow,
              application.reasonLabel,
            );
            if (roleId) {
              await member.roles.add(roleId, "Postulacion aceptada");
              assigned += 1;
            }
          } catch (roleErr) {
            logger.warn(
              {
                err: roleErr,
                applicationId: application.id,
              },
              "No se pudo asignar el rol de postulacion (jerarquia o permisos del bot)",
            );
          }

          const sent = await sendTicketAndDm({
            userId: application.userId,
            ticketChannelId: application.ticket.channelId,
            title: "Postulacion aprobada",
            description:
              "Tu postulacion fue aceptada. Bienvenido al equipo.",
            color: SUCCESS_COLOR,
            imageUrl: images.accept,
            extra: {
              title: "A chambear",
              description: "El esfuerzo es la clave. Bienvenido al staff.",
              imageUrl: images.welcome,
            },
          });
          if (sent.dm) {
            dmSent += 1;
          }
          sentOk = sent.ticket || sent.dm;
          if (sentOk) {
            acceptedMentions.push(`<@${application.userId}>`);
          }
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "Fallo el anuncio individual",
          );
        }

        if (!sentOk) {
          await prisma.application
            .update({
              where: { id: application.id },
              data: { announced: false },
            })
            .catch(() => undefined);
        }
      }

      for (const application of rejected) {
        const claimed = await prisma.application.updateMany({
          where: {
            id: application.id,
            status: "REJECTED",
            notified: false,
          },
          data: { notified: true },
        });
        if (claimed.count === 0) {
          continue;
        }

        let sentOk = false;
        try {
          const sent = await sendTicketAndDm({
            userId: application.userId,
            ticketChannelId: application.ticket.channelId,
            title: "Postulacion rechazada",
            description:
              "Esta vez no fuiste seleccionado, pero sigue intentando. Buena suerte la proxima.",
            color: EMBED_COLOR,
            imageUrl: images.reject,
          });
          if (sent.dm) {
            dmSent += 1;
          }
          sentOk = sent.ticket || sent.dm;
          if (sentOk) {
            notified += 1;
          }
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "Fallo el aviso de rechazo al anunciar",
          );
        }

        if (!sentOk) {
          await prisma.application
            .update({
              where: { id: application.id },
              data: { notified: false },
            })
            .catch(() => undefined);
        }
      }
    }

    let announced = 0;
    if (guildRow?.announcementChannelId && acceptedMentions.length > 0) {
      try {
        const guild = await getClient().guilds.fetch(guildId);
        const channel = await guild.channels.fetch(
          guildRow.announcementChannelId,
        );
        if (channel?.isTextBased()) {
          const announceEmbed = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setTitle(
              kind === "middleman"
                ? "Nuevos miembros del Middleman Department"
                : "Nuevos miembros del staff",
            )
            .setDescription(
              [
                `Se sumaron ${acceptedMentions.length} nuevo${acceptedMentions.length === 1 ? "" : "s"} miembro${acceptedMentions.length === 1 ? "" : "s"} al equipo:`,
                "",
                ...acceptedMentions,
              ].join("\n"),
            )
            .setImage(images.accept);
          const acceptedUserIds = acceptedMentions.map((mention) =>
            mention.replace(/[<@!>]/g, ""),
          );
          await channel.send({
            content: ["@everyone", ...acceptedMentions].join(" "),
            embeds: [announceEmbed],
            allowedMentions: {
              parse: ["everyone"],
              users: acceptedUserIds,
            },
          });
          announced = acceptedMentions.length;
        }
      } catch (err) {
        logger.warn(err, "No se pudo publicar el anuncio");
      }
    }

    return {
      ok: true,
      total: applications.length + rejected.length,
      assigned,
      dmSent,
      announced,
      notified,
    };
  }

  async terminate(guildId: string, kind?: string): Promise<ApplicationBatchResultDTO> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    const images = resolveApplicationImageUrls(guildRow ?? {});
    const applications = await prisma.application.findMany({
      where: {
        guildId,
        status: "REJECTED",
        notified: false,
        ...applicationKindFilter(kind),
      },
      include: { ticket: true },
    });
    let dmSent = 0;
    let notified = 0;

    if (applications.length > 0) {
      try {
        await getClient().guilds.fetch(guildId);
      } catch (err) {
        logger.error(err, "No se pudo cargar el servidor para terminar");
        return { ok: false, reason: "El bot no tiene acceso al servidor" };
      }

      for (const application of applications) {
        const claimed = await prisma.application.updateMany({
          where: {
            id: application.id,
            status: "REJECTED",
            notified: false,
          },
          data: { notified: true },
        });
        if (claimed.count === 0) {
          continue;
        }

        let sentOk = false;
        try {
          const sent = await sendTicketAndDm({
            userId: application.userId,
            ticketChannelId: application.ticket.channelId,
            title: "Postulacion rechazada",
            description:
              "Esta vez no fuiste seleccionado, pero sigue intentando. Buena suerte la proxima.",
            color: EMBED_COLOR,
            imageUrl: images.reject,
          });
          if (sent.dm) {
            dmSent += 1;
          }
          sentOk = sent.ticket || sent.dm;
          if (sentOk) {
            notified += 1;
          }
        } catch (err) {
          logger.warn(
            { err, applicationId: application.id },
            "Fallo el DM de rechazo",
          );
        }

        if (!sentOk) {
          await prisma.application
            .update({
              where: { id: application.id },
              data: { notified: false },
            })
            .catch(() => undefined);
        }
      }
    }

    return { ok: true, total: applications.length, dmSent, notified };
  }
}
