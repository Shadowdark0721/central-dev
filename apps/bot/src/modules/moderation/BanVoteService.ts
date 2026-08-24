import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type Guild,
  type GuildMember,
  type Message,
  type TextBasedChannel,
} from "discord.js";
import { Prisma, prisma } from "@central-dev/db";
import { ModerationService } from "./ModerationService.js";
import { canJudgeBanVote } from "../../util/admin.js";
import { sweepExpiredNumbers } from "../../util/expiry.js";

const VOTE_COOLDOWN_MS = 2000;
const EMBED_COLOR = 0x8b0000;

type BanVoteRow = NonNullable<
  Awaited<ReturnType<typeof prisma.banVote.findUnique>>
>;
type BanVoteStatus = BanVoteRow["status"];

function progressBar(current: number, total: number, width = 14): string {
  const ratio = total > 0 ? current / total : 0;
  const filled = Math.min(width, Math.max(0, Math.round(ratio * width)));
  return `${"=".repeat(filled)}${"-".repeat(width - filled)} ${current}/${total}`;
}

function statusLabel(status: BanVoteStatus): string {
  if (status === "ACTIVE") return "En votacion";
  if (status === "PASSED") return "Aprobada por votos";
  if (status === "JUDGE_BANNED") return "Baneado por juez";
  return "Cancelada";
}

export class BanVoteService {
  private readonly voteCooldowns = new Map<string, number>();

  constructor(private readonly moderation: ModerationService) {}

  async loadJudges(
    guildId: string,
  ): Promise<{ roleIds: string[]; userIds: string[] }> {
    const [roles, users] = await Promise.all([
      prisma.banVoteJudgeRole.findMany({ where: { guildId } }),
      prisma.banVoteJudgeUser.findMany({ where: { guildId } }),
    ]);
    return {
      roleIds: roles.map((row) => row.roleId),
      userIds: users.map((row) => row.userId),
    };
  }

