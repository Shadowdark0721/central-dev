import { prisma } from "@central-dev/db";
import { EmbedBuilder, type TextChannel } from "discord.js";
import { EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

const CONFIG_TTL_MS = 60_000;
const BUCKET_WINDOW_MS = 60_000;
const BUCKET_MAX = 8;
const DEDUPE_TTL_MS = 120_000;

const GAME_LABELS: Record<string, string> = {
  COINFLIP: "Cara o cruz",
  DICE: "Dado",
  HIGHERLOWER: "Mayor o menor",
  CRASH: "Crash",
  MINES: "Minas",
  BLACKJACK: "Blackjack",
  ROULETTE: "Ruleta",
  FISHING: "Pesca",
  TRIVIA: "Trivia",
  DUNGEON: "Mazmorra",
};

export interface FeedPublishInput {
  content?: string;
  embeds: EmbedBuilder[];
  mentions?: string[];
  dedupeKey?: string;
}

export class CommunityFeedService {
  private configCache = new Map<
    string,
    { channelId: string | null; checkedAt: number }
  >();
  private buckets = new Map<string, number[]>();
  private dedupe = new Map<string, number>();

  async channelFor(guildId: string): Promise<string | null> {
    const cached = this.configCache.get(guildId);
    if (cached && Date.now() - cached.checkedAt < CONFIG_TTL_MS) {
      return cached.channelId;
    }
    const guild = await prisma.guild
      .upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      })
      .catch(() => null);
    const channelId =
      guild?.activityAnnounceChannelId ?? guild?.xpAnnounceChannelId ?? null;
    this.configCache.set(guildId, { channelId, checkedAt: Date.now() });
    return channelId;
  }

  invalidate(guildId?: string): void {
    if (guildId) {
      this.configCache.delete(guildId);
      return;
    }
    this.configCache.clear();
  }

  private allow(guildId: string): boolean {
    const now = Date.now();
    const stamps = (this.buckets.get(guildId) ?? []).filter(
      (stamp) => now - stamp < BUCKET_WINDOW_MS,
    );
    if (stamps.length >= BUCKET_MAX) {
      this.buckets.set(guildId, stamps);
      return false;
    }
    stamps.push(now);
    this.buckets.set(guildId, stamps);
    if (this.buckets.size > 500) {
      for (const [key, value] of this.buckets) {
        if (value.every((stamp) => now - stamp >= BUCKET_WINDOW_MS)) {
          this.buckets.delete(key);
        }
      }
    }
    return true;
  }

  private seenRecently(key: string): boolean {
    const now = Date.now();
    const last = this.dedupe.get(key);
    if (last !== undefined && now - last < DEDUPE_TTL_MS) {
      return true;
    }
    this.dedupe.set(key, now);
    if (this.dedupe.size > 2000) {
      for (const [entryKey, stamp] of this.dedupe) {
        if (now - stamp >= DEDUPE_TTL_MS) {
          this.dedupe.delete(entryKey);
        }
      }
    }
    return false;
  }

  async publish(guildId: string, input: FeedPublishInput): Promise<boolean> {
    if (input.dedupeKey && this.seenRecently(`${guildId}:${input.dedupeKey}`)) {
      return false;
    }
    const channelId = await this.channelFor(guildId);
    if (!channelId) {
      return false;
    }
    if (!this.allow(guildId)) {
      return false;
    }
    try {
      const client = getClient();
      const guild = await client.guilds.fetch(guildId);
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel || !channel.isTextBased()) {
        return false;
      }
      await (channel as TextChannel).send({
        content: input.content,
        embeds: input.embeds,
        allowedMentions: input.mentions
          ? { users: input.mentions }
          : { parse: [] },
      });
      return true;
    } catch (err) {
      logger.warn({ err, guildId }, "No se pudo publicar en el feed comunitario");
      return false;
    }
  }

  async levelUp(
    guildId: string,
    userId: string,
    level: number,
    xp?: { xp: number; xpNeeded: number; position: number; total: number },
  ): Promise<boolean> {
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle(`Subida de nivel: ${level}`)
      .setDescription(
        `<@${userId}> acumula XP hablando en el servidor y llegó al nivel **${level}**.`,
      );
    if (xp) {
      embed.addFields(
        {
          name: "Progreso",
          value: `${xp.xp}/${xp.xpNeeded} XP hacia el nivel ${level + 1}`,
          inline: true,
        },
        { name: "Ranking", value: `#${xp.position} de ${xp.total}`, inline: true },
      );
    }
    return this.publish(guildId, {
      embeds: [embed],
      mentions: [userId],
      dedupeKey: `level:${userId}:${level}`,
    });
  }

  async achievement(
    guildId: string,
    userId: string,
    achievement: {
      name: string;
      description: string | null;
      rewardCoins?: number;
      rewardGems?: number;
    },
  ): Promise<boolean> {
    const rewards: string[] = [];
    if (achievement.rewardCoins && achievement.rewardCoins > 0) {
      rewards.push(`${achievement.rewardCoins} monedas`);
    }
    if (achievement.rewardGems && achievement.rewardGems > 0) {
      rewards.push(`${achievement.rewardGems} gemas`);
    }
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(`Logro desbloqueado: ${achievement.name}`)
      .setDescription(
        achievement.description
          ? `<@${userId}> desbloqueó **${achievement.name}**.\n${achievement.description}`
          : `<@${userId}> desbloqueó **${achievement.name}**.`,
      );
    if (rewards.length > 0) {
      embed.addFields({ name: "Recompensa", value: rewards.join(" + "), inline: true });
    }
    return this.publish(guildId, {
      embeds: [embed],
      mentions: [userId],
      dedupeKey: `achievement:${userId}:${achievement.name}`,
    });
  }

  async perfectDay(
    guildId: string,
    userId: string,
    data: { quests: number; coins: number; gems: number },
  ): Promise<boolean> {
    const rewards: string[] = [];
    if (data.coins > 0) rewards.push(`${data.coins} monedas`);
    if (data.gems > 0) rewards.push(`${data.gems} gemas`);
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle("Día perfecto")
      .setDescription(
        `<@${userId}> completó las ${data.quests} misiones diarias de hoy.`,
      );
    if (rewards.length > 0) {
      embed.addFields({
        name: "Recompensa total del día",
        value: rewards.join(" + "),
        inline: true,
      });
    }
    return this.publish(guildId, {
      embeds: [embed],
      mentions: [userId],
      dedupeKey: `perfect:${userId}:${new Date().toISOString().slice(0, 10)}`,
    });
  }

  async streak(
    guildId: string,
    userId: string,
    data: { days: number; milestone: number },
  ): Promise<boolean> {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(`Racha de ${data.milestone} días`)
      .setDescription(
        `<@${userId}> lleva **${data.days} días seguidos** activo. No cortes la racha.`,
      );
    return this.publish(guildId, {
      embeds: [embed],
      mentions: [userId],
      dedupeKey: `streak:${userId}:${data.milestone}`,
    });
  }

  async jackpot(
    guildId: string,
    userId: string,
    data: { game: string; net: number; bet: number },
  ): Promise<boolean> {
    const label = GAME_LABELS[data.game] ?? data.game;
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle(`Jugada grande en ${label}`)
      .setDescription(
        `<@${userId}> apostó ${data.bet} y salió con **${data.net} monedas** de ganancia.`,
      );
    return this.publish(guildId, {
      embeds: [embed],
      mentions: [userId],
      dedupeKey: `jackpot:${userId}`,
    });
  }
}
