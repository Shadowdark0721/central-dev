import { type Guild, type GuildMember } from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";
import { isOwnerUser } from "../../util/admin.js";
import { formatDuration } from "../../util/duration.js";

const RESTORE_REASON = "Forced mute restore";
const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

export class ForcedMuteService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private inFlight = new Set<string>();

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((err) =>
        logger.error(err, "Fallo el sweep de mutes forzados"),
      );
    }, 30_000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  async getForcedMute(
    guildId: string,
    userId: string,
  ): Promise<{ expiresAt: Date; reason: string | null } | null> {
    const row = await prisma.forcedMute.findUnique({
      where: { guildId_userId: { guildId, userId } },
      select: { expiresAt: true, reason: true },
    });
    if (!row) return null;
    if (row.expiresAt.getTime() <= Date.now()) {
      await prisma.forcedMute.delete({
        where: { guildId_userId: { guildId, userId } },
      }).catch(() => undefined);
      return null;
    }
    return row;
  }

  async list(guildId: string) {
    const now = new Date();
    return prisma.forcedMute.findMany({
      where: { guildId, expiresAt: { gt: now } },
      orderBy: { expiresAt: "asc" },
    });
  }

  async force(
    guild: Guild,
    actorId: string,
    userId: string,
    durationMinutes: number,
    reason?: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    if (isOwnerUser(userId)) {
      return { ok: false, message: "No puedes aplicar mute forzado al dueno del bot." };
    }
    if (userId === actorId) {
      return { ok: false, message: "No puedes aplicarte mute forzado a ti mismo." };
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      return { ok: false, message: "No encontre a ese usuario en el servidor." };
    }
    if (member.user.bot) {
      return { ok: false, message: "No puedes aplicar mute forzado a un bot." };
    }

    const clampedMinutes = Math.max(1, Math.min(durationMinutes || 60, 40320));
    const durationMs = clampedMinutes * 60_000;
    const expiresAt = new Date(Date.now() + durationMs);
    const cleanReason = reason?.trim() || "Sin razon";

    const lockKey = this.key(guild.id, userId);
    this.inFlight.add(lockKey);
    try {
      await member.timeout(durationMs, `${RESTORE_REASON}: ${cleanReason}`);
    } catch {
      this.inFlight.delete(lockKey);
      return {
        ok: false,
        message: "No pude aplicar el timeout. Verifica los permisos del bot y la jerarquia de roles.",
      };
    } finally {
      setTimeout(() => this.inFlight.delete(lockKey), 2000);
    }

    await prisma.forcedMute.upsert({
      where: { guildId_userId: { guildId: guild.id, userId } },
      create: {
        guildId: guild.id,
        userId,
        actorId,
        durationMinutes: clampedMinutes,
        expiresAt,
        reason: cleanReason,
      },
      update: {
        actorId,
        durationMinutes: clampedMinutes,
        expiresAt,
        reason: cleanReason,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_MUTE_SET",
          targetType: "USER",
          targetId: userId,
          details: { durationMinutes: clampedMinutes, expiresAt: expiresAt.toISOString(), reason: cleanReason },
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Mute forzado aplicado a <@${userId}> por ${formatDuration(clampedMinutes)}. Si intentan desmutearlo, se volvera a mutear automaticamente.`,
    };
  }

  async release(
    guild: Guild,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.forcedMute.findUnique({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });
    if (!existing) {
      return { ok: false, message: "Ese usuario no tiene un mute forzado activo." };
    }

    await prisma.forcedMute.delete({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });

    const member = await guild.members.fetch(userId).catch(() => null);
    if (member?.communicationDisabledUntil) {
      const lockKey = this.key(guild.id, userId);
      this.inFlight.add(lockKey);
      try {
        await member.timeout(null, "Mute forzado liberado");
      } catch {
      } finally {
        setTimeout(() => this.inFlight.delete(lockKey), 2000);
      }
    }

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_MUTE_REMOVED",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Mute forzado removido para <@${userId}>.`,
    };
  }

  async onMemberUpdate(
    _oldMember: GuildMember,
    newMember: GuildMember,
  ): Promise<void> {
    const lockKey = this.key(newMember.guild.id, newMember.id);
    if (this.inFlight.has(lockKey)) return;

    const forced = await this.getForcedMute(newMember.guild.id, newMember.id);
    if (!forced) return;

    const now = Date.now();
    const remainingMs = forced.expiresAt.getTime() - now;
    if (remainingMs <= 5000) return;

    const currentTimeout = newMember.communicationDisabledUntilTimestamp;
    if (!currentTimeout || currentTimeout <= now + 2000) {
      await this.restoreMute(newMember, remainingMs, forced.reason);
    }
  }

  private async restoreMute(
    member: GuildMember,
    remainingMs: number,
    reason?: string | null,
  ): Promise<void> {
    const lockKey = this.key(member.guild.id, member.id);
    this.inFlight.add(lockKey);
    const safeMs = Math.max(1000, Math.min(remainingMs, MAX_TIMEOUT_MS));
    const cleanReason = reason ? `${RESTORE_REASON}: ${reason}` : RESTORE_REASON;
    try {
      await member.timeout(safeMs, cleanReason);
    } catch (err) {
      logger.warn(
        { err, guildId: member.guild.id, userId: member.id },
        "No se pudo re-aplicar mute forzado",
      );
    } finally {
      setTimeout(() => this.inFlight.delete(lockKey), 2000);
    }
  }

  private async sweep(): Promise<void> {
    const now = new Date();
    const expired = await prisma.forcedMute.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    if (expired.count > 0) {
      logger.info({ count: expired.count }, "Mutes forzados expirados eliminados");
    }
  }
}