  buildEmbed(
    vote: BanVoteRow,
    judges: { roleIds: string[]; userIds: string[] },
  ): EmbedBuilder {
    const mentions = [
      ...judges.roleIds.map((roleId) => `<@&${roleId}>`),
      ...judges.userIds.map((userId) => `<@${userId}>`),
    ];
    const judgesText =
      mentions.length > 0 ? mentions.join(" ") : "Sin jueces configurados";
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Votacion para banear")
      .setAuthor({
        name: vote.targetUserName ?? "Usuario objetivo",
        iconURL: vote.targetAvatarUrl ?? undefined,
      })
      .setDescription(
        [
          `Objetivo: <@${vote.targetUserId}>`,
          vote.reason ? `Motivo: ${vote.reason}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
      )
      .addFields(
        {
          name: "Votos a favor",
          value: progressBar(vote.forVotes, vote.requiredVotes),
          inline: false,
        },
        {
          name: "Jueces (ban directo)",
          value: judgesText,
          inline: false,
        },
        {
          name: "Estado",
          value: statusLabel(vote.status),
          inline: true,
        },
        {
          name: "Iniciado por",
          value: `<@${vote.createdById}>`,
          inline: true,
        },
      );
    if (vote.targetAvatarUrl) {
      embed.setThumbnail(vote.targetAvatarUrl);
    }
    if (vote.status !== "ACTIVE") {
      embed.setFooter({ text: statusLabel(vote.status) });
    }
    return embed;
  }

  private buildRows(vote: BanVoteRow): ActionRowBuilder<ButtonBuilder>[] {
    const closed = vote.status !== "ACTIVE";
    const voteRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`ban-vote:for:${vote.id}`)
        .setLabel(`A favor (${vote.forVotes}/${vote.requiredVotes})`)
        .setStyle(ButtonStyle.Danger)
        .setDisabled(closed),
      new ButtonBuilder()
        .setCustomId(`ban-vote:judge:${vote.id}`)
        .setLabel("Ban directo (juez)")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(closed),
    );
    return [voteRow];
  }

  private async fetchMessage(vote: BanVoteRow): Promise<Message | null> {
    if (!vote.channelId || !vote.messageId) {
      return null;
    }
    try {
      const client = (await import("../../clientStore.js")).getClient();
      const discordGuild = await client.guilds.fetch(vote.guildId);
      const textChannel = await discordGuild.channels.fetch(vote.channelId);
      if (!textChannel?.isTextBased()) {
        return null;
      }
      return textChannel.messages.fetch(vote.messageId);
    } catch {
      return null;
    }
  }

  async refreshEmbed(vote: BanVoteRow): Promise<void> {
    const message = await this.fetchMessage(vote);
    if (!message) {
      return;
    }
    const judges = await this.loadJudges(vote.guildId);
    await message.edit({
      embeds: [this.buildEmbed(vote, judges)],
      components: this.buildRows(vote),
    });
  }

  async create(
    guild: Guild,
    actor: GuildMember,
    targetUserId: string,
    requiredVotes: number,
    reason: string | null,
    channel: TextBasedChannel,
  ): Promise<{ ok: boolean; message: string }> {
    const config = await prisma.guild.findUnique({ where: { id: guild.id } });
    if (!config?.banVoteEnabled) {
      return {
        ok: false,
        message: "El voto-ban esta desactivado en este servidor.",
      };
    }
    if (config.banVoteChannelId && config.banVoteChannelId !== channel.id) {
      return {
        ok: false,
        message: `Las votaciones solo se publican en <#${config.banVoteChannelId}>.`,
      };
    }

    const existing = await prisma.banVote.findFirst({
      where: {
        guildId: guild.id,
        targetUserId,
        status: "ACTIVE",
      },
    });
    if (existing) {
      return {
        ok: false,
        message: "Ya hay una votacion activa contra ese usuario.",
      };
    }

    const validation = await this.moderation.validateTarget(guild, targetUserId);
    if (!validation.ok || !validation.target) {
      return {
        ok: false,
        message: validation.message ?? "No se puede votar ban contra ese usuario.",
      };
    }

    const hierarchy = this.moderation.canTarget(actor, validation.target);
    if (!hierarchy.ok) {
      return {
        ok: false,
        message: hierarchy.message ?? "No puedes iniciar votacion contra ese usuario.",
      };
    }

    const targetMember = validation.target;
    const judges = await this.loadJudges(guild.id);
    const draft = await prisma.banVote.create({
      data: {
        guildId: guild.id,
        targetUserId,
        targetUserName:
          targetMember.displayName ?? targetMember.user.username ?? null,
        targetAvatarUrl: targetMember.user.displayAvatarURL({ size: 128 }),
        requiredVotes,
        reason: reason?.trim() || null,
        createdById: actor.id,
        channelId: channel.id,
      },
    });

    if (!channel.isSendable()) {
      return {
        ok: false,
        message: "Este canal no permite publicar votaciones.",
      };
    }

    const sent = await channel.send({
      embeds: [this.buildEmbed(draft, judges)],
      components: this.buildRows(draft),
    });

    const vote = await prisma.banVote.update({
      where: { id: draft.id },
      data: { messageId: sent.id },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: actor.id,
          action: "BAN_VOTE_STARTED",
          targetType: "USER",
          targetId: targetUserId,
          details: { banVoteId: vote.id, requiredVotes },
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Votacion publicada: ${sent.url}`,
    };
  }

  async castVote(
    banVoteId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const vote = await prisma.banVote.findUnique({ where: { id: banVoteId } });
    if (!vote) {
      return { ok: false, message: "Esa votacion ya no existe." };
    }
    if (vote.status !== "ACTIVE") {
      return { ok: false, message: "Esa votacion ya fue cerrada." };
    }
    if (vote.targetUserId === userId) {
      return { ok: false, message: "No puedes votar en tu propia votacion de ban." };
    }

    const cooldownKey = `${userId}:${banVoteId}`;
    const lastVote = this.voteCooldowns.get(cooldownKey) ?? 0;
    if (Date.now() - lastVote < VOTE_COOLDOWN_MS) {
      return {
        ok: false,
        message: "Espera un segundo entre votos para evitar spam.",
      };
    }
    this.voteCooldowns.set(cooldownKey, Date.now());
    sweepExpiredNumbers(this.voteCooldowns, VOTE_COOLDOWN_MS);

    const existing = await prisma.banVoteBallot.findUnique({
      where: { banVoteId_userId: { banVoteId, userId } },
    });
    if (existing) {
      return { ok: false, message: "Ya votaste a favor en esta votacion." };
    }

    let updated: BanVoteRow;
    try {
      updated = await prisma.$transaction(async (tx) => {
        await tx.banVoteBallot.create({
          data: { banVoteId, userId },
        });
        return tx.banVote.update({
          where: { id: banVoteId },
          data: { forVotes: { increment: 1 } },
        });
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return { ok: false, message: "Ya votaste a favor en esta votacion." };
      }
      throw err;
    }

    if (updated.forVotes >= updated.requiredVotes) {
      const result = await this.finalizeBan(updated, "PASSED");
      return result;
    }

    await this.refreshEmbed(updated);
    return { ok: true, message: "Voto registrado." };
  }

  async judgeBan(
    banVoteId: string,
    judge: GuildMember,
  ): Promise<{ ok: boolean; message: string }> {
    const vote = await prisma.banVote.findUnique({ where: { id: banVoteId } });
    if (!vote) {
      return { ok: false, message: "Esa votacion ya no existe." };
    }
    if (vote.status !== "ACTIVE") {
      return { ok: false, message: "Esa votacion ya fue cerrada." };
    }

    if (!(await canJudgeBanVote(judge))) {
      return {
        ok: false,
        message: "Solo los jueces configurados pueden banear directamente.",
      };
    }

    const closed = await prisma.banVote.update({
      where: { id: banVoteId },
      data: {
        status: "JUDGE_BANNED",
        judgeBannedById: judge.id,
        closedAt: new Date(),
      },
    });

    return this.executeBan(closed, judge, "judge");
  }

  async cancel(
    guildId: string,
    banVoteId: string,
    actorId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const vote = await prisma.banVote.findFirst({
      where: { id: banVoteId, guildId },
    });
    if (!vote) {
      return { ok: false, message: "Votacion no encontrada." };
    }
    if (vote.status !== "ACTIVE") {
      return { ok: false, message: "Esa votacion ya fue cerrada." };
    }

    const updated = await prisma.banVote.update({
      where: { id: banVoteId },
      data: { status: "CANCELLED", closedAt: new Date() },
    });
    await this.refreshEmbed(updated);

    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "BAN_VOTE_CANCELLED",
          targetType: "USER",
          targetId: vote.targetUserId,
          details: { banVoteId },
        },
      })
      .catch(() => undefined);

    return { ok: true, message: "Votacion cancelada." };
  }

  async listActive(guildId: string, limit = 20): Promise<BanVoteRow[]> {
    return prisma.banVote.findMany({
      where: { guildId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

  private async finalizeBan(
    vote: BanVoteRow,
    status: "PASSED" | "JUDGE_BANNED",
  ): Promise<{ ok: boolean; message: string }> {
    const closed = await prisma.banVote.update({
      where: { id: vote.id },
      data: { status, closedAt: new Date() },
    });

    const client = (await import("../../clientStore.js")).getClient();
    const guild = await client.guilds.fetch(closed.guildId);
    const actorMember = await guild.members
      .fetch(closed.createdById)
      .catch(() => null);
    if (!actorMember) {
      await this.refreshEmbed(closed);
      return {
        ok: true,
        message: "Votacion alcanzo el umbral pero no se pudo ejecutar el ban (iniciador ausente).",
      };
    }

    return this.executeBan(closed, actorMember, "vote");
  }

  private async executeBan(
    vote: BanVoteRow,
    actor: GuildMember,
    via: "vote" | "judge",
  ): Promise<{ ok: boolean; message: string }> {
    const reason =
      vote.reason?.trim() ||
      (via === "judge"
        ? "Ban directo por juez (voto-ban)"
        : "Ban aprobado por votacion comunitaria");

    const banResult = await this.moderation.ban(
      actor.guild,
      actor,
      vote.targetUserId,
      reason,
    );

    await this.refreshEmbed(vote);

    await prisma.auditLog
      .create({
        data: {
          guildId: vote.guildId,
          actorId: actor.id,
          action: via === "judge" ? "BAN_VOTE_JUDGE" : "BAN_VOTE_PASSED",
          targetType: "USER",
          targetId: vote.targetUserId,
          details: { banVoteId: vote.id, banOk: banResult.ok },
        },
      })
      .catch(() => undefined);

    if (!banResult.ok) {
      return {
        ok: false,
        message: `Votacion cerrada pero el ban fallo: ${banResult.message}`,
      };
    }

    return {
      ok: true,
      message:
        via === "judge"
          ? `Juez aprobo el ban. ${banResult.message}`
          : `Umbral alcanzado. ${banResult.message}`,
    };
  }
}
