import { prisma } from "@central-dev/db";
import { ChannelType, type Guild, type VoiceChannel } from "discord.js";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

const SYNC_INTERVAL_MS = 60_000;

export class VoiceCounterService {
  private syncTimer: NodeJS.Timeout | null = null;

  start(): void {
    if (this.syncTimer) {
      return;
    }
    this.syncTimer = setInterval(() => {
      void this.syncAll().catch((err) =>
        logger.error(err, "Fallo el sync de contadores de voz"),
      );
    }, SYNC_INTERVAL_MS);
  }

  private async createChannel(
    guild: Guild,
    label: string,
    counterType: string,
    roleId?: string,
  ): Promise<{ ok: boolean; error?: string; channelId?: string }> {
    const safeLabel = label.trim().slice(0, 60);
    if (!safeLabel) {
      return { ok: false, error: "El nombre del contador no puede estar vacio." };
    }
    const baseName = `${safeLabel}: 0`;
    const channel = await guild.channels
      .create({
        name: baseName.slice(0, 100),
        type: ChannelType.GuildVoice,
        reason: "Contador en vivo",
      })
      .catch((err) => {
        logger.error(err, "Fallo creando el canal de contador");
        return null;
      });
    if (!channel) {
      return { ok: false, error: "No se pudo crear el canal de voz." };
    }
    await prisma.voiceCounter
      .create({
        data: {
          guildId: guild.id,
          channelId: channel.id,
          label: safeLabel,
          counterType: counterType as "MEMBERS" | "ONLINE" | "ROLE",
          roleId: roleId ?? null,
          enabled: true,
        },
      })
      .catch(() => undefined);
    return { ok: true, channelId: channel.id };
  }

  async setup(
    guildId: string,
    counters: Array<{ label: string; counterType: string; roleId?: string }>,
  ): Promise<{
    ok: boolean;
    error?: string;
    created: number;
    channelIds: string[];
  }> {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return { ok: false, error: "No tengo acceso al servidor.", created: 0, channelIds: [] };
    }
    const channelIds: string[] = [];
    for (const counter of counters) {
      const result = await this.createChannel(
        guild,
        counter.label,
        counter.counterType,
        counter.roleId,
      );
      if (result.ok && result.channelId) {
        channelIds.push(result.channelId);
      }
    }
    if (channelIds.length === 0) {
      return { ok: false, error: "No se pudo crear ningun contador.", created: 0, channelIds: [] };
    }
    await this.syncAll().catch(() => undefined);
    return { ok: true, created: channelIds.length, channelIds };
  }

  async remove(guildId: string, channelId: string): Promise<{ ok: boolean }> {
    await prisma.voiceCounter.deleteMany({
      where: { guildId, channelId },
    });
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    const channel = guild?.channels.cache.get(channelId);
    if (channel && "delete" in channel && typeof channel.delete === "function") {
      await (channel as VoiceChannel).delete("Contador eliminado").catch(() => undefined);
    }
    return { ok: true };
  }

  async toggle(
    guildId: string,
    channelId: string,
    enabled: boolean,
  ): Promise<{ ok: boolean }> {
    await prisma.voiceCounter.updateMany({
      where: { guildId, channelId },
      data: { enabled },
    });
    return { ok: true };
  }

  async list(guildId: string) {
    return prisma.voiceCounter.findMany({
      where: { guildId },
      orderBy: { createdAt: "asc" },
    });
  }

  private memberList(members: unknown): Array<{
    roles: { cache: { has: (roleId: string) => boolean } };
    presence?: { status?: string } | null;
    user: { bot: boolean };
  }> {
    if (!members) {
      return [];
    }
    const source = members as {
      values?: () => IterableIterator<unknown>;
      [Symbol.iterator]?: () => Iterator<unknown>;
    };
    if (typeof source.values === "function") {
      return [...source.values()] as never;
    }
    if (typeof source[Symbol.iterator] === "function") {
      return [...(source as Iterable<unknown>)] as never;
    }
    return [];
  }

  async countFor(
    guild: Guild,
    counter: { counterType: string; roleId: string | null },
  ): Promise<number> {
    if (counter.counterType === "ROLE" && counter.roleId) {
      const members = await guild.members
        .fetch()
        .catch(() => guild.members.cache);
      return this.memberList(members).filter((member) =>
        member.roles.cache.has(counter.roleId!),
      ).length;
    }
    const members = this.memberList(guild.members.cache);
    if (counter.counterType === "ONLINE") {
      return members.filter((member) => member.presence?.status === "online")
        .length;
    }
    return members.filter((member) => !member.user.bot).length;
  }

  async syncGuild(guildId: string): Promise<void> {
    const client = getClient();
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      return;
    }
    const counters = await this.list(guildId);
    for (const counter of counters) {
      if (!counter.enabled) {
        continue;
      }
      const channel = guild.channels.cache.get(counter.channelId);
      if (!channel || channel.type !== ChannelType.GuildVoice) {
        continue;
      }
      const count = await this.countFor(guild, counter);
      const expected = `${counter.label}: ${count}`.slice(0, 100);
      if (channel.name !== expected) {
        await channel
          .setName(expected, "Contador en vivo")
          .catch(() => undefined);
      }
    }
  }

  async syncAll(): Promise<void> {
    const rows = await prisma.voiceCounter.findMany({
      where: { enabled: true },
      select: { guildId: true },
      distinct: ["guildId"],
    });
    for (const row of rows) {
      await this.syncGuild(row.guildId).catch(() => undefined);
    }
  }

}
