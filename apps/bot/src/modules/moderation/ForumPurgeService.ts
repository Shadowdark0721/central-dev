import { type ThreadChannel, ChannelType } from "discord.js";
import { prisma } from "@central-dev/db";
import { logger } from "../../logger.js";
import { isOwnerUser } from "../../util/admin.js";

const DELETE_REASON = "Forum purge target auto-delete";

export class ForumPurgeService {
  async isTarget(guildId: string, userId: string): Promise<boolean> {
    const row = await prisma.forumPurgeTarget.findUnique({
      where: { guildId_userId: { guildId, userId } },
      select: { id: true },
    });
    return row !== null;
  }

  async list(guildId: string) {
    return prisma.forumPurgeTarget.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
  }

  async enable(
    guildId: string,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (isOwnerUser(userId)) {
      return { ok: false, message: "No puedes activar auto-borrado de foros al dueno del bot." };
    }
    if (userId === actorId) {
      return { ok: false, message: "No puedes ponerte auto-borrado de foros a ti mismo." };
    }

    await prisma.forumPurgeTarget.upsert({
      where: { guildId_userId: { guildId, userId } },
      create: { guildId, userId, actorId },
      update: { actorId },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "FORUM_PURGE_TARGET_ON",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Auto-borrado de foros/hilos activado para <@${userId}>. Apenas cree un post de foro o hilo sera eliminado de inmediato.`,
    };
  }

  async disable(
    guildId: string,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.forumPurgeTarget.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!existing) {
      return { ok: false, message: `<@${userId}> no tiene auto-borrado de foros activo.` };
    }

    await prisma.forumPurgeTarget.delete({
      where: { guildId_userId: { guildId, userId } },
    });

    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "FORUM_PURGE_TARGET_OFF",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);

    return {
      ok: true,
      message: `Auto-borrado de foros desactivado para <@${userId}>.`,
    };
  }

  async onThreadCreate(thread: ThreadChannel): Promise<void> {
    const guild = thread.guild;
    if (!guild) return;

    let ownerId = thread.ownerId;
    if (!ownerId) {
      try {
        const fetched = await thread.fetch();
        ownerId = fetched.ownerId;
      } catch {
      }
    }

    if (!ownerId) return;

    const isTarget = await this.isTarget(guild.id, ownerId);
    if (!isTarget) return;

    const isForumPost =
      thread.parent?.type === ChannelType.GuildForum ||
      thread.type === ChannelType.PublicThread ||
      thread.type === ChannelType.PrivateThread ||
      thread.type === ChannelType.AnnouncementThread;

    if (!isForumPost) return;

    try {
      await thread.delete(DELETE_REASON);
      logger.info(
        { guildId: guild.id, userId: ownerId, threadId: thread.id, threadName: thread.name },
        "Foro/hilo de usuario objetivo eliminado automaticamente",
      );
      await prisma.auditLog
        .create({
          data: {
            guildId: guild.id,
            actorId: "system",
            action: "FORUM_PURGE_AUTO_DELETED",
            targetType: "CHANNEL",
            targetId: thread.id,
            details: { ownerId, threadName: thread.name, parentId: thread.parentId },
          },
        })
        .catch(() => undefined);
    } catch (err) {
      logger.warn(
        { err, guildId: guild.id, userId: ownerId, threadId: thread.id },
        "No se pudo eliminar el foro/hilo del usuario objetivo",
      );
    }
  }
}
