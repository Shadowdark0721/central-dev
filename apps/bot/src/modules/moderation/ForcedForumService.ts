import { type Guild, type GuildChannel, type ThreadChannel, ChannelType } from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";

const RESTORE_REASON = "Forced forum name restore";

export class ForcedForumService {
  private inFlight = new Set<string>();

  private key(guildId: string, channelId: string): string {
    return `${guildId}:${channelId}`;
  }

  async getForcedName(guildId: string, channelId: string): Promise<string | null> {
    const row = await prisma.forcedForumName.findUnique({
      where: { guildId_channelId: { guildId, channelId } },
      select: { name: true },
    });
    return row?.name ?? null;
  }

  async list(guildId: string) {
    return prisma.forcedForumName.findMany({
      where: { guildId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async force(
    guild: Guild,
    actorId: string,
    channelId: string,
    name: string,
  ): Promise<{ ok: boolean; message: string }> {
    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, message: "El nombre no puede estar vacio." };
    }
    if (trimmed.length > 100) {
      return { ok: false, message: "El nombre no puede superar 100 caracteres." };
    }

    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel) {
      return { ok: false, message: "No encontre ese canal o hilo en el servidor." };
    }

    const isForumOrThread =
      channel.type === ChannelType.GuildForum ||
      channel.type === ChannelType.PublicThread ||
      channel.type === ChannelType.PrivateThread ||
      channel.type === ChannelType.AnnouncementThread ||
      (channel.parent && channel.parent.type === ChannelType.GuildForum);

    if (!isForumOrThread) {
      return {
        ok: false,
        message: "Solo se puede aplicar a canales de tipo foro o hilos de conversacion.",
      };
    }

    const lockKey = this.key(guild.id, channelId);
    this.inFlight.add(lockKey);
    try {
      if (channel.name !== trimmed) {
        await channel.setName(trimmed, RESTORE_REASON);
      }
    } catch {
      this.inFlight.delete(lockKey);
      return {
        ok: false,
        message: "No pude cambiar el nombre. Verifica que el bot tenga Manage Channels o Manage Threads.",
      };
    } finally {
      setTimeout(() => this.inFlight.delete(lockKey), 2500);
    }

    await prisma.forcedForumName.upsert({
      where: { guildId_channelId: { guildId: guild.id, channelId } },
      create: {
        guildId: guild.id,
        channelId,
        name: trimmed,
        setById: actorId,
      },
      update: {
        name: trimmed,
        setById: actorId,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_FORUM_NAME_SET",
          targetType: "CHANNEL",
          targetId: channelId,
          details: { name: trimmed },
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Nombre forzado para <#${channelId}>: **${trimmed}**`,
    };
  }

  async release(
    guild: Guild,
    actorId: string,
    channelId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.forcedForumName.findUnique({
      where: { guildId_channelId: { guildId: guild.id, channelId } },
    });
    if (!existing) {
      return { ok: false, message: "Ese canal/hilo no tiene un nombre forzado." };
    }

    await prisma.forcedForumName.delete({
      where: { guildId_channelId: { guildId: guild.id, channelId } },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_FORUM_NAME_REMOVED",
          targetType: "CHANNEL",
          targetId: channelId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Nombre forzado liberado para <#${channelId}>.`,
    };
  }

  async onChannelUpdate(
    oldChannel: GuildChannel,
    newChannel: GuildChannel,
  ): Promise<void> {
    if (oldChannel.name === newChannel.name) return;
    const lockKey = this.key(newChannel.guild.id, newChannel.id);
    if (this.inFlight.has(lockKey)) return;

    const forcedName = await this.getForcedName(newChannel.guild.id, newChannel.id);
    if (!forcedName || newChannel.name === forcedName) return;

    await this.restoreName(newChannel, forcedName);
  }

  async onThreadUpdate(
    oldThread: ThreadChannel,
    newThread: ThreadChannel,
  ): Promise<void> {
    if (oldThread.name === newThread.name) return;
    const lockKey = this.key(newThread.guild.id, newThread.id);
    if (this.inFlight.has(lockKey)) return;

    const forcedName = await this.getForcedName(newThread.guild.id, newThread.id);
    if (!forcedName || newThread.name === forcedName) return;

    await this.restoreName(newThread, forcedName);
  }

  private async restoreName(
    channel: GuildChannel | ThreadChannel,
    name: string,
  ): Promise<void> {
    const lockKey = this.key(channel.guild.id, channel.id);
    this.inFlight.add(lockKey);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await channel.setName(name, RESTORE_REASON);
        break;
      } catch (err) {
        if (attempt === 2) {
          logger.warn(
            { err, guildId: channel.guild.id, channelId: channel.id },
            "No se pudo restaurar el nombre forzado del foro/hilo",
          );
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
    setTimeout(() => this.inFlight.delete(lockKey), 2500);
  }
}
