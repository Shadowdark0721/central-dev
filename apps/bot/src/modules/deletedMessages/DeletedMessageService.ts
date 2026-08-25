import {
  AuditLogEvent,
  type Guild,
  type Message,
  type PartialMessage,
  type ReadonlyCollection,
} from "discord.js";
import { prisma, Prisma } from "@central-dev/db";
import { DELETED_MESSAGES_RETENTION_DAYS } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { config } from "../../env.js";
import { logger } from "../../logger.js";

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 600;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;
const AUDIT_THROTTLE_MS = 2000;
const BULK_CAPTURE_LIMIT = 100;

interface MessageSnapshot {
  id: string;
  guildId: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  content: string | null;
  messageCreatedAt: Date | null;
  attachments: {
    id: string;
    name: string;
    url: string;
    contentType: string | null;
    size: number;
  }[];
  embeds: Record<string, unknown>[];
  stickers: { id: string; name: string; url: string }[];
  cachedAt: number;
}

interface DeleterSnapshot {
  id: string;
  name: string;
  avatarUrl: string;
}

export class DeletedMessagesService {
  private cache = new Map<string, MessageSnapshot>();
  private deleterCache = new Map<string, DeleterSnapshot>();
  private lastAuditAt = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;

  onMessageCreate(message: Message): void {
    if (!config.deletedMessagesEnabled) {
      return;
    }
    if (!message.guildId || !message.id) {
      return;
    }
    const snapshot = this.buildSnapshot(message);
    if (!snapshot) {
      return;
    }
    this.cache.set(message.id, snapshot);
    if (this.cache.size > CACHE_MAX) {
      this.sweepCache();
    }
  }

  async onMessageDelete(message: Message | PartialMessage): Promise<void> {
    if (!config.deletedMessagesEnabled) {
      return;
    }
    if (!message.guildId || !message.channelId) {
      return;
    }
    const snapshot =
      this.cache.get(message.id ?? "") ?? this.buildSnapshot(message);
    if (!snapshot) {
      return;
    }
    const deleter = await this.resolveDeleter(
      snapshot.guildId,
      snapshot.channelId,
      snapshot.id,
      false,
    );
    await this.saveRecord(snapshot, { kind: "SINGLE", deleter });
  }

  async onMessageBulkDelete(
    messages: ReadonlyCollection<string, Message | PartialMessage>,
  ): Promise<void> {
    if (!config.deletedMessagesEnabled) {
      return;
    }
    const first = messages.first();
    if (!first?.guildId || !first.channelId) {
      return;
    }
    const deleter = await this.resolveDeleter(
      first.guildId,
      first.channelId,
      first.channelId,
      true,
    );
    let captured = 0;
    for (const message of messages.values()) {
      if (captured >= BULK_CAPTURE_LIMIT) {
        break;
      }
      const snapshot =
        this.cache.get(message.id ?? "") ?? this.buildSnapshot(message);
      if (!snapshot) {
        continue;
      }
      await this.saveRecord(snapshot, {
        kind: "BULK",
        bulkCount: messages.size,
        deleter,
      });
      captured += 1;
    }
    if (captured === 0) {
      await this.saveSummaryRecord(first.guildId, first.channelId, {
        bulkCount: messages.size,
        deleter,
        sample: this.sampleBulk(messages),
      });
    }
  }

  async purgeExpired(): Promise<number> {
    const result = await prisma.deletedMessage.deleteMany({
      where: {
        saved: false,
        expiresAt: { lt: new Date() },
      },
    });
    if (result.count > 0) {
      logger.info({ count: result.count }, "Purga de mensajes borrados");
    }
    return result.count;
  }

  async purgeGuild(guildId: string): Promise<number> {
    const result = await prisma.deletedMessage.deleteMany({
      where: { guildId, saved: false },
    });
    return result.count;
  }

