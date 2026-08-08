import { prisma, Prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Guild,
  type Message,
  type TextChannel,
  type User,
} from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { sweepExpiredNumbers } from "../../util/expiry.js";

interface SuggestionRow {
  id: string;
  guildId: string;
  authorId: string;
  authorName: string | null;
  authorAvatarUrl: string | null;
  channelId: string;
  messageId: string;
  reviewMessageId: string | null;
  title: string;
  description: string;
  status: "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  upvotes: number;
  downvotes: number;
  decidedById: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function statusLabel(status: SuggestionRow["status"]): string {
  if (status === "APPROVED") return "Aprobada";
  if (status === "REJECTED") return "Rechazada";
  if (status === "IN_REVIEW") return "En revision";
  return "Pendiente";
}

function embedColor(status: SuggestionRow["status"]): number {
  if (status === "APPROVED") return SUCCESS_COLOR;
  if (status === "REJECTED") return DANGER_COLOR;
  return EMBED_COLOR;
}

const VOTE_COOLDOWN_MS = 2000;

export class SuggestionService {
  private voteCooldowns = new Map<string, number>();

  buildCreateModal(): ModalBuilder {
    const modal = new ModalBuilder()
      .setCustomId("sugerencia-create")
      .setTitle("Nueva sugerencia");
    const title = new TextInputBuilder()
      .setCustomId("sugerencia-title")
      .setLabel("Titulo")
      .setStyle(TextInputStyle.Short)
      .setMaxLength(100)
      .setRequired(true);
    const description = new TextInputBuilder()
      .setCustomId("sugerencia-description")
      .setLabel("Descripcion")
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(2000)
      .setRequired(false);
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(title),
      new ActionRowBuilder<TextInputBuilder>().addComponents(description),
    );
    return modal;
  }

  buildEmbed(
    suggestion: SuggestionRow,
    statusOverride?: "PUBLISHED",
  ): EmbedBuilder {
    const label =
      statusOverride === "PUBLISHED"
        ? "Publicada (en votacion)"
        : statusLabel(suggestion.status);
    const embed = new EmbedBuilder()
      .setColor(embedColor(suggestion.status))
      .setAuthor({
        name: suggestion.authorName
          ? `Sugerencia de ${suggestion.authorName}`
          : "Sugerencia de la comunidad",
        iconURL: suggestion.authorAvatarUrl ?? undefined,
      })
      .setTitle(suggestion.title)
      .setDescription(suggestion.description || "(sin descripcion)")
      .addFields({ name: "Estado", value: label });
    if (statusOverride === "PUBLISHED") {
      embed.setFooter({ text: "Publicada · el staff la paso a votacion" });
    } else if (suggestion.status !== "PENDING" && suggestion.decidedAt) {
      embed.setFooter({
        text: `${statusLabel(suggestion.status)} · ${suggestion.decidedAt.toLocaleString("es")}`,
      });
    }
    return embed;
  }

