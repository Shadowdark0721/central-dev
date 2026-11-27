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
  type Message,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type TextChannel,
} from "discord.js";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  resolveModerationRateLimits,
  SUCCESS_COLOR,
} from "@central-dev/shared";
import { RateLimiterService } from "./RateLimiterService.js";
import { tempBanService } from "./TempBanService.js";
import {
  canAccessDashboardWrites,
  canModerateBan,
  canModerateKick,
  canModerateMute,
  canModerateWarn,
  isGuildAdmin,
  isOwnerUser,
} from "../../util/admin.js";
import { logger } from "../../logger.js";
import { formatDuration, parseDurationMinutes } from "../../util/duration.js";

export type ModerationAction = "ban" | "kick" | "mute" | "warn";

const ACTION_LABEL: Record<ModerationAction, string> = {
  ban: "baneado",
  kick: "expulsado",
  mute: "silenciado",
  warn: "advertido",
};

const MAX_TIMEOUT_MINUTES = 60 * 24 * 28;
const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_PURGE_SCAN = 1000;

export class ModerationService {
  private rateLimiter = new RateLimiterService();

  private async loadConfig(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  async canRun(member: GuildMember, action: ModerationAction): Promise<boolean> {
    if (action === "ban") return canModerateBan(member);
    if (action === "kick") return canModerateKick(member);
    if (action === "mute") return canModerateMute(member);
    return canModerateWarn(member);
  }

  async validateTarget(
    guild: Guild,
    targetId: string,
  ): Promise<{ ok: boolean; message?: string; target?: GuildMember }> {
    if (isOwnerUser(targetId)) {
      return { ok: false, message: "No puedes moderar al dueno del bot." };
    }
    if (targetId === guild.members.me?.id) {
      return { ok: false, message: "No puedes moderar al bot." };
    }
    const target = await guild.members.fetch(targetId).catch(() => null);
    if (!target) {
      return { ok: false, message: "No encontre a ese miembro en el servidor." };
    }
    if (target.user.bot) {
      return { ok: false, message: "No puedes moderar bots." };
    }
    return { ok: true, target };
  }

  canTarget(
    actor: GuildMember,
    target: GuildMember,
  ): { ok: boolean; message?: string } {
    if (isOwnerUser(actor.id)) {
      return { ok: true };
    }
    if (target.roles.highest.position >= actor.roles.highest.position) {
      return {
        ok: false,
        message:
          "No puedes moderar a alguien con un rol igual o superior al tuyo.",
      };
    }
    return { ok: true };
  }

  private async checkRateLimit(
    guildId: string,
    actorId: string,
    action: ModerationAction,
  ): Promise<{ ok: boolean; message?: string }> {
    const config = await this.loadConfig(guildId);
    const limits = resolveModerationRateLimits(config.moderationRateLimits);
    const result = this.rateLimiter.try(
      `${guildId}:${actorId}:${action}`,
      limits[action],
    );
    if (!result.ok) {
      return {
        ok: false,
        message: `Espera ${result.retryInSeconds}s antes de otra ${action} (limite de ${limits[action]} por minuto).`,
      };
    }
    return { ok: true };
  }

  private async logAction(
    guild: Guild,
    action: string,
    actorId: string,
    target: GuildMember,
    reason: string,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    const config = await this.loadConfig(guild.id);
    if (config.moderationLogChannelId) {
      const channel = await guild.channels
        .fetch(config.moderationLogChannelId)
        .catch(() => null);
      if (channel?.isTextBased()) {
        const embed = new EmbedBuilder()
          .setColor(
            action === "MOD_BAN" ||
              action === "MOD_KICK" ||
              action === "MOD_MUTE"
              ? DANGER_COLOR
              : EMBED_COLOR,
          )
          .setTitle(
            action.replace("MOD_", "").replace("_", " ").toLowerCase(),
          )
          .addFields(
            { name: "Usuario", value: `<@${target.id}>`, inline: true },
            { name: "Moderador", value: `<@${actorId}>`, inline: true },
            { name: "Razon", value: reason || "(sin razon)" },
          );
        await channel.send({ embeds: [embed] }).catch(() => undefined);
      }
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action,
          targetType: "USER",
          targetId: target.id,
          details: { reason, ...extra },
        },
      })
      .catch(() => undefined);
  }

  private async maybeDm(
    guild: Guild,
    target: GuildMember,
    content: string,
  ): Promise<void> {
    const config = await this.loadConfig(guild.id);
    if (!config.moderationDmEnabled) return;
    await target.send(content).catch(() => undefined);
  }

  async ban(
    guild: Guild,
    actor: GuildMember,
    targetId: string,
    reason: string,
    deleteDays = 0,
    durationMinutes: number | null = null,
    notify = true,
  ): Promise<{ ok: boolean; message: string }> {
    const validation = await this.validateTarget(guild, targetId);
    if (!validation.ok || !validation.target) {
      return { ok: false, message: validation.message ?? "No se pudo banear." };
    }
    const hierarchy = this.canTarget(actor, validation.target);
    if (!hierarchy.ok) {
      return {
        ok: false,
        message: hierarchy.message ?? "No puedes moderar a ese usuario.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "ban");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    const cleanReason = reason || "Sin razon";
    const minutes =
      durationMinutes && durationMinutes > 0
        ? Math.min(durationMinutes, 525_600)
        : null;
    const expiresAt = minutes ? new Date(Date.now() + minutes * 60_000) : null;
    if (notify) {
      await this.maybeDm(
        guild,
        validation.target,
        minutes
          ? `Fuiste baneado de ${guild.name} por ${formatDuration(minutes)}. Razon: ${cleanReason}`
          : `Fuiste baneado de ${guild.name}. Razon: ${cleanReason}`,
      );
    }
    try {
      await guild.bans.create(validation.target.id, {
        reason: cleanReason,
        deleteMessageSeconds: deleteDays > 0 ? deleteDays * 86400 : undefined,
      });
    } catch {
      return {
        ok: false,
        message:
          "No pude banear. Verifica que el bot tenga permiso de Banear miembros y que su rol este arriba del objetivo.",
      };
    }
    await this.logAction(guild, "MOD_BAN", actor.id, validation.target, cleanReason, {
      deleteDays,
      durationMinutes: minutes,
      expiresAt: expiresAt?.toISOString() ?? null,
      notified: notify,
    });
    if (minutes && expiresAt) {
      tempBanService.schedule({
        guildId: guild.id,
        userId: validation.target.id,
        actorId: actor.id,
        reason: cleanReason,
        expiresAt: expiresAt.getTime(),
        createdAt: Date.now(),
      });
      return {
        ok: true,
        message: `<@${validation.target.id}> fue baneado por ${formatDuration(minutes)}. Se desbanea solo <t:${Math.floor(expiresAt.getTime() / 1000)}:R>.`,
      };
    }
    return {
      ok: true,
      message: `<@${validation.target.id}> fue baneado.`,
    };
  }

  async kick(
    guild: Guild,
    actor: GuildMember,
    targetId: string,
    reason: string,
  ): Promise<{ ok: boolean; message: string }> {
    const validation = await this.validateTarget(guild, targetId);
    if (!validation.ok || !validation.target) {
      return { ok: false, message: validation.message ?? "No se pudo expulsar." };
    }
    const hierarchy = this.canTarget(actor, validation.target);
    if (!hierarchy.ok) {
      return {
        ok: false,
        message: hierarchy.message ?? "No puedes moderar a ese usuario.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "kick");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    const cleanReason = reason || "Sin razon";
    await validation.target.kick(cleanReason);
    await this.maybeDm(
      guild,
      validation.target,
      `Fuiste expulsado de ${guild.name}. Razon: ${cleanReason}`,
    );
    await this.logAction(guild, "MOD_KICK", actor.id, validation.target, cleanReason);
    return {
      ok: true,
      message: `<@${validation.target.id}> fue expulsado.`,
    };
  }

  async mute(
    guild: Guild,
    actor: GuildMember,
    targetId: string,
    durationMinutes: number,
    reason: string,
    notify = true,
  ): Promise<{ ok: boolean; message: string }> {
    const validation = await this.validateTarget(guild, targetId);
    if (!validation.ok || !validation.target) {
      return { ok: false, message: validation.message ?? "No se pudo silenciar." };
    }
    const hierarchy = this.canTarget(actor, validation.target);
    if (!hierarchy.ok) {
      return {
        ok: false,
        message: hierarchy.message ?? "No puedes moderar a ese usuario.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "mute");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    const cleanReason = reason || "Sin razon";
    const minutes = Math.max(
      1,
      Math.min(durationMinutes || 60, MAX_TIMEOUT_MINUTES),
    );
    await validation.target.timeout(minutes * 60_000, cleanReason);
    if (notify) {
      await this.maybeDm(
        guild,
        validation.target,
        `Fuiste silenciado en ${guild.name} por ${formatDuration(minutes)}. Razon: ${cleanReason}`,
      );
    }
    await this.logAction(guild, "MOD_MUTE", actor.id, validation.target, cleanReason, {
      durationMinutes: minutes,
      notified: notify,
    });
    return {
      ok: true,
      message: `<@${validation.target.id}> fue silenciado por ${formatDuration(minutes)}.`,
    };
  }

  async unmute(
    guild: Guild,
    actor: GuildMember,
    targetId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const target = await guild.members.fetch(targetId).catch(() => null);
    if (!target) {
      return { ok: false, message: "No encontre a ese miembro en el servidor." };
    }
    if (!target.communicationDisabledUntil) {
      return { ok: false, message: "Ese usuario no esta silenciado." };
    }
    await target.timeout(null, `Unmute por ${actor.displayName}`);
    await this.logAction(guild, "MOD_UNMUTE", actor.id, target, "Sin razon");
    return { ok: true, message: `<@${target.id}> ya no esta silenciado.` };
  }

  async muteMany(
    guild: Guild,
    actor: GuildMember,
    targetIds: string[],
    durationMinutes: number,
    reason: string,
    notify = true,
  ): Promise<{ ok: boolean; message: string }> {
    if (!(await this.canRun(actor, "mute"))) {
      return {
        ok: false,
        message: "Necesitas el rol de mute (dashboard) para silenciar.",
      };
    }
    const unique = [...new Set(targetIds.filter(Boolean))];
    if (unique.length === 0) {
      return { ok: false, message: "No indicaste usuarios para silenciar." };
    }
    if (unique.length > 10) {
      return {
        ok: false,
        message: "Maximo 10 usuarios por comando.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "mute");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    const cleanReason = reason || "Sin razon";
    const minutes = Math.max(
      1,
      Math.min(durationMinutes || 60, MAX_TIMEOUT_MINUTES),
    );
    const lines: string[] = [];
    let okCount = 0;
    for (const targetId of unique) {
      const validation = await this.validateTarget(guild, targetId);
      if (!validation.ok || !validation.target) {
        lines.push(`<@${targetId}>: ${validation.message ?? "Error"}`);
        continue;
      }
      const hierarchy = this.canTarget(actor, validation.target);
      if (!hierarchy.ok) {
        lines.push(
          `<@${targetId}>: ${hierarchy.message ?? "No puedes moderar a ese usuario."}`,
        );
        continue;
      }
      try {
        await validation.target.timeout(minutes * 60_000, cleanReason);
        if (notify) {
          await this.maybeDm(
            guild,
            validation.target,
            `Fuiste silenciado en ${guild.name} por ${formatDuration(minutes)}. Razon: ${cleanReason}`,
          );
        }
        await this.logAction(
          guild,
          "MOD_MUTE",
          actor.id,
          validation.target,
          cleanReason,
          { durationMinutes: minutes, batch: true, notified: notify },
        );
        lines.push(`<@${targetId}>: silenciado`);
        okCount++;
      } catch {
        lines.push(`<@${targetId}>: no se pudo aplicar el timeout`);
      }
    }
    if (okCount === 0) {
      return {
        ok: false,
        message: `No se silencio a nadie.\n${lines.join("\n")}`,
      };
    }
    return {
      ok: true,
      message: `Silenciados ${okCount}/${unique.length} por ${formatDuration(minutes)}.\n${lines.join("\n")}`,
    };
  }

  async muteGlobal(
    guild: Guild,
    actor: GuildMember,
    durationMinutes: number,
    reason: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (!(await this.canRun(actor, "mute"))) {
      return {
        ok: false,
        message: "Necesitas el rol de mute (dashboard) para silenciar.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "mute");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    await guild.members.fetch({ limit: 1000 }).catch(() => undefined);
    const cleanReason = reason || "Sin razon";
    const minutes = Math.max(
      1,
      Math.min(durationMinutes || 60, MAX_TIMEOUT_MINUTES),
    );
    let muted = 0;
    let skipped = 0;
    let failed = 0;
    for (const member of guild.members.cache.values()) {
      if (member.user.bot) {
        skipped++;
        continue;
      }
      if (member.id === actor.id) {
        skipped++;
        continue;
      }
      if (isOwnerUser(member.id)) {
        skipped++;
        continue;
      }
      if (member.id === guild.members.me?.id) {
        skipped++;
        continue;
      }
      const hierarchy = this.canTarget(actor, member);
      if (!hierarchy.ok) {
        skipped++;
        continue;
      }
      try {
        await member.timeout(minutes * 60_000, cleanReason);
        muted++;
      } catch {
        failed++;
      }
    }
    const config = await this.loadConfig(guild.id);
    if (config.moderationLogChannelId) {
      const channel = await guild.channels
        .fetch(config.moderationLogChannelId)
        .catch(() => null);
      if (channel?.isTextBased()) {
        const embed = new EmbedBuilder()
          .setColor(DANGER_COLOR)
          .setTitle("mute global")
          .addFields(
            { name: "Moderador", value: `<@${actor.id}>`, inline: true },
            { name: "Duracion", value: formatDuration(minutes), inline: true },
            { name: "Silenciados", value: String(muted), inline: true },
            { name: "Omitidos", value: String(skipped), inline: true },
            { name: "Fallidos", value: String(failed), inline: true },
            { name: "Razon", value: cleanReason },
          );
        await channel.send({ embeds: [embed] }).catch(() => undefined);
      }
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: actor.id,
          action: "MOD_MUTE_GLOBAL",
          targetType: "GUILD",
          targetId: guild.id,
          details: {
            reason: cleanReason,
            durationMinutes: minutes,
            muted,
            skipped,
            failed,
          },
        },
      })
      .catch(() => undefined);
    return {
      ok: muted > 0,
      message: `Mute global: ${muted} silenciados, ${skipped} omitidos, ${failed} fallidos (${formatDuration(minutes)}).`,
    };
  }

  async warn(
    guild: Guild,
    actor: GuildMember,
    targetId: string,
    reason: string,
  ): Promise<{ ok: boolean; message: string; warnId?: string; warnCount?: number }> {
    const validation = await this.validateTarget(guild, targetId);
    if (!validation.ok || !validation.target) {
      return { ok: false, message: validation.message ?? "No se pudo advertir." };
    }
    const hierarchy = this.canTarget(actor, validation.target);
    if (!hierarchy.ok) {
      return {
        ok: false,
        message: hierarchy.message ?? "No puedes moderar a ese usuario.",
      };
    }
    const limited = await this.checkRateLimit(guild.id, actor.id, "warn");
    if (!limited.ok) {
      return { ok: false, message: limited.message ?? "Rate limit." };
    }
    const cleanReason = reason || "Sin razon";
    const warn = await prisma.warn.create({
      data: {
        guildId: guild.id,
        userId: validation.target.id,
        moderatorId: actor.id,
        reason: cleanReason,
      },
    });
    const warnCount = await prisma.warn.count({
      where: {
        guildId: guild.id,
        userId: validation.target.id,
        revokedAt: null,
      },
    });
    await this.maybeDm(
      guild,
      validation.target,
      `Recibiste una advertencia en ${guild.name}. Razon: ${cleanReason}`,
    );
    await this.logAction(guild, "MOD_WARN", actor.id, validation.target, cleanReason);

    await this.checkAutoActions(guild, validation.target);
    return {
      ok: true,
      message: `<@${validation.target.id}> fue advertido (id ${warn.id}).`,
      warnId: warn.id,
      warnCount,
    };
  }

  buildWarnEmbed(opts: {
    guildName: string;
    targetId: string;
    actorId: string;
    reason: string;
    warnId: string;
    warnCount: number;
  }): EmbedBuilder {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Advertencia aplicada")
      .setDescription(
        `<@${opts.targetId}> recibio una advertencia en **${opts.guildName}**.`,
      )
      .addFields(
        { name: "Sancionado", value: `<@${opts.targetId}>`, inline: true },
        { name: "Moderador", value: `<@${opts.actorId}>`, inline: true },
        { name: "Razon", value: opts.reason || "(sin razon)" },
        {
          name: "Advertencias totales",
          value: `${opts.warnCount}`,
          inline: true,
        },
        { name: "ID de sancion", value: opts.warnId, inline: true },
      );
  }

  private async checkAutoActions(
    guild: Guild,
    target: GuildMember,
  ): Promise<void> {
    const config = await this.loadConfig(guild.id);
    const activeCount = await prisma.warn.count({
      where: { guildId: guild.id, userId: target.id, revokedAt: null },
    });
    if (config.warnAutoMuteAt && activeCount >= config.warnAutoMuteAt) {
      if (!target.communicationDisabledUntil) {
        await target.timeout(
          60 * 60_000,
          `Mute automatico por ${activeCount} advertencias`,
        );
        await this.logAction(guild, "MOD_AUTO_MUTE", "system", target, "Mute automatico por advertencias", {
          warnCount: activeCount,
        });
      }
    }
    if (config.warnAutoBanAt && activeCount >= config.warnAutoBanAt) {
      await guild.bans.create(target.id, {
        reason: `Ban automatico por ${activeCount} advertencias`,
      });
      await this.logAction(guild, "MOD_AUTO_BAN", "system", target, "Ban automatico por advertencias", {
        warnCount: activeCount,
      });
    }
  }

  async warnings(
    guildId: string,
    targetId: string,
  ): Promise<Array<{
    id: string;
    reason: string;
    moderatorId: string;
    revoked: boolean;
    createdAt: Date;
  }>> {
    const rows = await prisma.warn.findMany({
      where: { guildId, userId: targetId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      reason: row.reason,
      moderatorId: row.moderatorId,
      revoked: row.revokedAt !== null,
      createdAt: row.createdAt,
    }));
  }

  async removeWarn(
    guildId: string,
    actorId: string,
    warnId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const warn = await prisma.warn.findFirst({
      where: { id: warnId, guildId },
    });
    if (!warn) {
      return { ok: false, message: "Esa advertencia no existe." };
    }
    if (warn.revokedAt) {
      return { ok: false, message: "Esa advertencia ya fue removida." };
    }
    await prisma.warn.update({
      where: { id: warnId },
      data: { revokedAt: new Date(), revokedById: actorId },
    });
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "MOD_WARN_REMOVED",
          targetType: "WARN",
          targetId: warnId,
        },
      })
      .catch(() => undefined);
    return { ok: true, message: "Advertencia removida." };
  }

  buildRemoveWarnSelect(
    targetId: string,
    warnings: Array<{ id: string; reason: string; createdAt: Date }>,
  ): ActionRowBuilder<StringSelectMenuBuilder> {
    const options = warnings
      .slice(0, 25)
      .map((warn) =>
        new StringSelectMenuOptionBuilder()
          .setLabel((warn.reason || "(sin razon)").slice(0, 100))
          .setDescription(`Aplicada el ${warn.createdAt.toLocaleString("es")}`)
          .setValue(warn.id),
      );
    return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`unwarn-pick:${targetId}`)
        .setPlaceholder("Selecciona la advertencia a remover")
        .addOptions(options),
    );
  }

  async onRemoveWarnPick(
    interaction: StringSelectMenuInteraction,
  ): Promise<void> {
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const member = interaction.member as GuildMember;
    if (!(await canAccessDashboardWrites(member))) {
      await interaction.reply({
        content:
          "Solo usuarios con acceso de edicion al dashboard pueden remover advertencias.",
        flags: "Ephemeral",
      });
      return;
    }
    const warnId = interaction.values[0];
    if (!warnId || !interaction.guildId) {
      return;
    }
    await interaction.deferUpdate();
    const result = await this.removeWarn(interaction.guildId, member.id, warnId);
    await interaction.editReply({ content: result.message, components: [] });
  }

  async purge(
    channel: TextChannel,
    actor: GuildMember,
    amount: number,
  ): Promise<{ ok: boolean; message: string }> {
    const count = Math.max(1, Math.min(amount, 100));
    const deleted = await channel.bulkDelete(count, true);
    await prisma.auditLog
      .create({
        data: {
          guildId: channel.guild.id,
          actorId: actor.id,
          action: "MOD_PURGE",
          targetType: "CHANNEL",
          targetId: channel.id,
          details: { count: deleted.size },
        },
      })
      .catch(() => undefined);
    return {
      ok: true,
      message: `Borrados ${deleted.size} mensajes.`,
    };
  }

  async purgeUser(
    channel: TextChannel,
    actor: GuildMember,
    userId: string,
    amount: number,
  ): Promise<{ ok: boolean; message: string }> {
    const count = Math.max(1, Math.min(amount, 100));
    const collected: Message[] = [];
    let before: string | undefined;
    let scanned = 0;
    const cutoff = Date.now() - TWO_WEEKS_MS;
    while (collected.length < count && scanned < MAX_PURGE_SCAN) {
      const batch = await channel.messages.fetch({
        limit: 100,
        ...(before ? { before } : {}),
      });
      if (batch.size === 0) break;
      for (const message of batch.values()) {
        scanned += 1;
        if (message.author.id !== userId) continue;
        if (message.createdTimestamp <= cutoff) continue;
        collected.push(message);
        if (collected.length >= count) break;
      }
      const oldest = batch.last();
      if (!oldest || batch.size < 100) break;
      before = oldest.id;
    }
    if (collected.length === 0) {
      return {
        ok: false,
        message:
          "No encontre mensajes recientes de ese usuario en este canal. Discord solo deja borrar los de los ultimos 14 dias.",
      };
    }
    let deletedSize = 0;
    try {
      const deleted = await channel.bulkDelete(collected, true);
      deletedSize = deleted.size;
    } catch {
      return {
        ok: false,
        message:
          "No pude borrar los mensajes. Revisa que el bot tenga permiso de Gestionar mensajes en este canal.",
      };
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: channel.guild.id,
          actorId: actor.id,
          action: "MOD_PURGE_USER",
          targetType: "USER",
          targetId: userId,
          details: { count: deletedSize, requested: count, channelId: channel.id },
        },
      })
      .catch(() => undefined);
    const extra =
      deletedSize < count
        ? ` Pediste ${count}; solo habia ${deletedSize} recientes.`
        : "";
          return {
        ok: true,
        message: `Borrados ${deletedSize} mensajes de <@${userId}>.${extra}`,
      };
    }

    async purgeFiltered(
      channel: TextChannel,
      actor: GuildMember,
      options: {
        amount: number;
        userId?: string | null;
        botsOnly?: boolean;
        humansOnly?: boolean;
        contains?: string | null;
      },
    ): Promise<{ ok: boolean; message: string }> {
      if (options.botsOnly && options.humansOnly) {
        return {
          ok: false,
          message: "Elegi una cosa: solo bots o solo personas, no las dos.",
        };
      }
      const count = Math.max(1, Math.min(options.amount, 500));
      const cutoff = Date.now() - TWO_WEEKS_MS;
      const needle = options.contains?.trim().toLowerCase() || null;
      const scanLimit = Math.max(MAX_PURGE_SCAN, count * 10);
      const collected: Message[] = [];
      let before: string | undefined;
      let scanned = 0;
      while (collected.length < count && scanned < scanLimit) {
        const batch = await channel.messages.fetch({
          limit: 100,
          ...(before ? { before } : {}),
        });
        if (batch.size === 0) break;
        for (const message of batch.values()) {
          scanned += 1;
          if (message.createdTimestamp <= cutoff) continue;
          if (options.userId && message.author.id !== options.userId) continue;
          if (options.botsOnly && !message.author.bot) continue;
          if (options.humansOnly && message.author.bot) continue;
          if (needle && !message.content.toLowerCase().includes(needle)) continue;
          collected.push(message);
          if (collected.length >= count) break;
        }
        const oldest = batch.last();
        if (!oldest || batch.size < 100) break;
        before = oldest.id;
      }
      if (collected.length === 0) {
        return {
          ok: false,
          message:
            "No encontre mensajes que cumplan esos filtros en los ultimos 14 dias. Discord solo deja borrar mensajes recientes.",
        };
      }
      let deletedSize = 0;
      try {
        for (let index = 0; index < collected.length; index += 100) {
          const chunk = collected.slice(index, index + 100);
          if (chunk.length === 1) {
            await chunk[0].delete();
            deletedSize += 1;
            continue;
          }
          const deleted = await channel.bulkDelete(chunk, true);
          deletedSize += deleted.size;
        }
      } catch {
        return {
          ok: false,
          message:
            "No pude borrar los mensajes. Revisa que el bot tenga permiso de Gestionar mensajes en este canal.",
        };
      }
      await prisma.auditLog
        .create({
          data: {
            guildId: channel.guild.id,
            actorId: actor.id,
            action: "MOD_PURGE_FILTERED",
            targetType: "CHANNEL",
            targetId: channel.id,
            details: {
              count: deletedSize,
              requested: count,
              userId: options.userId ?? null,
              botsOnly: Boolean(options.botsOnly),
              humansOnly: Boolean(options.humansOnly),
              contains: needle,
            },
          },
        })
        .catch(() => undefined);
      const extra =
        deletedSize < count ? ` Pediste ${count}; habia ${deletedSize}.` : "";
      return {
        ok: true,
        message: `Borrados ${deletedSize} mensajes en <#${channel.id}>.${extra}`,
      };
    }

  private pendingMutePresets = new Map<
    string,
    {
      guildId: string;
      actorId: string;
      targetIds: string[];
      reason: string;
      notify: boolean;
      expiresAt: number;
    }
  >();

  private presetToken(): string {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  rememberMutePreset(
    guildId: string,
    actorId: string,
    targetIds: string[],
    reason: string,
    notify: boolean,
  ): string {
    if (this.pendingMutePresets.size > 512) {
      this.pendingMutePresets.clear();
    }
    const token = this.presetToken();
    this.pendingMutePresets.set(token, {
      guildId,
      actorId,
      targetIds,
      reason,
      notify,
      expiresAt: Date.now() + 10 * 60_000,
    });
    return token;
  }

  private takeMutePreset(
    token: string,
  ): { targetIds: string[]; reason: string; notify: boolean } | null {
    const found = this.pendingMutePresets.get(token);
    this.pendingMutePresets.delete(token);
    if (!found || found.expiresAt <= Date.now()) {
      return null;
    }
    return {
      targetIds: found.targetIds,
      reason: found.reason,
      notify: found.notify,
    };
  }

  buildMutePresetRow(
    token: string,
    notify: boolean,
  ): ActionRowBuilder<ButtonBuilder> {
    const flag = notify ? "1" : "0";
    const preset = (minutes: number, label: string, style: ButtonStyle) =>
      new ButtonBuilder()
        .setCustomId(`mod-mute-preset:${minutes}:${token}:${flag}`)
        .setLabel(label)
        .setStyle(style);
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      preset(60, "1 hora", ButtonStyle.Secondary),
      preset(1440, "1 dia", ButtonStyle.Primary),
      preset(10080, "7 dias", ButtonStyle.Danger),
    );
  }

  async onMutePresetButton(interaction: ButtonInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.member || !interaction.guild) {
      return;
    }
    const [, rawMinutes, token] = interaction.customId.split(":");
    const minutes = Number(rawMinutes);
    if (!token || !Number.isFinite(minutes) || minutes <= 0) {
      await interaction.reply({
        content: "Ese boton ya no sirve. Usa /mod mute.",
        flags: "Ephemeral",
      });
      return;
    }
    const member = interaction.member as GuildMember;
    if (!(await this.canRun(member, "mute"))) {
      await interaction.reply({
        content: "No tienes rol para ejecutar esa accion de moderacion.",
        flags: "Ephemeral",
      });
      return;
    }
    const preset = this.takeMutePreset(token);
    if (!preset || preset.targetIds.length === 0) {
      await interaction.reply({
        content: "El mensaje vencio. Repeti /mod mute.",
        flags: "Ephemeral",
      });
      return;
    }
    await interaction.deferUpdate();
    const reason = preset.reason;
    const notify = preset.notify;
    const result =
      preset.targetIds.length === 1
        ? await this.mute(
            interaction.guild,
            member,
            preset.targetIds[0],
            minutes,
            reason,
            notify,
          )
        : await this.muteMany(
            interaction.guild,
            member,
            preset.targetIds,
            minutes,
            reason,
            notify,
          );
    await interaction.editReply({ content: result.message, components: [] });
  }

  async onActionButton(interaction: ButtonInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const [, action, targetId] = interaction.customId.split(":");
    if (!action || !targetId) {
      return;
    }
    const member = interaction.member as GuildMember;
    if (!(await this.canRun(member, action as ModerationAction))) {
      await interaction.reply({
        content: "No tienes rol para ejecutar esa accion de moderacion.",
        flags: "Ephemeral",
      });
      return;
    }
    const modal = new ModalBuilder()
      .setCustomId(`mod-reason:${action}:${targetId}`)
      .setTitle(
        action === "ban"
          ? "Banear"
          : action === "kick"
            ? "Expulsar"
            : action === "mute"
              ? "Silenciar"
              : "Advertir",
      );
    const reasonInput = new TextInputBuilder()
      .setCustomId("mod-reason-text")
      .setLabel("Razon")
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(500)
      .setRequired(true);
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput),
    );
    if (action === "mute") {
      const durationInput = new TextInputBuilder()
        .setCustomId("mod-duration")
        .setLabel("Duracion (30m, 2h, 7d)")
        .setStyle(TextInputStyle.Short)
        .setValue("1h")
        .setRequired(true);
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(durationInput),
      );
    }
    await interaction.showModal(modal);
  }

  async onReasonModal(interaction: ModalSubmitInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.member) {
      return;
    }
    const [, action, targetId] = interaction.customId.split(":");
    if (!action || !targetId) {
      return;
    }
    const member = interaction.member as GuildMember;
    if (!(await this.canRun(member, action as ModerationAction))) {
      await interaction.reply({
        content: "No tienes rol para ejecutar esa accion de moderacion.",
        flags: "Ephemeral",
      });
      return;
    }
    const reason = interaction.fields.getTextInputValue("mod-reason-text");
    const isWarn = action === "warn";
    await interaction.deferReply(isWarn ? undefined : { flags: "Ephemeral" });
    const guild = interaction.guild!;
    let result: {
      ok: boolean;
      message: string;
      warnId?: string;
      warnCount?: number;
    };
    if (action === "ban") {
      result = await this.ban(guild, member, targetId, reason);
    } else if (action === "kick") {
      result = await this.kick(guild, member, targetId, reason);
    } else if (action === "mute") {
      const rawDuration = interaction.fields
        .getTextInputValue("mod-duration")
        .trim();
      const minutes = parseDurationMinutes(rawDuration) ?? 60;
      result = await this.mute(guild, member, targetId, minutes, reason);
    } else {
      result = await this.warn(guild, member, targetId, reason);
    }
    if (isWarn && result.ok) {
      await interaction.editReply({
        embeds: [
          this.buildWarnEmbed({
            guildName: guild.name,
            targetId,
            actorId: member.id,
            reason,
            warnId: result.warnId ?? "",
            warnCount: result.warnCount ?? 0,
          }),
        ],
      });
    } else {
      await interaction.editReply({ content: result.message });
    }
  }

  buildActionMenu(
    targetId: string,
    allowed: ModerationAction[],
  ): ActionRowBuilder<ButtonBuilder> {
    const buttons: ButtonBuilder[] = [];
    const add = (
      action: ModerationAction,
      label: string,
      emoji: string,
      style: ButtonStyle,
    ) => {
      if (allowed.includes(action)) {
        buttons.push(
          new ButtonBuilder()
            .setCustomId(`mod-action:${action}:${targetId}`)
            .setLabel(label)
            .setEmoji(emoji)
            .setStyle(style),
        );
      }
    };
    add("ban", "Banear", "🔨", ButtonStyle.Danger);
    add("kick", "Expulsar", "👢", ButtonStyle.Secondary);
    add("mute", "Silenciar", "🔇", ButtonStyle.Primary);
    add("warn", "Advertir", "⚠️", ButtonStyle.Secondary);
    return new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
  }
}