  async start(): Promise<void> {
    if (this.timer) {
      return;
    }
    await this.purgeExpired().catch((err) =>
      logger.error(err, "Fallo la purga inicial de mensajes borrados"),
    );
    this.timer = setInterval(() => {
      void this.purgeExpired().catch((err) =>
        logger.error(err, "Fallo la purga de mensajes borrados"),
      );
    }, PURGE_INTERVAL_MS);
    if (typeof this.timer.unref === "function") {
      this.timer.unref();
    }
  }

  private buildSnapshot(
    message: Message | PartialMessage,
  ): MessageSnapshot | null {
    if (!message.id || !message.guildId || !message.channelId) {
      return null;
    }
    const author = message.author;
    if (!author) {
      return null;
    }
    const attachments = message.attachments
      ? [...message.attachments.values()].map((attachment) => ({
          id: attachment.id,
          name: attachment.name,
          url: attachment.url,
          contentType: attachment.contentType ?? null,
          size: attachment.size,
        }))
      : [];
    const embeds = message.embeds
      ? message.embeds.map((embed) => ({
          title: embed.title ?? undefined,
          description: embed.description ?? undefined,
          url: embed.url ?? undefined,
          color: embed.color ?? undefined,
          timestamp: embed.timestamp ?? undefined,
          authorName: embed.author?.name ?? undefined,
          authorIconUrl: embed.author?.iconURL ?? undefined,
          thumbnailUrl: embed.thumbnail?.url ?? undefined,
          imageUrl: embed.image?.url ?? undefined,
          videoUrl: embed.video?.url ?? undefined,
          footerText: embed.footer?.text ?? undefined,
          providerName: embed.provider?.name ?? undefined,
          fields: embed.fields?.length
            ? embed.fields.map((field) => ({
                name: field.name,
                value: field.value,
                inline: field.inline,
              }))
            : undefined,
        }))
      : [];
    const stickers = message.stickers
      ? [...message.stickers.values()].map((sticker) => ({
          id: sticker.id,
          name: sticker.name,
          url: sticker.url,
        }))
      : [];
    return {
      id: message.id,
      guildId: message.guildId,
      channelId: message.channelId,
      authorId: author.id,
      authorName: author.globalName ?? author.username,
      authorAvatarUrl: author.displayAvatarURL({ size: 64 }),
      content:
        message.content && message.content.length > 0 ? message.content : null,
      messageCreatedAt: message.createdAt ?? null,
      attachments,
      embeds,
      stickers,
      cachedAt: Date.now(),
    };
  }

  private async resolveDeleter(
    guildId: string,
    channelId: string,
    targetId: string,
    bulk: boolean,
  ): Promise<DeleterSnapshot | null> {
    const cacheKey = `${guildId}:${bulk ? "b" : "s"}:${targetId}`;
    const cached = this.deleterCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    if (Date.now() - (this.lastAuditAt.get(guildId) ?? 0) < AUDIT_THROTTLE_MS) {
      return null;
    }
    this.lastAuditAt.set(guildId, Date.now());
    try {
      const guild = await getClient().guilds.fetch(guildId);
      const type = bulk
        ? AuditLogEvent.MessageBulkDelete
        : AuditLogEvent.MessageDelete;
      const fetched = await guild.fetchAuditLogs({ type, limit: 8 });
      const entry = fetched.entries.find((item) =>
        bulk ? item.targetId === channelId : item.targetId === targetId,
      );
      const executor = entry?.executor;
      if (!executor) {
        return null;
      }
      const resolved: DeleterSnapshot = {
        id: executor.id,
        name: executor.globalName ?? executor.username ?? executor.id,
        avatarUrl: executor.displayAvatarURL({ size: 64 }),
      };
      this.deleterCache.set(cacheKey, resolved);
      if (this.deleterCache.size > 200) {
        this.sweepDeleterCache();
      }
      return resolved;
    } catch {
      return null;
    }
  }