  private buildRows(
    suggestion: SuggestionRow,
  ): Array<ActionRowBuilder<ButtonBuilder>> {
    const decided = suggestion.status !== "PENDING";
    const voteRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`sugerencia-vote:up:${suggestion.id}`)
        .setLabel(`A favor (${suggestion.upvotes})`)
        .setEmoji("👍")
        .setStyle(ButtonStyle.Success)
        .setDisabled(decided),
      new ButtonBuilder()
        .setCustomId(`sugerencia-vote:down:${suggestion.id}`)
        .setLabel(`En contra (${suggestion.downvotes})`)
        .setEmoji("👎")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(decided),
    );
    return [voteRow];
  }

  private async maybeDm(
    guildId: string,
    author: User,
    content: string,
  ): Promise<void> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    if (!guildRow?.suggestionDmEnabled) return;
    await author.send(content).catch(() => undefined);
  }

  private buildReviewRows(
    suggestion: SuggestionRow,
  ): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`sugerencia-review:publish:${suggestion.id}`)
        .setLabel("Publicar")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`sugerencia-review:reject:${suggestion.id}`)
        .setLabel("Rechazar")
        .setStyle(ButtonStyle.Danger),
    );
  }

  private async postToReviewChannel(
    guild: Guild,
    suggestion: SuggestionRow,
  ): Promise<void> {
    const guildRow = await prisma.guild.findUnique({
      where: { id: guild.id },
      select: { suggestionReviewChannelId: true },
    });
    if (!guildRow?.suggestionReviewChannelId) {
      return;
    }
    const channel = await getClient()
      .channels.fetch(guildRow.suggestionReviewChannelId)
      .catch(() => null);
    if (!channel?.isSendable()) {
      return;
    }
    const message = await channel
      .send({
        embeds: [this.buildEmbed(suggestion)],
        components: [this.buildReviewRows(suggestion)],
      })
      .catch(() => null);
    if (!message) {
      return;
    }
    await prisma.suggestion.update({
      where: { id: suggestion.id },
      data: { reviewMessageId: message.id },
    });
  }

  private async markReviewMessage(
    suggestion: SuggestionRow,
    status: "PUBLISHED" | "REJECTED",
    actorId: string,
  ): Promise<void> {
    if (!suggestion.reviewMessageId) {
      return;
    }
    const guildRow = await prisma.guild.findUnique({
      where: { id: suggestion.guildId },
      select: { suggestionReviewChannelId: true },
    });
    if (!guildRow?.suggestionReviewChannelId) {
      return;
    }
    const channel = await getClient()
      .channels.fetch(guildRow.suggestionReviewChannelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const message = await channel.messages
      .fetch(suggestion.reviewMessageId)
      .catch(() => null);
    if (!message || !("edit" in message)) {
      return;
    }
    const reviewed: SuggestionRow = {
      ...suggestion,
      status: status === "PUBLISHED" ? "PENDING" : "REJECTED",
      decidedById: actorId,
      decidedAt: new Date(),
    };
    await message
      .edit({
        embeds: [
          this.buildEmbed(
            reviewed,
            status === "PUBLISHED" ? "PUBLISHED" : undefined,
          ),
        ],
        components: [],
      })
      .catch(() => undefined);
  }

  async create(
    guild: Guild,
    author: User,
    title: string,
    description: string,
  ): Promise<
    | { ok: true; message: Message | null; status: "PENDING" | "IN_REVIEW" }
    | { ok: false; message: string }
  > {
    const guildRow = await prisma.guild.findUnique({
      where: { id: guild.id },
    });
    const requiresReview = guildRow?.suggestionReviewEnabled ?? false;
    const channelId = guildRow?.suggestionChannelId;
    if (!channelId) {
      return {
        ok: false,
        message:
          "No hay canal de sugerencias configurado. Un admin debe ejecutar el setup en el dashboard.",
      };
    }
    const channel = await getClient().channels.fetch(channelId).catch(() => null);
    if (!channel?.isSendable()) {
      return {
        ok: false,
        message: "El canal de sugerencias no esta disponible.",
      };
    }
    const placeholderId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const suggestion = await prisma.suggestion.create({
      data: {
        guildId: guild.id,
        authorId: author.id,
        authorName: author.displayName,
        authorAvatarUrl: author.displayAvatarURL(),
        channelId: channel.id,
        messageId: placeholderId,
        title,
        description,
        status: requiresReview ? "IN_REVIEW" : "PENDING",
      },
    });
    if (requiresReview) {
      await this.postToReviewChannel(guild, suggestion);
      await this.maybeDm(
        guild.id,
        author,
        "Tu sugerencia quedo en revision. Te avisaremos cuando se publique o se rechace.",
      );
      return { ok: true, message: null, status: "IN_REVIEW" };
    }
    const embed = this.buildEmbed(suggestion);
    const message = await channel.send({
      embeds: [embed],
      components: this.buildRows(suggestion),
    });
    await prisma.suggestion.update({
      where: { id: suggestion.id },
      data: { messageId: message.id },
    });
    return { ok: true, message, status: "PENDING" };
  }

  async publish(
    suggestionId: string,
    actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (!suggestion) {
      return { ok: false, message: "Esa sugerencia ya no existe." };
    }
    if (suggestion.status !== "IN_REVIEW") {
      return {
        ok: false,
        message: "Esta sugerencia ya esta publicada o decidida.",
      };
    }
    const channel = await getClient().channels.fetch(suggestion.channelId);
    if (!channel?.isSendable()) {
      return {
        ok: false,
        message: "El canal de sugerencias no esta disponible.",
      };
    }
    const pending: SuggestionRow = { ...suggestion, status: "PENDING" };
    const message = await channel.send({
      embeds: [this.buildEmbed(pending)],
      components: this.buildRows(pending),
    });
    await prisma.suggestion.update({
      where: { id: suggestionId },
      data: { status: "PENDING", messageId: message.id },
    });
    await this.markReviewMessage(
      { ...suggestion, status: "PENDING" },
      "PUBLISHED",
      actorId,
    );

    await prisma.auditLog
      .create({
        data: {
          guildId: suggestion.guildId,
          actorId,
          action: "SUGGESTION_PUBLISHED",
          targetType: "SUGGESTION",
          targetId: suggestion.id,
          details: {
            title: suggestion.title,
            authorId: suggestion.authorId,
            authorName: suggestion.authorName,
          },
        },
      })
      .catch(() => undefined);

    const author = await getClient()
      .users.fetch(suggestion.authorId)
      .catch(() => null);
    if (author) {
      await this.maybeDm(
        suggestion.guildId,
        author,
        `Tu sugerencia "${suggestion.title}" fue publicada en el canal de sugerencias.`,
      );
    }

    return { ok: true, message: `Sugerencia publicada: "${suggestion.title}".` };
  }

  private async fetchMessage(
    suggestion: SuggestionRow,
  ): Promise<Message | null> {
    const channel = await getClient().channels.fetch(suggestion.channelId);
    if (!channel?.isTextBased()) return null;
    return channel.messages.fetch(suggestion.messageId).catch(() => null);
  }

  async refreshEmbed(suggestion: SuggestionRow): Promise<void> {
    const message = await this.fetchMessage(suggestion);
    if (!message) return;
    await message.edit({
      embeds: [this.buildEmbed(suggestion)],
      components: this.buildRows(suggestion),
    });
  }

  async vote(
    suggestionId: string,
    userId: string,
    value: "UP" | "DOWN",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (!suggestion) {
      return { ok: false, message: "Esa sugerencia ya no existe." };
    }
    if (suggestion.status !== "PENDING") {
      if (suggestion.status === "IN_REVIEW") {
        return {
          ok: false,
          message: "Esta sugerencia aun no fue publicada.",
        };
      }
      return { ok: false, message: "Esa sugerencia ya fue decidida." };
    }
    if (suggestion.authorId === userId) {
      return { ok: false, message: "No puedes votar tu propia sugerencia." };
    }

    const cooldownKey = `${userId}:${suggestionId}`;
    const lastVote = this.voteCooldowns.get(cooldownKey) ?? 0;
    if (Date.now() - lastVote < VOTE_COOLDOWN_MS) {
      return {
        ok: false,
        message: "Espera un segundo entre votos para evitar spam.",
      };
    }
    this.voteCooldowns.set(cooldownKey, Date.now());
    sweepExpiredNumbers(this.voteCooldowns, VOTE_COOLDOWN_MS);

    const existing = await prisma.suggestionVote.findUnique({
      where: { suggestionId_userId: { suggestionId, userId } },
    });

    if (existing && existing.value === value) {
      await prisma.$transaction([
        prisma.suggestionVote.delete({ where: { id: existing.id } }),
        prisma.suggestion.update({
          where: { id: suggestionId },
          data: {
            [existing.value === "UP" ? "upvotes" : "downvotes"]: {
              decrement: 1,
            },
          },
        }),
      ]);
    } else if (existing) {
      await prisma.$transaction([
        prisma.suggestionVote.update({
          where: { id: existing.id },
          data: { value },
        }),
        prisma.suggestion.update({
          where: { id: suggestionId },
          data: {
            upvotes: { increment: value === "UP" ? 1 : -1 },
            downvotes: { increment: value === "DOWN" ? 1 : -1 },
          },
        }),
      ]);
    } else {
      try {
        await prisma.$transaction([
          prisma.suggestionVote.create({
            data: { suggestionId, userId, value },
          }),
          prisma.suggestion.update({
            where: { id: suggestionId },
            data: {
              [value === "UP" ? "upvotes" : "downvotes"]: {
                increment: 1,
              },
            },
          }),
        ]);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          const conflict = await prisma.suggestionVote.findUnique({
            where: { suggestionId_userId: { suggestionId, userId } },
          });
          if (conflict) {
            await prisma.$transaction([
              prisma.suggestionVote.delete({ where: { id: conflict.id } }),
              prisma.suggestion.update({
                where: { id: suggestionId },
                data: {
                  [conflict.value === "UP" ? "upvotes" : "downvotes"]: {
                    decrement: 1,
                  },
                },
              }),
            ]);
          }
        } else {
          throw err;
        }
      }
    }

    const updated = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (updated) {
      await this.refreshEmbed(updated);
    }
    return { ok: true, message: "Voto registrado." };
  }

  async decide(
    suggestionId: string,
    actorId: string,
    decision: "approve" | "reject",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });
    if (!suggestion) {
      return { ok: false, message: "Esa sugerencia ya no existe." };
    }
    if (suggestion.status === "IN_REVIEW") {
      if (decision === "approve") {
        return this.publish(suggestionId, actorId);
      }
      await prisma.suggestion.update({
        where: { id: suggestionId },
        data: {
          status: "REJECTED",
          decidedById: actorId,
          decidedAt: new Date(),
        },
      });
      await prisma.auditLog
        .create({
          data: {
            guildId: suggestion.guildId,
            actorId,
            action: "SUGGESTION_REJECTED",
            targetType: "SUGGESTION",
            targetId: suggestion.id,
            details: {
              title: suggestion.title,
              authorId: suggestion.authorId,
              authorName: suggestion.authorName,
            },
          },
        })
        .catch(() => undefined);
      await this.markReviewMessage(suggestion, "REJECTED", actorId);
      const author = await getClient()
        .users.fetch(suggestion.authorId)
        .catch(() => null);
      if (author) {
        await this.maybeDm(
          suggestion.guildId,
          author,
          `Tu sugerencia "${suggestion.title}" fue rechazada.`,
        );
      }
      return {
        ok: true,
        message: `Sugerencia rechazada: "${suggestion.title}".`,
      };
    }
    if (suggestion.status !== "PENDING") {
      return { ok: false, message: "Esa sugerencia ya fue decidida." };
    }
    const status = decision === "approve" ? "APPROVED" : "REJECTED";
    const updated = await prisma.suggestion.update({
      where: { id: suggestionId },
      data: { status, decidedById: actorId, decidedAt: new Date() },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: suggestion.guildId,
          actorId,
          action:
            decision === "approve"
              ? "SUGGESTION_APPROVED"
              : "SUGGESTION_REJECTED",
          targetType: "SUGGESTION",
          targetId: suggestion.id,
          details: {
            title: suggestion.title,
            authorId: suggestion.authorId,
            authorName: suggestion.authorName,
          },
        },
      })
      .catch(() => undefined);

    await this.refreshEmbed(updated);

    const author = await getClient()
      .users.fetch(suggestion.authorId)
      .catch(() => null);
    if (author) {
      await this.maybeDm(
        suggestion.guildId,
        author,
        `Tu sugerencia "${suggestion.title}" fue ${decision === "approve" ? "aprobada" : "rechazada"}.`,
      );
    }

    return {
      ok: true,
      message: `Sugerencia ${decision === "approve" ? "aprobada" : "rechazada"}: "${suggestion.title}".`,
    };
  }

  async decideLatestForAuthor(
    guildId: string,
    authorId: string,
    actorId: string,
    decision: "approve" | "reject",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findFirst({
      where: {
        guildId,
        authorId,
        status: { in: ["PENDING", "IN_REVIEW"] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!suggestion) {
      return {
        ok: false,
        message: "Ese usuario no tiene sugerencias pendientes o en revision.",
      };
    }
    return this.decide(suggestion.id, actorId, decision);
  }

  async decideByMessage(
    messageId: string,
    actorId: string,
    decision: "approve" | "reject",
  ): Promise<{ ok: boolean; message: string }> {
    const suggestion = await prisma.suggestion.findFirst({
      where: {
        OR: [{ messageId }, { reviewMessageId: messageId }],
      },
    });
    if (!suggestion) {
      return { ok: false, message: "Ese mensaje no es una sugerencia." };
    }
    return this.decide(suggestion.id, actorId, decision);
  }

  async listForAuthor(
    guildId: string,
    authorId: string,
    page: number,
    pageSize = 5,
  ): Promise<{ items: SuggestionRow[]; total: number; page: number }> {
    const [items, total] = await Promise.all([
      prisma.suggestion.findMany({
        where: { guildId, authorId },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.suggestion.count({ where: { guildId, authorId } }),
    ]);
    return { items, total, page };
  }
}
