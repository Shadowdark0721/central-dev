import { prisma } from "@central-dev/db";
import type { Message } from "discord.js";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";
import { communityFeedService } from "../community/feed.js";

const XP_PER_MESSAGE = 15;
const FLOOD_LIMIT = 40;

function xpNeededForLevel(level: number): number {
  return 100 * level;
}

export class XpService {
  private cooldowns = new Map<string, number>();
  private configCache = new Map<
    string,
    {
      enabled: boolean;
      cooldownMs: number;
      announceChannelId: string | null;
      checkedAt: number;
    }
  >();

  private async loadConfig(guildId: string): Promise<{
    enabled: boolean;
    cooldownMs: number;
    announceChannelId: string | null;
  }> {
    const cached = this.configCache.get(guildId);
    if (cached && Date.now() - cached.checkedAt < 60_000) {
      return cached;
    }
    const guild = await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
    const value = {
      enabled: guild.xpEnabled,
      cooldownMs: Math.max(1, guild.xpCooldownSec) * 1000,
      announceChannelId: guild.xpAnnounceChannelId,
    };
    this.configCache.set(guildId, { ...value, checkedAt: Date.now() });
    return value;
  }

  async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot) {
      return;
    }
    if (message.content.length > 800) {
      return;
    }
    const config = await this.loadConfig(message.guildId);
    if (!config.enabled) {
      return;
    }
    const key = `${message.guildId}:${message.author.id}`;
    const now = Date.now();
    const last = this.cooldowns.get(key);
    if (last !== undefined && now - last < config.cooldownMs) {
      return;
    }
    this.cooldowns.set(key, now);
    if (this.cooldowns.size > FLOOD_LIMIT * 4) {
      const cutoff = now - config.cooldownMs;
      for (const [entryKey, entryTime] of this.cooldowns) {
        if (entryTime < cutoff) {
          this.cooldowns.delete(entryKey);
        }
      }
    }

    const stats = await prisma.memberStats
      .upsert({
        where: {
          guildId_userId: {
            guildId: message.guildId,
            userId: message.author.id,
          },
        },
        update: { xp: { increment: XP_PER_MESSAGE } },
        create: {
          guildId: message.guildId,
          userId: message.author.id,
          xp: XP_PER_MESSAGE,
          level: 1,
        },
      })
      .catch(() => null);
    if (!stats) {
      return;
    }
    let xp = stats.xp;
    let level = stats.level;
    let leveled = false;
    while (xp >= xpNeededForLevel(level)) {
      xp -= xpNeededForLevel(level);
      level += 1;
      leveled = true;
    }
    if (leveled) {
      await prisma.memberStats
        .update({
          where: { id: stats.id },
          data: { xp, level },
        })
        .catch(() => undefined);
      await this.checkLevelRoles(message.guildId, message.author.id, level);
      const rank = await this.rank(message.guildId, message.author.id).catch(
        () => null,
      );
      await communityFeedService.levelUp(
        message.guildId,
        message.author.id,
        level,
        rank
          ? {
              xp: rank.xp,
              xpNeeded: rank.xpNeeded,
              position: rank.position,
              total: rank.total,
            }
          : undefined,
      );
    }
  }

  private async checkLevelRoles(
    guildId: string,
    userId: string,
    level: number,
  ): Promise<void> {
    const roles = await prisma.levelRole.findMany({
      where: { guildId, level: { lte: level } },
    });
    if (roles.length === 0) {
      return;
    }
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return;
    }
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      return;
    }
    for (const role of roles) {
      if (!member.roles.cache.has(role.roleId)) {
        await member.roles.add(role.roleId).catch(() => undefined);
        await prisma.auditLog
          .create({
            data: {
              guildId,
              action: "LEVEL_ROLE_ASSIGNED",
              targetType: "USER",
              targetId: userId,
              details: { roleId: role.roleId, level: role.level },
            },
          })
          .catch(() => undefined);
      }
    }
  }

  async rank(
    guildId: string,
    userId: string,
  ): Promise<{
    level: number;
    xp: number;
    xpNeeded: number;
    position: number;
    total: number;
  } | null> {
    const stats = await prisma.memberStats.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!stats) {
      return null;
    }
    const better = await prisma.memberStats.count({
      where: { guildId, OR: [{ level: { gt: stats.level } }, { level: stats.level, xp: { gt: stats.xp } }] },
    });
    const total = await prisma.memberStats.count({ where: { guildId } });
    return {
      level: stats.level,
      xp: stats.xp,
      xpNeeded: xpNeededForLevel(stats.level),
      position: better + 1,
      total,
    };
  }

  async progress(
    guildId: string,
    userId: string,
  ): Promise<{
    enabled: boolean;
    level: number;
    xp: number;
    xpNeeded: number;
    position: number;
    total: number;
    totalMessages: number;
    currentStreak: number;
    longestStreak: number;
  }> {
    const config = await this.loadConfig(guildId);
    const stats = await prisma.memberStats.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!stats) {
      const total = await prisma.memberStats.count({ where: { guildId } });
      return {
        enabled: config.enabled,
        level: 1,
        xp: 0,
        xpNeeded: xpNeededForLevel(1),
        position: total + 1,
        total,
        totalMessages: 0,
        currentStreak: 0,
        longestStreak: 0,
      };
    }
    const better = await prisma.memberStats.count({
      where: {
        guildId,
        OR: [
          { level: { gt: stats.level } },
          { level: stats.level, xp: { gt: stats.xp } },
        ],
      },
    });
    const total = await prisma.memberStats.count({ where: { guildId } });
    return {
      enabled: config.enabled,
      level: stats.level,
      xp: stats.xp,
      xpNeeded: xpNeededForLevel(stats.level),
      position: better + 1,
      total,
      totalMessages: stats.totalMessages,
      currentStreak: stats.currentStreak,
      longestStreak: stats.longestStreak,
    };
  }

  async leaderboard(
    guildId: string,
    limit = 10,
  ): Promise<
    Array<{ userId: string; level: number; xp: number; position: number }>
  > {
    const rows = await prisma.memberStats.findMany({
      where: { guildId },
      orderBy: [{ level: "desc" }, { xp: "desc" }],
      take: limit,
    });
    return rows.map((row, index) => ({
      userId: row.userId,
      level: row.level,
      xp: row.xp,
      position: index + 1,
    }));
  }

  async setup(
    guildId: string,
  ): Promise<{ ok: boolean; reason?: string; enabled: boolean }> {
    await prisma.guild
      .update({
        where: { id: guildId },
        data: { xpEnabled: true },
      })
      .catch(() => undefined);
    return { ok: true, enabled: true };
  }
}