  private async saveRecord(
    snapshot: MessageSnapshot,
    options: {
      kind: string;
      bulkCount?: number;
      deleter: DeleterSnapshot | null;
    },
  ): Promise<void> {
    const now = new Date();
    try {
      await prisma.deletedMessage.create({
        data: {
          guildId: snapshot.guildId,
          channelId: snapshot.channelId,
          messageId: snapshot.id,
          kind: options.kind,
          bulkCount: options.bulkCount,
          authorId: snapshot.authorId,
          authorName: snapshot.authorName,
          authorAvatarUrl: snapshot.authorAvatarUrl,
          deletedById: options.deleter?.id ?? null,
          deletedByName: options.deleter?.name ?? null,
          deletedByAvatarUrl: options.deleter?.avatarUrl ?? null,
          content: snapshot.content,
          attachmentsJson:
            snapshot.attachments.length > 0
              ? (snapshot.attachments as unknown as Prisma.InputJsonValue)
              : undefined,
          embedsJson:
            snapshot.embeds.length > 0
              ? (snapshot.embeds as unknown as Prisma.InputJsonValue)
              : undefined,
          stickersJson:
            snapshot.stickers.length > 0
              ? (snapshot.stickers as unknown as Prisma.InputJsonValue)
              : undefined,
          messageCreatedAt: snapshot.messageCreatedAt,
          expiresAt: new Date(
            now.getTime() +
              DELETED_MESSAGES_RETENTION_DAYS * 24 * 60 * 60 * 1000,
          ),
        },
      });
    } catch (err) {
      logger.error(
        { err, guildId: snapshot.guildId, messageId: snapshot.id },
        "No se pudo guardar el mensaje borrado",
      );
    }
  }

  private async saveSummaryRecord(
    guildId: string,
    channelId: string,
    options: {
      bulkCount: number;
      deleter: DeleterSnapshot | null;
      sample: string | null;
    },
  ): Promise<void> {
    const now = new Date();
    try {
      await prisma.deletedMessage.create({
        data: {
          guildId,
          channelId,
          kind: "BULK",
          bulkCount: options.bulkCount,
          deletedById: options.deleter?.id ?? null,
          deletedByName: options.deleter?.name ?? null,
          deletedByAvatarUrl: options.deleter?.avatarUrl ?? null,
          content: options.sample,
          expiresAt: new Date(
            now.getTime() +
              DELETED_MESSAGES_RETENTION_DAYS * 24 * 60 * 60 * 1000,
          ),
        },
      });
    } catch (err) {
      logger.error({ err, guildId, channelId }, "No se pudo guardar el resumen de borrado masivo");
    }
  }

  private sampleBulk(
    messages: ReadonlyCollection<string, Message | PartialMessage>,
  ): string | null {
    const samples = messages
      .first(5)
      .map((message) => {
        const text =
          message.content && message.content.length > 0
            ? message.content
            : message.attachments && message.attachments.size > 0
              ? "(adjuntos)"
              : message.stickers && message.stickers.size > 0
                ? "(sticker)"
                : null;
        return text ? text.slice(0, 120) : null;
      })
      .filter((value): value is string => value !== null);
    return samples.length > 0 ? samples.join("\n") : null;
  }

  private sweepCache(): void {
    const now = Date.now();
    if (this.cache.size > CACHE_MAX) {
      const stale = [...this.cache.entries()].filter(
        ([, snapshot]) => now - snapshot.cachedAt > CACHE_TTL_MS,
      );
      for (const [id] of stale) {
        this.cache.delete(id);
      }
    }
    if (this.cache.size > CACHE_MAX) {
      const sorted = [...this.cache.entries()].sort(
        (a, b) => a[1].cachedAt - b[1].cachedAt,
      );
      const excess = this.cache.size - CACHE_MAX;
      for (let index = 0; index < excess; index += 1) {
        this.cache.delete(sorted[index][0]);
      }
    }
  }

  private sweepDeleterCache(): void {
    const excess = this.deleterCache.size - 200;
    if (excess <= 0) {
      return;
    }
    const keys = [...this.deleterCache.keys()];
    for (let index = 0; index < excess; index += 1) {
      this.deleterCache.delete(keys[index]);
    }
  }
}
