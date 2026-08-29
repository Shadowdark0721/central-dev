import { type Guild, type GuildChannel, type ThreadChannel, ChannelType } from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";
import { isOwnerUser } from "../../util/admin.js";

const RESTORE_REASON = "Forced forum name restore";

export class ForcedForumService {
  private inFlight = new Set<string>();

  private key(guildId: string, id: string): string {
    return `${guildId}:${id}`;
  }

  async getForcedChannelName(guildId: string, channelId: string): Promise<string | null> {
    const row = await prisma.forcedForumName.findUnique({
      where: { guildId_channelId: { guildId, channelId } },
      select: { name: true },
    });
    return row?.name ?? null;
  }

  async getForcedUserName(guildId: string, userId: string): Promise<string | null> {
    const row = await prisma.forcedUserForumName.findUnique({
      where: { guildId_userId: { guildId, userId } },
      select: { name: true },
    });
    return row?.name ?? null;
  }

  async listChannels(guildId: string) {
    return prisma.forcedForumName.findMany({
      where: { guildId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async listUsers(guildId: string) {
    return prisma.forcedUserForumName.findMany({
      where: { guildId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async forceChannel(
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

  async releaseChannel(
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

  async forceUser(
    guild: Guild,
    actorId: string,
    userId: string,
    name: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (isOwnerUser(userId)) {
      return { ok: false, message: "No puedes forzar nombres de foros al dueno del bot." };
    }
    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, message: "El nombre no puede estar vacio." };
    }
    if (trimmed.length > 100) {
      return { ok: false, message: "El nombre no puede superar 100 caracteres." };
    }

    await prisma.forcedUserForumName.upsert({
      where: { guildId_userId: { guildId: guild.id, userId } },
      create: {
        guildId: guild.id,
        userId,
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
          action: "FORCED_USER_FORUM_NAME_SET",
          targetType: "USER",
          targetId: userId,
          details: { name: trimmed },
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Todos los foros e hilos creados por <@${userId}> tendran el nombre forzado: **${trimmed}**`,
    };
  }

  async releaseUser(
    guild: Guild,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.forcedUserForumName.findUnique({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });
    if (!existing) {
      return { ok: false, message: "Ese usuario no tiene un nombre forzado para sus foros." };
    }

    await prisma.forcedUserForumName.delete({
      where: { guildId_userId: { guildId: guild.id, userId } },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId,
          action: "FORCED_USER_FORUM_NAME_REMOVED",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Nombre forzado de foros liberado para <@${userId}>.`,
    };
  }

  async onChannelUpdate(
    oldChannel: GuildChannel,
    newChannel: GuildChannel,
  ): Promise<void> {
    if (oldChannel.name === newChannel.name) return;
    const lockKey = this.key(newChannel.guild.id, newChannel.id);
    if (this.inFlight.has(lockKey)) return;

    const forcedName = await this.getForcedChannelName(newChannel.guild.id, newChannel.id);
    if (forcedName && newChannel.name !== forcedName) {
      await this.restoreName(newChannel, forcedName);
    }
  }

  async onThreadUpdate(
    oldThread: ThreadChannel,
    newThread: ThreadChannel,
  ): Promise<void> {
    if (oldThread.name === newThread.name) return;
    const lockKey = this.key(newThread.guild.id, newThread.id);
    if (this.inFlight.has(lockKey)) return;

    const forcedChannelName = await this.getForcedChannelName(newThread.guild.id, newThread.id);
    if (forcedChannelName && newThread.name !== forcedChannelName) {
      await this.restoreName(newThread, forcedChannelName);
      return;
    }

    const ownerId = newThread.ownerId;
    if (ownerId) {
      const forcedUserName = await this.getForcedUserName(newThread.guild.id, ownerId);
      if (forcedUserName && newThread.name !== forcedUserName) {
        await this.restoreName(newThread, forcedUserName);
      }
    }
  }

  async onThreadCreate(thread: ThreadChannel): Promise<void> {
    let ownerId = thread.ownerId;
    if (!ownerId) {
      try {
        const fetched = await thread.fetch();
        ownerId = fetched.ownerId;
      } catch {
      }
    }
    if (!ownerId) return;

    const forcedUserName = await this.getForcedUserName(thread.guild.id, ownerId);
    if (forcedUserName && thread.name !== forcedUserName) {
      await this.restoreName(thread, forcedUserName);
    }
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
