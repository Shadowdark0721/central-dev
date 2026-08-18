import type { Guild, GuildMember } from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";

const RESTORE_REASON = "Apodo forzado";
const MAX_NICK_LENGTH = 32;

export class ForcedNickService {
  private timer: ReturnType<typeof setInterval> | null = null;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.sweepAll().catch((err) =>
        logger.error(err, "Fallo el sweep de apodos forzados"),
      );
    }, 60_000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async getForcedNick(
    guildId: string,
    userId: string,
  ): Promise<string | null> {
    const row = await prisma.forcedNick.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    return row?.nickname ?? null;
  }

  async list(guildId: string) {
    return prisma.forcedNick.findMany({
      where: { guildId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async force(
    guild: Guild,
    actorId: string,
    userId: string,
    nickname: string,
  ): Promise<{ ok: boolean; message: string }> {
    const trimmed = nickname.trim();
    if (!trimmed) {
      return { ok: false, message: "El apodo no puede estar vacio." };
    }
    if (trimmed.length > MAX_NICK_LENGTH) {
      return {
        ok: false,
        message: `El apodo no puede superar ${MAX_NICK_LENGTH} caracteres.`,
      };
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      return { ok: false, message: "No encontre a ese usuario en el servidor." };
    }

    try {
      await member.setNickname(trimmed, RESTORE_REASON);
    } catch {
      return {
        ok: false,
        message:
          "No pude cambiar el apodo. Verifica que el bot tenga Manage Nicknames y un rol por encima del usuario.",
      };
    }

    await prisma.forcedNick.upsert({
      where: { guildId_userId: { guildId: guild.id, userId } },
      create: {
        guildId: guild.id,
        userId,
        nickname: trimmed,
        setById: actorId,
      },
      update: {
        nickname: trimmed,
        setById: actorId,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_NICK_SET",
          targetType: "USER",
          targetId: userId,
          details: { nickname: trimmed },
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Apodo forzado para <@${userId}>: **${trimmed}**`,
    };
  }

  async release(
    guild: Guild,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.forcedNick.findUnique({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });
    if (!existing) {
      return { ok: false, message: "Ese usuario no tiene un apodo forzado." };
    }

    await prisma.forcedNick.delete({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_NICK_REMOVED",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Apodo liberado para <@${userId}>. Ya puede cambiarlo.`,
    };
  }

  async onMemberAdd(member: GuildMember): Promise<void> {
    await this.applyToMember(member);
  }

  async onMemberUpdate(
    oldMember: GuildMember,
    newMember: GuildMember,
  ): Promise<void> {
    if (oldMember.nickname === newMember.nickname) return;

    const forced = await this.getForcedNick(newMember.guild.id, newMember.id);
    if (!forced || newMember.nickname === forced) return;

    await this.restoreNickname(newMember, forced);
  }

  private async applyToMember(member: GuildMember): Promise<void> {
    const forced = await this.getForcedNick(member.guild.id, member.id);
    if (!forced || member.nickname === forced) return;
    await this.restoreNickname(member, forced);
  }

  private async restoreNickname(
    member: GuildMember,
    nickname: string,
  ): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await member.setNickname(nickname, RESTORE_REASON);
        return;
      } catch (err) {
        if (attempt === 2) {
          logger.warn(
            { err, guildId: member.guild.id, userId: member.id },
            "No se pudo restaurar apodo forzado",
          );
          return;
        }
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );
      }
    }
  }

  private async sweepAll(): Promise<void> {
    const rows = await prisma.forcedNick.findMany();
    if (rows.length === 0) return;

    const byGuild = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = byGuild.get(row.guildId) ?? [];
      list.push(row);
      byGuild.set(row.guildId, list);
    }

    const { getClient } = await import("../../clientStore.js");
    let client;
    try {
      client = getClient();
    } catch {
      return;
    }

    for (const [guildId, entries] of byGuild) {
      const guild = client.guilds.cache.get(guildId);
      if (!guild) continue;

      for (const entry of entries) {
        try {
          const member = await guild.members.fetch(entry.userId).catch(() => null);
          if (!member) continue;
          if (member.nickname !== entry.nickname) {
            await this.restoreNickname(member, entry.nickname);
          }
        } catch (err) {
          logger.warn(
            { err, guildId, userId: entry.userId },
            "Error en sweep de apodo forzado",
          );
        }
      }
    }
  }
}
