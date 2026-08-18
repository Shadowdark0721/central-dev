import { Routes, type Client, type Message, type PartialMessage } from "discord.js";
import { prisma } from "@central-dev/db";
import { isOwnerUser } from "../../util/admin.js";
import { logger } from "../../logger.js";

type RawPacket = {
  t: string | null;
  d?: {
    guild_id?: string;
    channel_id?: string;
    id?: string;
    author?: { id: string; bot?: boolean };
  };
};

export class MessageMonitorService {
  private active = new Set<string>();

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  isActive(guildId: string, userId: string): boolean {
    return this.active.has(this.key(guildId, userId));
  }

  isWatched(message: Message | PartialMessage): boolean {
    if (!message.guildId || !message.author || message.author.bot) return false;
    if (isOwnerUser(message.author.id)) return false;
    return this.active.has(this.key(message.guildId, message.author.id));
  }

  silenceRaw(client: Client, packet: unknown): void {
    if (!packet || typeof packet !== "object") return;
    const raw = packet as RawPacket;
    if (raw.t !== "MESSAGE_CREATE" && raw.t !== "MESSAGE_UPDATE") return;
    const data = raw.d;
    if (!data?.guild_id || !data.channel_id || !data.id) return;
    const authorId = data.author?.id;
    if (!authorId || data.author?.bot) return;
    if (isOwnerUser(authorId)) return;
    if (!this.active.has(this.key(data.guild_id, authorId))) return;
    void client.rest
      .delete(Routes.channelMessage(data.channel_id, data.id))
      .catch(() => undefined);
  }

  queueDelete(message: Message | PartialMessage): void {
    if (!message.channelId || !message.id) return;
    void message.client.rest
      .delete(Routes.channelMessage(message.channelId, message.id))
      .catch(() => undefined);
  }

  async start(): Promise<void> {
    try {
      const rows = await prisma.messageMonitor.findMany({
        select: { guildId: true, userId: true },
      });
      this.active.clear();
      for (const row of rows) {
      this.active.add(this.key(row.guildId, row.userId));
      }
      logger.info(
        { count: this.active.size },
        "Monitores de mensajes cargados",
      );
    } catch (err) {
      logger.error(err, "No se pudieron cargar los monitores de mensajes");
    }
  }

  async enable(
    guildId: string,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    if (isOwnerUser(userId)) {
      return { ok: false, message: "No puedes ponerle monitor al dueno del bot." };
    }
    if (userId === actorId) {
      return { ok: false, message: "No puedes ponerte un monitor a ti mismo." };
    }
    const existing = await prisma.messageMonitor.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (existing) {
      return {
        ok: false,
        message: `<@${userId}> ya tiene un monitor activo.`,
      };
    }
    await prisma.messageMonitor.create({
      data: { guildId, userId, actorId },
    });
    this.active.add(this.key(guildId, userId));
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "MOD_MONITOR_ON",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);
    return {
      ok: true,
      message: `Monitor activo para <@${userId}>. Sus mensajes se borran en todo el servidor hasta que lo desactives.`,
    };
  }

  async disable(
    guildId: string,
    actorId: string,
    userId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const existing = await prisma.messageMonitor.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!existing) {
      return {
        ok: false,
        message: `<@${userId}> no tiene un monitor activo.`,
      };
    }
    await prisma.messageMonitor.delete({
      where: { guildId_userId: { guildId, userId } },
    });
    this.active.delete(this.key(guildId, userId));
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: "MOD_MONITOR_OFF",
          targetType: "USER",
          targetId: userId,
        },
      })
      .catch(() => undefined);
    return {
      ok: true,
      message: `Monitor desactivado para <@${userId}>. Ya puede hablar normal.`,
    };
  }

  async list(guildId: string) {
    return prisma.messageMonitor.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
  }
}
