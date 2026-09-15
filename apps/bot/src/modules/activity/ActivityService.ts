import { prisma } from "@central-dev/db";
import {
  ChannelType,
  EmbedBuilder,
  type Guild,
  type GuildChannel,
  type GuildMember,
  type Message,
  type TextChannel,
} from "discord.js";
import {
  ACTIVITY_ANNOUNCE_CHANNEL_NAME,
  EMBED_COLOR,
  SUCCESS_COLOR,
} from "@central-dev/shared";
import { setChannelOverwrites, suggestionChannelOverwrites } from "../tickets/channelPermissions.js";
import {
  parseChannelStyle,
  snapshotsToOverwrites,
} from "../tickets/channelStyle.js";
import { getClient } from "../../clientStore.js";
import { config as envConfig } from "../../env.js";
import { logger } from "../../logger.js";
import { achievementService, economyService } from "../../services.js";
import { communityFeedService } from "../community/feed.js";

const FLUSH_INTERVAL_MS = 60_000;
const STREAK_LOOKBACK_DAYS = 60;
const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];
const WEEKLY_PRIZE_COINS = [2000, 1000, 500] as const;

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDay(key: string, offset: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

interface RoleDefault {
  threshold: number;
  name: string;
  primaryColor: number;
  secondaryColor: number;
}

const LEGACY_MESSAGE_ROLE_NAMES = [
  "Nivel Junior",
  "Nivel Mid",
  "Nivel Senior",
  "Nivel Legend",
];

const LEGACY_STREAK_ROLE_NAMES = [
  "Racha 3 dias",
  "Racha 7 dias",
  "Racha 14 dias",
  "Racha 30 dias",
];

const MESSAGES_DEFAULTS: RoleDefault[] = [
  { threshold: 250, name: "Nivel Novato", primaryColor: 0x6bff8a, secondaryColor: 0x0d9488 },
  { threshold: 1000, name: "Nivel Activo", primaryColor: 0x60a5fa, secondaryColor: 0x1e3a8a },
  { threshold: 3500, name: "Nivel Veterano", primaryColor: 0xa78bfa, secondaryColor: 0x4338ca },
  { threshold: 8000, name: "Nivel Elite", primaryColor: 0xfb7185, secondaryColor: 0x9f1239 },
  { threshold: 18000, name: "Nivel Maestro", primaryColor: 0xfbbf24, secondaryColor: 0xea580c },
  { threshold: 40000, name: "Nivel Leyenda", primaryColor: 0xfde047, secondaryColor: 0xb45309 },
  { threshold: 100000, name: "Nivel Inmortal", primaryColor: 0x22d3ee, secondaryColor: 0x7c3aed },
];

const STREAK_DEFAULTS: RoleDefault[] = [
  { threshold: 3, name: "Racha Chispa", primaryColor: 0xfbbf24, secondaryColor: 0xf97316 },
  { threshold: 7, name: "Racha Llama", primaryColor: 0xfb923c, secondaryColor: 0xdc2626 },
  { threshold: 14, name: "Racha Inferno", primaryColor: 0xf87171, secondaryColor: 0x7f1d1d },
  { threshold: 30, name: "Racha Fenix", primaryColor: 0xc084fc, secondaryColor: 0x9333ea },
  { threshold: 60, name: "Racha Solar", primaryColor: 0xfacc15, secondaryColor: 0xca8a04 },
];

function defaultRoleColors(item: RoleDefault) {
  return {
    primaryColor: item.primaryColor,
    secondaryColor: item.secondaryColor,
  };
}

const ALL_LEGACY_ROLE_NAMES = [
  ...LEGACY_MESSAGE_ROLE_NAMES,
  ...LEGACY_STREAK_ROLE_NAMES,
];

export class ActivityService {
  private buffer = new Map<string, number>();
  private configCache = new Map<
    string,
    { enabled: boolean; ignored: Set<string>; checkedAt: number }
  >();
  private flushTimer: NodeJS.Timeout | null = null;
  private dailyTimer: NodeJS.Timeout | null = null;
  private weeklyTimer: NodeJS.Timeout | null = null;

  private async purgeLegacyDiscordRoles(
    guild: Guild,
    legacyNames: string[],
  ): Promise<number> {
    let purged = 0;
    for (const legacyName of legacyNames) {
      const legacyRole = guild.roles.cache.find(
        (candidate) => candidate.name === legacyName,
      );
      if (!legacyRole || legacyRole.managed) {
        continue;
      }
      for (const [, member] of legacyRole.members) {
        await member.roles
          .remove(legacyRole.id, "Migracion de actividad")
          .catch(() => undefined);
      }
      await legacyRole.delete("Migracion de actividad").catch(() => undefined);
      purged += 1;
    }
    return purged;
  }

  private async assignActivityRoles(guildId: string): Promise<number> {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return 0;
    }
    let assigned = 0;
    const messagesRoles = await prisma.activityRole.findMany({
      where: { guildId, type: "MESSAGES" },
      orderBy: { threshold: "asc" },
    });
    if (messagesRoles.length > 0) {
      const membersWithStats = await prisma.memberStats.findMany({
        where: { guildId },
        select: { userId: true, totalMessages: true },
      });
      for (const stat of membersWithStats) {
        const member = await guild.members.fetch(stat.userId).catch(() => null);
        if (!member) {
          continue;
        }
        for (const role of messagesRoles) {
          if (
            stat.totalMessages >= role.threshold &&
            !member.roles.cache.has(role.roleId)
          ) {
            await member.roles.add(role.roleId).catch(() => undefined);
            assigned += 1;
          }
        }
      }
    }
    const guildConfig = await prisma.guild.findUnique({
      where: { id: guildId },
      select: {
        activityMinDailyMessages: true,
        activityStreakTolerance: true,
      },
    });
    const minDaily = guildConfig?.activityMinDailyMessages || 10;
    const tolerance = guildConfig?.activityStreakTolerance || 1;
    const stats = await prisma.memberStats.findMany({
      where: { guildId },
      select: {
        userId: true,
        longestStreak: true,
        lastActiveDay: true,
      },
    });
    for (const stat of stats) {
      const { streak, lastActive } = await this.computeStreak(
        guildId,
        stat.userId,
        minDaily,
        tolerance,
      );
      const longest = Math.max(stat.longestStreak, streak);
      await prisma.memberStats
        .update({
          where: { guildId_userId: { guildId, userId: stat.userId } },
          data: {
            currentStreak: streak,
            longestStreak: longest,
            lastActiveDay: lastActive ?? stat.lastActiveDay,
          },
        })
        .catch(() => undefined);
      await this.checkStreakRoles(guildId, stat.userId, streak);
    }
    return assigned;
  }

  private async getConfig(guildId: string): Promise<{
    enabled: boolean;
    ignored: Set<string>;
  }> {
    const cached = this.configCache.get(guildId);
    if (cached && Date.now() - cached.checkedAt < 60_000) {
      return { enabled: cached.enabled, ignored: cached.ignored };
    }
    const config = await prisma.guild.findUnique({
      where: { id: guildId },
      select: { activityEnabled: true, activityIgnoreChannels: true },
    });
    const rawIgnored = config?.activityIgnoreChannels;
    const ignored = new Set(
      Array.isArray(rawIgnored) ? (rawIgnored as string[]) : [],
    );
    const enabled = config?.activityEnabled ?? false;
    this.configCache.set(guildId, { enabled, ignored, checkedAt: Date.now() });
    return { enabled, ignored };
  }

  start(): void {
    if (this.flushTimer) {
      return;
    }
    this.flushTimer = setInterval(() => {
      void this.flush().catch((err) =>
        logger.error(err, "Fallo el flush de actividad"),
      );
    }, FLUSH_INTERVAL_MS);
    void this.scheduleDaily();
    void this.scheduleWeekly();
    void this.syncAllEnabledGuilds().catch((err) =>
      logger.error(err, "Fallo la sincronizacion automatica de roles de actividad"),
    );
  }

  private async syncAllEnabledGuilds(): Promise<void> {
    const [enabledGuilds, roleGuilds] = await Promise.all([
      prisma.guild.findMany({
        where: { activityEnabled: true },
        select: { id: true },
      }),
      prisma.activityRole.findMany({
        distinct: ["guildId"],
        select: { guildId: true },
      }),
    ]);
    const guildIds = new Set([
      ...enabledGuilds.map((row) => row.id),
      ...roleGuilds.map((row) => row.guildId),
    ]);
    for (const guildId of guildIds) {
      await this.syncDefaultRoles(guildId, { assignMembers: true }).catch((err) =>
        logger.error({ err, guildId }, "Fallo sync de roles de actividad"),
      );
    }
  }

  async syncDefaultRoles(
    guildId: string,
    options: { assignMembers?: boolean } = {},
  ): Promise<{
    ok: boolean;
    reason?: string;
    created: string[];
    existing: string[];
    registered: number;
    assigned: number;
    purged: number;
  }> {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return {
        ok: false,
        reason: "No tengo acceso al servidor",
        created: [],
        existing: [],
        registered: 0,
        assigned: 0,
        purged: 0,
      };
    }
    await guild.roles.fetch().catch(() => undefined);
    const created: string[] = [];
    const existing: string[] = [];
    const register = async (
      type: "MESSAGES" | "STREAK",
      defaults: RoleDefault[],
      legacyNames: string[],
    ): Promise<number> => {
      let registered = 0;
      for (const legacyName of legacyNames) {
        const legacyRole = guild.roles.cache.find(
          (candidate) => candidate.name === legacyName,
        );
        if (!legacyRole) {
          continue;
        }
        await prisma.activityRole
          .deleteMany({ where: { guildId, roleId: legacyRole.id } })
          .catch(() => undefined);
      }
      const validThresholds = defaults.map((item) => item.threshold);
      await prisma.activityRole
        .deleteMany({
          where: {
            guildId,
            type,
            threshold: { notIn: validThresholds },
          },
        })
        .catch(() => undefined);
      for (const item of defaults) {
        const colors = defaultRoleColors(item);
        let role = guild.roles.cache.find((candidate) => candidate.name === item.name);
        if (!role) {
          role = await guild.roles.create({
            name: item.name,
            colors,
            reason: "Sync de actividad",
          });
          created.push(role.name);
        } else {
          existing.push(role.name);
          await role.edit({ colors, reason: "Sync de actividad" }).catch(() => undefined);
        }
        const stale = await prisma.activityRole.findFirst({
          where: {
            guildId,
            type,
            roleId: role.id,
            threshold: { not: item.threshold },
          },
        });
        if (stale) {
          await prisma.activityRole.delete({ where: { id: stale.id } }).catch(() => undefined);
        }
        await prisma.activityRole.upsert({
          where: { guildId_type_threshold: { guildId, type, threshold: item.threshold } },
          update: { roleId: role.id },
          create: { guildId, roleId: role.id, type, threshold: item.threshold },
        });
        registered += 1;
      }
      return registered;
    };
    const registeredMessages = await register(
      "MESSAGES",
      MESSAGES_DEFAULTS,
      LEGACY_MESSAGE_ROLE_NAMES,
    );
    const registeredStreak = await register(
      "STREAK",
      STREAK_DEFAULTS,
      LEGACY_STREAK_ROLE_NAMES,
    );
    let assigned = 0;
    let purged = 0;
    if (options.assignMembers) {
      assigned = await this.assignActivityRoles(guildId);
    }
    purged = await this.purgeLegacyDiscordRoles(guild, ALL_LEGACY_ROLE_NAMES);
    return {
      ok: true,
      created,
      existing,
      registered: registeredMessages + registeredStreak,
      assigned,
      purged,
    };
  }

  private async scheduleWeekly(): Promise<void> {
    const now = new Date();
    const target = new Date(now);
    target.setHours(12, 0, 0, 0);
    const day = target.getDay();
    const addDays = (1 - day + 7) % 7;
    target.setDate(target.getDate() + addDays);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 7);
    }
    const delay = target.getTime() - now.getTime();
    this.weeklyTimer = setTimeout(() => {
      void this.runWeeklyJob().catch((err) =>
        logger.error(err, "Fallo el job semanal de actividad"),
      );
      void this.scheduleWeekly();
    }, delay);
  }

  private async scheduleDaily(): Promise<void> {
    const now = new Date();
    const target = new Date(now);
    target.setHours(0, 5, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    const delay = target.getTime() - now.getTime();
    this.dailyTimer = setTimeout(() => {
      void this.runDailyJob().catch((err) =>
        logger.error(err, "Fallo el job diario de actividad"),
      );
      void this.scheduleDaily();
    }, delay);
  }

  async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot) {
      return;
    }
    const config = await this.getConfig(message.guildId);
    if (!config.enabled) {
      return;
    }
    if (config.ignored.has(message.channelId)) {
      return;
    }
    const key = `${message.guildId}:${message.author.id}:${dayKey(new Date())}`;
    this.buffer.set(key, (this.buffer.get(key) ?? 0) + 1);
  }

  private async flush(): Promise<void> {
    const entries = [...this.buffer.entries()];
    this.buffer.clear();
    if (entries.length === 0) {
      return;
    }
    const totals = new Map<string, number>();
    for (const [key, count] of entries) {
      totals.set(key, (totals.get(key) ?? 0) + count);
    }
    const grouped = new Map<
      string,
      Map<string, { day: string; count: number }[]>
    >();
    for (const [key, count] of totals) {
      const [guildId, userId, day] = key.split(":");
      if (!guildId || !userId || !day) {
        continue;
      }
      const byUser = grouped.get(guildId) ?? new Map<string, { day: string; count: number }[]>();
      const list = byUser.get(userId) ?? [];
      list.push({ day, count });
      byUser.set(userId, list);
      grouped.set(guildId, byUser);
    }
    for (const [guildId, byUser] of grouped) {
      const config = await prisma.guild.findUnique({ where: { id: guildId } });
      if (!config?.activityEnabled) {
        continue;
      }
      for (const [userId, days] of byUser) {
        let added = 0;
        for (const entry of days) {
          await prisma.memberActivityDay
            .upsert({
              where: {
                guildId_userId_dayKey: {
                  guildId,
                  userId,
                  dayKey: entry.day,
                },
              },
              update: { messageCount: { increment: entry.count } },
              create: {
                guildId,
                userId,
                dayKey: entry.day,
                messageCount: entry.count,
              },
            })
            .catch(() => undefined);
          added += entry.count;
        }
        const stats = await prisma.memberStats
          .upsert({
            where: { guildId_userId: { guildId, userId } },
            update: {
              totalMessages: { increment: added },
              lastActiveDay: dayKey(new Date()),
            },
            create: {
              guildId,
              userId,
              totalMessages: added,
              lastActiveDay: dayKey(new Date()),
            },
          })
          .catch(() => null);
        if (stats) {
          await this.checkMessagesRoles(guildId, userId, stats.totalMessages);
          if (envConfig.retentionEnabled) {
            await achievementService
              .checkUnlocks(guildId, userId)
              .catch(() => undefined);
          }
        }
      }
    }
  }

  private async checkMessagesRoles(
    guildId: string,
    userId: string,
    total: number,
  ): Promise<void> {
    const roles = await prisma.activityRole.findMany({
      where: { guildId, type: "MESSAGES" },
      orderBy: { threshold: "asc" },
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
      if (total >= role.threshold && !member.roles.cache.has(role.roleId)) {
        await member.roles.add(role.roleId).catch(() => undefined);
        await prisma.auditLog
          .create({
            data: {
              guildId,
              action: "ACTIVITY_ROLE_ASSIGNED",
              targetType: "USER",
              targetId: userId,
              details: { roleId: role.roleId, type: role.type, threshold: role.threshold },
            },
          })
          .catch(() => undefined);
        await this.announce(guildId, member, role.roleId, "MESSAGES");
      }
    }
  }

  private async announce(
    guildId: string,
    member: GuildMember,
    roleId: string,
    type: "MESSAGES" | "STREAK",
  ): Promise<void> {
    const config = await prisma.guild.findUnique({ where: { id: guildId } });
    if (!config?.activityAnnounceChannelId) {
      return;
    }
    const guild = member.guild;
    const channel = await guild.channels
      .fetch(config.activityAnnounceChannelId)
      .catch(() => null);
    if (!channel?.isTextBased()) {
      return;
    }
    const roleName =
      guild.roles.cache.get(roleId)?.name ?? `rol ${roleId.slice(-4)}`;
    await channel
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setTitle("Nuevo logro de actividad")
            .setDescription(
              `**${member.displayName}** acaba de desbloquear el rol **${roleName}**${
                type === "STREAK" ? " por su racha de actividad" : " por su actividad en el servidor"
              }. Quien sigue sos vos: participa hoy para alcanzar el proximo.`,
            )
            .setTimestamp(new Date()),
        ],
        allowedMentions: { parse: [] },
      })
      .catch(() => undefined);
  }

  async computeStreak(
    guildId: string,
    userId: string,
    minDaily: number,
    tolerance: number,
  ): Promise<{ streak: number; lastActive: string | null }> {
    const rows = await prisma.memberActivityDay.findMany({
      where: { guildId, userId },
      select: { dayKey: true, messageCount: true },
    });
    if (rows.length === 0) {
      return { streak: 0, lastActive: null };
    }
    const active = new Set(
      rows
        .filter((row) => row.messageCount >= minDaily)
        .map((row) => row.dayKey),
    );
    let lastActive: string | null = null;
    for (const row of rows) {
      if (row.messageCount >= minDaily && (!lastActive || row.dayKey > lastActive)) {
        lastActive = row.dayKey;
      }
    }
    let streak = 0;
    let gap = 0;
    let cursor = dayKey(new Date());
    for (let i = 0; i < STREAK_LOOKBACK_DAYS; i += 1) {
      if (active.has(cursor)) {
        streak += 1;
        gap = 0;
      } else {
        gap += 1;
        if (gap > tolerance) {
          break;
        }
      }
      cursor = shiftDay(cursor, -1);
    }
    return { streak, lastActive };
  }

  private async announceStreakMilestone(
    guildId: string,
    userId: string,
    streak: number,
    isRecord: boolean,
  ): Promise<void> {
    if (!isRecord || !STREAK_MILESTONES.includes(streak)) {
      return;
    }
    await communityFeedService
      .streak(guildId, userId, { days: streak, milestone: streak })
      .catch(() => undefined);
  }

  private async highestEarnedStreakRole(
    guildId: string,
    userId: string,
  ): Promise<number> {
    const stat = await prisma.memberStats.findUnique({
      where: { guildId_userId: { guildId, userId } },
      select: { longestStreak: true },
    });
    return stat?.longestStreak ?? 0;
  }

  private async checkStreakRoles(
    guildId: string,
    userId: string,
    currentStreak: number,
  ): Promise<void> {
    const roles = await prisma.activityRole.findMany({
      where: { guildId, type: "STREAK" },
      orderBy: { threshold: "asc" },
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
    const highestEarned = await this.highestEarnedStreakRole(guildId, userId);
    for (const role of roles) {
      const hasRole = member.roles.cache.has(role.roleId);
      if (currentStreak >= role.threshold && !hasRole) {
        await member.roles.add(role.roleId).catch(() => undefined);
        await prisma.auditLog
          .create({
            data: {
              guildId,
              action: "ACTIVITY_ROLE_ASSIGNED",
              targetType: "USER",
              targetId: userId,
              details: { roleId: role.roleId, type: "STREAK", threshold: role.threshold },
            },
          })
          .catch(() => undefined);
        await this.announce(guildId, member, role.roleId, "STREAK");
      } else if (
        currentStreak < role.threshold &&
        hasRole &&
        highestEarned < role.threshold
      ) {
        await member.roles.remove(role.roleId).catch(() => undefined);
        await prisma.auditLog
          .create({
            data: {
              guildId,
              action: "ACTIVITY_ROLE_REMOVED",
              targetType: "USER",
              targetId: userId,
              details: { roleId: role.roleId, type: "STREAK", threshold: role.threshold },
            },
          })
          .catch(() => undefined);
      }
    }
  }

  async recalcGuild(
    guildId: string,
  ): Promise<{ ok: boolean; reason?: string }> {
    const guild = await prisma.guild.findUnique({
      where: { id: guildId },
      select: {
        activityEnabled: true,
        activityMinDailyMessages: true,
        activityStreakTolerance: true,
      },
    });
    if (!guild?.activityEnabled) {
      return { ok: false, reason: "El sistema de actividad no esta activado" };
    }
    const minDaily = guild.activityMinDailyMessages || 10;
    const tolerance = guild.activityStreakTolerance || 1;
    const stats = await prisma.memberStats.findMany({
      where: { guildId },
      select: { userId: true, longestStreak: true, lastActiveDay: true },
    });
    for (const stat of stats) {
      const { streak, lastActive } = await this.computeStreak(
        guildId,
        stat.userId,
        minDaily,
        tolerance,
      );
      const longest = Math.max(stat.longestStreak, streak);
      await prisma.memberStats
        .update({
          where: {
            guildId_userId: { guildId, userId: stat.userId },
          },
          data: {
            currentStreak: streak,
            longestStreak: longest,
            lastActiveDay: lastActive ?? stat.lastActiveDay,
          },
        })
        .catch(() => undefined);
      await this.checkStreakRoles(guildId, stat.userId, streak);
      await this.announceStreakMilestone(
        guildId,
        stat.userId,
        streak,
        streak > stat.longestStreak,
      );
    }
    return { ok: true };
  }

  async runDailyJob(): Promise<void> {
    const guilds = await prisma.guild.findMany({
      where: { activityEnabled: true },
      select: { id: true, activityMinDailyMessages: true, activityStreakTolerance: true },
    });
    for (const guild of guilds) {
      const minDaily = guild.activityMinDailyMessages || 10;
      const tolerance = guild.activityStreakTolerance || 1;
      const stats = await prisma.memberStats.findMany({
        where: { guildId: guild.id },
        select: { userId: true, longestStreak: true, lastActiveDay: true },
      });
      for (const stat of stats) {
        const { streak, lastActive } = await this.computeStreak(
          guild.id,
          stat.userId,
          minDaily,
          tolerance,
        );
        const longest = Math.max(stat.longestStreak, streak);
        await prisma.memberStats
          .update({
            where: { guildId_userId: { guildId: guild.id, userId: stat.userId } },
            data: {
              currentStreak: streak,
              longestStreak: longest,
              lastActiveDay: lastActive ?? stat.lastActiveDay,
            },
          })
          .catch(() => undefined);
        await this.checkStreakRoles(guild.id, stat.userId, streak);
        await this.announceStreakMilestone(
          guild.id,
          stat.userId,
          streak,
          streak > stat.longestStreak,
        );
      }
    }
  }

  private async payWeeklyPrizes(
    guildId: string,
    topStreaks: Array<{ userId: string; currentStreak: number; totalMessages: number }>,
    channel: TextChannel,
  ): Promise<void> {
    const paid: string[] = [];
    for (let index = 0; index < WEEKLY_PRIZE_COINS.length; index += 1) {
      const entry = topStreaks[index];
      if (!entry || entry.totalMessages <= 0) {
        continue;
      }
      const coins = WEEKLY_PRIZE_COINS[index];
      const granted = await economyService
        .grant(guildId, entry.userId, coins, "COINS", "EVENT_REWARD", {
          reason: "premio-semanal-actividad",
          position: index + 1,
          streak: entry.currentStreak,
        })
        .then(() => true)
        .catch(() => false);
      if (granted) {
        paid.push(`**${index + 1}.** <@${entry.userId}> gana **${coins} monedas**`);
      }
    }
    if (paid.length === 0) {
      return;
    }
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle("Premios semanales de actividad")
      .setDescription(
        `El top de rachas de esta semana cobra su premio. La semana que viene el podio esta libre:\n${paid.join("\n")}`,
      )
      .setTimestamp(new Date());
    await channel
      .send({ embeds: [embed], allowedMentions: { users: [] } })
      .catch(() => undefined);
  }

  async runWeeklyJob(
    guildId?: string,
  ): Promise<{ ok: boolean; reason?: string; announced: number }> {
    const where = guildId
      ? { id: guildId, activityWeeklyEnabled: true }
      : { activityWeeklyEnabled: true };
    const guilds = await prisma.guild.findMany({
      where,
      select: { id: true, activityAnnounceChannelId: true },
    });
    let announced = 0;
    for (const guild of guilds) {
      if (!guild.activityAnnounceChannelId) {
        continue;
      }
      const client = getClient();
      const discordGuild = await client.guilds
        .fetch(guild.id)
        .catch(() => null);
      if (!discordGuild) {
        continue;
      }
      const channel = await discordGuild.channels
        .fetch(guild.activityAnnounceChannelId)
        .catch(() => null);
      if (!channel?.isSendable()) {
        continue;
      }
      const [topMessages, topStreaks] = await Promise.all([
        prisma.memberStats.findMany({
          where: { guildId: guild.id },
          orderBy: [{ totalMessages: "desc" }, { currentStreak: "desc" }],
          take: 5,
        }),
        prisma.memberStats.findMany({
          where: { guildId: guild.id },
          orderBy: [{ currentStreak: "desc" }, { totalMessages: "desc" }],
          take: 5,
        }),
      ]);
      const messagesLines =
        topMessages.length === 0
          ? "Sin datos aun."
          : topMessages
              .map(
                (entry, index) =>
                  `${index + 1}. <@${entry.userId}> - ${entry.totalMessages} mensajes (racha ${entry.currentStreak})`,
              )
              .join("\n");
      const streakLines =
        topStreaks.length === 0
          ? "Sin datos aun."
          : topStreaks
              .map(
                (entry, index) =>
                  `${index + 1}. <@${entry.userId}> - racha ${entry.currentStreak} dias (${entry.totalMessages} mensajes)`,
              )
              .join("\n");
      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle("Ranking de actividad")
        .setDescription(
          "Top 5 por mensajes totales y por racha actual del servidor.",
        )
        .addFields(
          { name: "Por mensajes", value: messagesLines },
          { name: "Por racha", value: streakLines },
        )
        .setTimestamp(new Date());
      await channel
        .send({ embeds: [embed], allowedMentions: { users: [] } })
        .catch(() => undefined);
      await this.payWeeklyPrizes(guild.id, topStreaks, channel as TextChannel);
      await prisma.auditLog
        .create({
          data: {
            guildId: guild.id,
            actorId: null,
            action: "ACTIVITY_WEEKLY_ANNOUNCED",
            targetType: "GUILD",
            targetId: guild.id,
          },
        })
        .catch(() => undefined);
      announced += 1;
    }
    return { ok: true, announced };
  }

  async myStats(
    guildId: string,
    userId: string,
  ): Promise<{
    totalMessages: number;
    currentStreak: number;
    longestStreak: number;
    lastActiveDay: string | null;
    nextMessagesRole: { roleId: string; threshold: number } | null;
    nextStreakRole: { roleId: string; threshold: number } | null;
  }> {
    const stats = await prisma.memberStats.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    const [messagesRoles, streakRoles] = await Promise.all([
      prisma.activityRole.findMany({
        where: { guildId, type: "MESSAGES" },
        orderBy: { threshold: "asc" },
      }),
      prisma.activityRole.findMany({
        where: { guildId, type: "STREAK" },
        orderBy: { threshold: "asc" },
      }),
    ]);
    const total = stats?.totalMessages ?? 0;
    const currentStreak = stats?.currentStreak ?? 0;
    const nextMessagesRole =
      messagesRoles.find((role) => role.threshold > total) ?? null;
    const nextStreakRole =
      streakRoles.find((role) => role.threshold > currentStreak) ?? null;
    return {
      totalMessages: total,
      currentStreak,
      longestStreak: stats?.longestStreak ?? 0,
      lastActiveDay: stats?.lastActiveDay ?? null,
      nextMessagesRole: nextMessagesRole
        ? { roleId: nextMessagesRole.roleId, threshold: nextMessagesRole.threshold }
        : null,
      nextStreakRole: nextStreakRole
        ? { roleId: nextStreakRole.roleId, threshold: nextStreakRole.threshold }
        : null,
    };
  }

  async runSetup(
    guildId: string,
  ): Promise<{
    ok: boolean;
    reason?: string;
    created: string[];
    existing: string[];
    registered: number;
    assigned: number;
    announceChannelId?: string;
  }> {
    const sync = await this.syncDefaultRoles(guildId, { assignMembers: true });
    if (!sync.ok) {
      return {
        ok: false,
        reason: sync.reason,
        created: [],
        existing: [],
        registered: 0,
        assigned: 0,
      };
    }
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return {
        ok: false,
        reason: "No tengo acceso al servidor",
        created: sync.created,
        existing: sync.existing,
        registered: sync.registered,
        assigned: sync.assigned,
      };
    }
    await prisma.guild
      .update({ where: { id: guildId }, data: { activityEnabled: true } })
      .catch(() => undefined);

    let announceChannelId: string | undefined;
    await guild.channels.fetch().catch(() => undefined);
    const guildRow = await prisma.guild
      .findUnique({ where: { id: guildId } })
      .catch(() => null);
    const style = parseChannelStyle(guildRow?.channelStyle);
    const announceName =
      style?.activityAnnounceName ?? ACTIVITY_ANNOUNCE_CHANNEL_NAME;
    const existingAnnounce = guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === announceName.toLowerCase(),
    );
    if (existingAnnounce) {
      announceChannelId = existingAnnounce.id;
    } else {
      const channel = await guild.channels
        .create({
          name: announceName,
          type: ChannelType.GuildText,
          reason: "Setup de actividad",
        })
        .catch(() => null);
      if (channel) {
        announceChannelId = channel.id;
        await setChannelOverwrites(
          channel as GuildChannel,
          style?.activityAnnounceOverwrites?.length
            ? snapshotsToOverwrites(style.activityAnnounceOverwrites)
            : suggestionChannelOverwrites(guild),
        ).catch(() => undefined);
        if (
          style?.activityAnnounceTopic != null &&
          "setTopic" in channel &&
          typeof channel.setTopic === "function"
        ) {
          await channel
            .setTopic(style.activityAnnounceTopic)
            .catch(() => undefined);
        }
      }
    }
    if (announceChannelId) {
      await prisma.guild
        .update({
          where: { id: guildId },
          data: { activityAnnounceChannelId: announceChannelId },
        })
        .catch(() => undefined);
    }

    return {
      ok: true,
      created: sync.created,
      existing: sync.existing,
      registered: sync.registered,
      assigned: sync.assigned,
      announceChannelId,
    };
  }
}
