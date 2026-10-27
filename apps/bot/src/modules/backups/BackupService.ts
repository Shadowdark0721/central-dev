import { prisma } from "@central-dev/db";
import type { GuildBackup, GuildBackupAsset } from "@central-dev/db";
import { BACKUP_COMPONENTS } from "@central-dev/shared";
import {
  ChannelType,
  type Guild,
  type GuildChannel,
  type Webhook,
} from "discord.js";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";

export interface CaptureOptions {
  components: string[];
  label?: string;
  includeMessages?: boolean;
}

export interface CaptureResult {
  ok: boolean;
  backupId?: string;
  error?: string;
}

export interface ApplyResult {
  createdRoles: number;
  createdChannels: number;
  messagesRestored: number;
}

const VALID_COMPONENTS = new Set(BACKUP_COMPONENTS.map((item) => item.id));
const BACKUP_MESSAGE_LIMIT = 100;
const MAX_ASSET_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ASSET_TOTAL_BYTES = 60 * 1024 * 1024;
const WEBHOOK_NAME = "Restauracion de backup";

interface SavedRole {
  id: string;
  name: string;
  color: number;
  position: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: string;
}

interface SavedOverwrite {
  id: string;
  type: number;
  allow: string;
  deny: string;
}

interface SavedChannel {
  id: string;
  name: string;
  type: number;
  parentId: string | null;
  position: number;
  topic?: string | null;
  nsfw?: boolean;
  permissionOverwrites?: SavedOverwrite[];
  availableTags?: { id: string; name: string }[];
}

interface SavedMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  content: string;
  attachments: { name: string; url: string }[];
  createdAt: string | null;
}

interface SavedMessageGroup {
  channelId: string;
  threadId: string | null;
  threadName: string | null;
  messages: SavedMessage[];
}

interface SavedStructure {
  guild?: { id: string; name: string; iconUrl?: string | null };
  roles?: SavedRole[];
  channels?: SavedChannel[];
  messages?: SavedMessageGroup[];
}

async function downloadAsBase64(url: string): Promise<{
  base64: string;
  contentType: string | null;
} | null> {
  try {
    const head = await fetch(url, { method: "HEAD" }).catch(() => null);
    const declared = Number(head?.headers.get("content-length") ?? 0);
    if (declared > MAX_ASSET_FILE_BYTES) {
      return null;
    }
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_ASSET_FILE_BYTES) {
      return null;
    }
    return {
      base64: buffer.toString("base64"),
      contentType: response.headers.get("content-type"),
    };
  } catch {
    return null;
  }
}

function assetsBytes(assets: { base64: string }[]): number {
  return assets.reduce((total, asset) => total + asset.base64.length, 0);
}

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class BackupService {
  async capture(
    guild: Guild,
    options: CaptureOptions,
  ): Promise<CaptureResult> {
    const selected = new Set(options.components);
    for (const id of selected) {
      if (!VALID_COMPONENTS.has(id)) {
        return { ok: false, error: `Componente invalido: ${id}` };
      }
    }
    if (selected.size === 0) {
      return { ok: false, error: "Elegi al menos un componente." };
    }

    const iconUrl = guild.iconURL?.({ size: 256 }) ?? null;
    const structure: Record<string, unknown> = {
      guild: { id: guild.id, name: guild.name, iconUrl },
      capturedAt: new Date().toISOString(),
    };
    const assets: Omit<GuildBackupAsset, "id" | "backupId" | "createdAt">[] = [];

    if (selected.has("roles")) {
      const roles = await guild.roles.fetch().catch(() => null);
      structure.roles = [...(roles?.values() ?? [])]
        .filter((role) => role.id !== guild.id)
        .map((role) => ({
          id: role.id,
          name: role.name,
          color: role.color,
          position: role.position,
          hoist: role.hoist,
          mentionable: role.mentionable,
          permissions: role.permissions.bitfield.toString(),
          icon: role.iconURL?.({ size: 128 }) ?? null,
        }));
    }

    if (
      selected.has("channels") ||
      selected.has("forums") ||
      options.includeMessages
    ) {
      const channels = await guild.channels.fetch().catch(() => null);
      const rows: Record<string, unknown>[] = [];
      const messageGroups: SavedMessageGroup[] = [];
      for (const channel of channels?.values() ?? []) {
        if (!channel) {
          continue;
        }
        const isForum = channel.type === ChannelType.GuildForum;
        if (isForum && !selected.has("forums") && !options.includeMessages) {
          continue;
        }
        if (!isForum && !selected.has("channels") && !options.includeMessages) {
          continue;
        }
        const base: Record<string, unknown> = {
          id: channel.id,
          name: channel.name,
          type: channel.type,
          parentId: channel.parentId,
          position: channel.position,
          topic: (channel as { topic?: string | null }).topic ?? null,
          nsfw: (channel as { nsfw?: boolean }).nsfw ?? false,
        };
        if (selected.has("perms") && "permissionOverwrites" in channel) {
          const overwrites = (channel as GuildChannel).permissionOverwrites.cache;
          base.permissionOverwrites = [...overwrites.values()].map((entry) => ({
            id: entry.id,
            type: entry.type,
            allow: entry.allow.bitfield.toString(),
            deny: entry.deny.bitfield.toString(),
          }));
        }
        if (isForum) {
          const forum = channel as {
            availableTags?: { id: string; name: string }[];
          };
          base.availableTags = (forum.availableTags ?? []).map((tag) => ({
            id: tag.id,
            name: tag.name,
          }));
        }
        rows.push(base);
        if (options.includeMessages) {
          await this.captureChannelMessages(channel, messageGroups, assets);
        }
      }
      structure.channels = rows;
      if (messageGroups.length > 0) {
        structure.messages = messageGroups;
      }
    }

    if (selected.has("emojis")) {
      const emojis = await guild.emojis.fetch().catch(() => null);
      const rows: Record<string, unknown>[] = [];
      for (const emoji of emojis?.values() ?? []) {
        const downloaded = await downloadAsBase64(emoji.url);
        rows.push({
          id: emoji.id,
          name: emoji.name,
          animated: emoji.animated,
        });
        if (downloaded) {
          assets.push({
            kind: "EMOJI",
            name: `${emoji.name}.${emoji.animated ? "gif" : "png"}`,
            contentType: downloaded.contentType,
            base64: downloaded.base64,
            sizeBytes: Buffer.byteLength(downloaded.base64, "utf8"),
          });
        }
      }
      structure.emojis = rows;
    }

    if (selected.has("stickers")) {
      const stickers = await guild.stickers.fetch().catch(() => null);
      const rows: Record<string, unknown>[] = [];
      for (const sticker of stickers?.values() ?? []) {
        const downloaded = await downloadAsBase64(sticker.url);
        rows.push({
          id: sticker.id,
          name: sticker.name,
          description: sticker.description,
          format: sticker.format,
        });
        if (downloaded) {
          assets.push({
            kind: "STICKER",
            name: `${sticker.name}.png`,
            contentType: downloaded.contentType,
            base64: downloaded.base64,
            sizeBytes: Buffer.byteLength(downloaded.base64, "utf8"),
          });
        }
      }
      structure.stickers = rows;
    }

    if (selected.has("config")) {
      const config = await prisma.guild.findUnique({ where: { id: guild.id } });
      if (config) {
        const { id, createdAt, updatedAt, ...snapshot } = config;
        structure.config = snapshot;
      }
    }

    let iconBase64: string | null = null;
    let iconContentType: string | null = null;
    if (iconUrl) {
      const downloaded = await downloadAsBase64(iconUrl);
      if (downloaded) {
        iconBase64 = downloaded.base64;
        iconContentType = downloaded.contentType;
      }
    }

    const structureJson = JSON.stringify(structure);
    const backup = await prisma.guildBackup.create({
      data: {
        guildId: guild.id,
        label: options.label ?? null,
        components: [...selected] as unknown as never,
        structureJson,
        includeMessages: Boolean(options.includeMessages),
        iconBase64,
        iconContentType,
        sizeBytes: Buffer.byteLength(structureJson, "utf8"),
      },
    });
    if (assets.length > 0) {
      for (let index = 0; index < assets.length; index += 40) {
        const chunk = assets.slice(index, index + 40);
        await prisma.guildBackupAsset.createMany({
          data: chunk.map((asset) => ({
            ...asset,
            backupId: backup.id,
          })),
        });
      }
    }
    return { ok: true, backupId: backup.id };
  }

  private async captureChannelMessages(
    channel: unknown,
    groups: SavedMessageGroup[],
    assets: Omit<GuildBackupAsset, "id" | "backupId" | "createdAt">[],
  ): Promise<void> {
    const anyChannel = channel as {
      id: string;
      type: number;
      isTextBased?: () => boolean;
      messages?: { fetch: (opts?: unknown) => Promise<unknown> };
      threads?: { fetchActive: () => Promise<unknown> };
      name?: string;
    };
    try {
      if (anyChannel.type === ChannelType.GuildForum && anyChannel.threads) {
        const threadList = await this.collectForumThreads(anyChannel.threads);
        for (const thread of threadList) {
          const anyThread = thread as {
            id: string;
            name: string;
            messages?: { fetch: (opts?: unknown) => Promise<unknown> };
          };
          const collected = await this.collectThreadMessages(anyThread);
          if (collected.size === 0) {
            continue;
          }
          await this.mapMessages(
            collected,
            anyChannel.id,
            anyThread.id,
            anyThread.name ?? null,
            assets,
            groups,
          );
        }
        return;
      }
      if (!anyChannel.isTextBased?.() || !anyChannel.messages?.fetch) {
        return;
      }
      const list = await anyChannel.messages
        .fetch({ limit: BACKUP_MESSAGE_LIMIT })
        .catch(() => null);
      await this.mapMessages(
        list,
        anyChannel.id,
        null,
        null,
        assets,
        groups,
      );
    } catch {
      void 0;
    }
  }

  private async collectForumThreads(threads: unknown): Promise<unknown[]> {
    const manager = threads as {
      fetchActive?: () => Promise<unknown>;
      fetchArchived?: (opts: unknown) => Promise<unknown>;
    };
    const collected: unknown[] = [];
    const active = await manager.fetchActive?.().catch(() => null);
    collected.push(
      ...([...((active as { values?: () => IterableIterator<unknown> } | null)?.values?.() ?? [])]),
    );

    let before: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const batch = await manager
        .fetchArchived?.({ type: "public", limit: 100, before })
        .catch(() => null);
      if (!batch) break;
      const values = [
        ...(((batch as { threads?: { values?: () => IterableIterator<unknown> } }).threads)?.values?.() ??
          []),
      ] as { id: string; archivedAt?: Date | null; createdTimestamp?: number }[];
      if (values.length === 0) break;
      collected.push(...values);
      if (!(batch as { hasMore?: boolean }).hasMore) break;
      const oldest = values[values.length - 1];
      const stamp = oldest.archivedAt ?? (oldest.createdTimestamp ? new Date(oldest.createdTimestamp) : null);
      if (!stamp) break;
      before = stamp.toISOString();
    }
    return collected;
  }

  private async collectThreadMessages(thread: {
    messages?: { fetch: (opts?: unknown) => Promise<unknown> };
  }): Promise<Map<string, unknown>> {
    const collected = new Map<string, unknown>();
    let before: string | undefined;
    for (let page = 0; page < 60; page += 1) {
      const batch = await thread.messages
        ?.fetch({ limit: 100, before })
        .catch(() => null);
      const values = [
        ...(((batch as { values?: () => IterableIterator<{ id: string }> } | null)?.values?.() ?? [])),
      ] as { id: string }[];
      if (values.length === 0) break;
      for (const message of values) {
        collected.set(message.id, message);
      }
      before = values[values.length - 1].id;
      if (values.length < 100) break;
    }
    return collected;
  }

  private async mapMessages(
    list: unknown,
    channelId: string,
    threadId: string | null,
    threadName: string | null,
    assets: Omit<GuildBackupAsset, "id" | "backupId" | "createdAt">[],
    groups: SavedMessageGroup[],
  ): Promise<void> {
    const messages: SavedMessage[] = [];
    const values = (list as {
      values?: () => IterableIterator<unknown>;
    } | null)?.values?.();
    for (const message of [...(values ?? [])]) {
      const anyMessage = message as {
        id: string;
        content?: string | null;
        createdAt?: Date;
        author?: {
          id?: string;
          username?: string;
          displayName?: string;
          displayAvatarURL?: () => string | null;
          avatarURL?: string | null;
        } | null;
        attachments?: {
          values?: () => Iterator<{ name: string; url: string }>;
        };
      };
      const attachments: { name: string; url: string }[] = [];
      const attachmentValues = (anyMessage.attachments as {
        values?: () => IterableIterator<{ name: string; url: string }>;
      } | null)?.values?.();
      for (const attachment of [...(attachmentValues ?? [])]) {
        if (!attachment) {
          continue;
        }
        attachments.push({ name: attachment.name, url: attachment.url });
        if (assetsBytes(assets) >= MAX_ASSET_TOTAL_BYTES) {
          continue;
        }
        const downloaded = await downloadAsBase64(attachment.url);
        if (downloaded) {
          assets.push({
            kind: "ATTACHMENT",
            name: `${channelId}/${attachment.name}`,
            contentType: downloaded.contentType,
            base64: downloaded.base64,
            sizeBytes: Buffer.byteLength(downloaded.base64, "utf8"),
          });
        }
      }
      const author = anyMessage.author;
      messages.push({
        id: anyMessage.id,
        authorId: author?.id ?? "",
        authorName:
          author?.username ?? author?.displayName ?? "Desconocido",
        authorAvatarUrl:
          author?.displayAvatarURL?.() ?? author?.avatarURL ?? null,
        content: anyMessage.content ?? "",
        attachments,
        createdAt: anyMessage.createdAt
          ? new Date(anyMessage.createdAt).toISOString()
          : null,
      });
    }
    if (messages.length === 0) {
      return;
    }
    groups.push({ channelId, threadId, threadName, messages });
  }

  async list(guildId: string): Promise<(GuildBackup & { assets: GuildBackupAsset[] })[]> {
    return prisma.guildBackup.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      include: { assets: true },
    });
  }

  async detail(
    backupId: string,
  ): Promise<(GuildBackup & { assets: GuildBackupAsset[] }) | null> {
    return prisma.guildBackup.findUnique({
      where: { id: backupId },
      include: { assets: true },
    });
  }

  async delete(
    guildId: string,
    backupId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const deleted = await prisma.guildBackup.deleteMany({
      where: { id: backupId, guildId },
    });
    if (deleted.count === 0) {
      return { ok: false, error: "Backup no encontrado." };
    }
    return { ok: true };
  }

  async restore(
    guild: Guild,
    backup: GuildBackup & { assets: GuildBackupAsset[] },
  ): Promise<
    { ok: boolean; error?: string } & Partial<ApplyResult>
  > {
    try {
      const saved = this.parseStructure(backup);
      const result = await this.applyStructure(guild, saved, backup.assets);
      await prisma.auditLog
        .create({
          data: {
            guildId: guild.id,
            action: "BACKUP_RESTORED",
            targetType: "BACKUP",
            targetId: backup.id,
            details: { ...result },
          },
        })
        .catch(() => undefined);
      return { ok: true, ...result };
    } catch (err) {
      logger.error(err, "Fallo la restauracion del backup");
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Fallo la restauracion",
      };
    }
  }

  async cloneToGuild(
    backup: GuildBackup & { assets: GuildBackupAsset[] },
    targetGuild: Guild,
  ): Promise<
    | ({ ok: true } & ApplyResult & { renamed: boolean; iconApplied: boolean })
    | { ok: false; error: string }
  > {
    try {
      const saved = this.parseStructure(backup);
      const result = await this.applyStructure(targetGuild, saved, backup.assets);
      let renamed = false;
      if (backup.label && targetGuild.name !== backup.label) {
        try {
          await targetGuild.setName(backup.label);
          renamed = true;
        } catch {
          void 0;
        }
      }
      let iconApplied = false;
      if (backup.iconBase64) {
        try {
          await targetGuild.setIcon(Buffer.from(backup.iconBase64, "base64"));
          iconApplied = true;
        } catch {
          void 0;
        }
      }
      await prisma.auditLog
        .create({
          data: {
            guildId: backup.guildId,
            action: "BACKUP_CLONED",
            targetType: "BACKUP",
            targetId: backup.id,
            details: { targetGuildId: targetGuild.id, ...result },
          },
        })
        .catch(() => undefined);
      return { ok: true, ...result, renamed, iconApplied };
    } catch (err) {
      logger.error(err, "Fallo el clonado del backup");
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Fallo el clonado",
      };
    }
  }

  private parseStructure(backup: GuildBackup): SavedStructure {
    try {
      return JSON.parse(backup.structureJson ?? "{}") as SavedStructure;
    } catch {
      return {};
    }
  }

  private async applyStructure(
    guild: Guild,
    saved: SavedStructure,
    assets: GuildBackupAsset[],
  ): Promise<ApplyResult> {
    const sourceGuildId = saved.guild?.id ?? null;
    let createdRoles = 0;
    const roleMap = new Map<string, string>();
    for (const role of saved.roles ?? []) {
      try {
        const created = await guild.roles.create({
          name: role.name,
          color: role.color,
          hoist: role.hoist,
          mentionable: role.mentionable,
          permissions: BigInt(role.permissions),
          reason: WEBHOOK_NAME,
        });
        roleMap.set(role.id, created.id);
        createdRoles += 1;
      } catch {
        void 0;
      }
    }
    let createdChannels = 0;
    const channelMap = new Map<string, GuildChannel>();
    const ordered = [...(saved.channels ?? [])].sort((a, b) => {
      const aCategory = a.type === ChannelType.GuildCategory ? 0 : 1;
      const bCategory = b.type === ChannelType.GuildCategory ? 0 : 1;
      return aCategory - bCategory;
    });
    for (const channel of ordered) {
      try {
        const options: Record<string, unknown> = {
          name: channel.name,
          type: channel.type,
          parent: channel.parentId
            ? (channelMap.get(channel.parentId) ?? null)
            : null,
          topic: channel.topic ?? undefined,
          nsfw: channel.nsfw,
          position: channel.position,
        };
        if (
          channel.type === ChannelType.GuildForum &&
          channel.availableTags?.length
        ) {
          options.availableTags = channel.availableTags;
        }
        const created = await guild.channels.create(options as never);
        channelMap.set(channel.id, created);
        createdChannels += 1;
        if (channel.permissionOverwrites?.length) {
          const entries = channel.permissionOverwrites
            .map((overwrite) => {
              let id = overwrite.id;
              if (sourceGuildId && overwrite.id === sourceGuildId) {
                id = guild.id;
              } else {
                const mapped = roleMap.get(overwrite.id);
                if (!mapped) {
                  return null;
                }
                id = mapped;
              }
              return {
                id,
                type: overwrite.type as never,
                allow: BigInt(overwrite.allow),
                deny: BigInt(overwrite.deny),
              };
            })
            .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
          await created.permissionOverwrites
            .set(entries)
            .catch(() => undefined);
        }
      } catch {
        void 0;
      }
    }
    for (const asset of assets) {
      try {
        const buffer = Buffer.from(asset.base64, "base64");
        if (asset.kind === "EMOJI") {
          await guild.emojis.create({
            attachment: buffer,
            name: asset.name.replace(/\.(png|gif|jpg|jpeg)$/i, ""),
            reason: WEBHOOK_NAME,
          });
        } else if (asset.kind === "STICKER") {
          await guild.stickers.create({
            file: buffer,
            name: asset.name.replace(/\.png$/i, ""),
            tags: "backup",
            reason: WEBHOOK_NAME,
          });
        }
      } catch {
        void 0;
      }
    }
    const messagesRestored = await this.replayMessages(
      guild,
      saved,
      channelMap,
      assets,
    );
    return { createdRoles, createdChannels, messagesRestored };
  }

  private async replayMessages(
    guild: Guild,
    saved: SavedStructure,
    channelMap: Map<string, GuildChannel>,
    assets: GuildBackupAsset[],
  ): Promise<number> {
    let restored = 0;
    for (const group of saved.messages ?? []) {
      const channel = channelMap.get(group.channelId);
      if (!channel) {
        continue;
      }
      let threadId: string | null = null;
      if (group.threadId && group.threadName) {
        try {
          const thread = await (channel as never as {
            threads?: {
              create: (opts: Record<string, unknown>) => Promise<{ id: string }>;
            };
          }).threads?.create({
            name: group.threadName.slice(0, 100),
            autoArchiveDuration: 1440,
          });
          threadId = thread?.id ?? null;
        } catch {
          continue;
        }
      }
      let webhook: Webhook;
      try {
        webhook = await (channel as unknown as {
          createWebhook: (opts: { name: string }) => Promise<Webhook>;
        }).createWebhook({ name: WEBHOOK_NAME });
      } catch {
        continue;
      }
      for (const message of group.messages) {
        const files: { attachment: Buffer; name: string }[] = [];
        for (const attachment of message.attachments) {
          const asset = assets.find(
            (item) =>
              item.kind === "ATTACHMENT" &&
              item.name === `${group.channelId}/${attachment.name}`,
          );
          if (asset) {
            files.push({
              attachment: Buffer.from(asset.base64, "base64"),
              name: attachment.name,
            });
          }
        }
        const payload: Record<string, unknown> = {
          content: message.content || "\u200B",
          username: (message.authorName || "Desconocido").slice(0, 32),
          files,
        };
        if (message.authorAvatarUrl) {
          payload.avatarURL = message.authorAvatarUrl;
        }
        if (threadId) {
          payload.threadId = threadId;
        }
        try {
          await this.sendWithRetry(webhook, payload as never);
          restored += 1;
        } catch {
          void 0;
        }
      }
    }
    return restored;
  }

  private async sendWithRetry(webhook: Webhook, payload: never): Promise<unknown> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await webhook.send(payload);
      } catch (err) {
        const code = (err as { code?: number }).code;
        if (code === 429 && attempt < 4) {
          const retryAfter =
            (err as { retryAfter?: number }).retryAfter ?? 2;
          await sleep(retryAfter * 1000);
          continue;
        }
        throw err;
      }
    }
    return undefined;
  }

  async createSchedule(
    guildId: string,
    input: {
      cron: string;
      components?: string[];
      keepLast?: number;
    },
  ): Promise<{ ok: boolean; id?: string; error?: string }> {
    if (!/^(\d+|\*) (\d+|\*) (\d+|\*) (\d+|\*) (\d+|\*)$/.test(input.cron)) {
      return { ok: false, error: "Cron invalido. Usa 5 campos (min hora dia mes dow)." };
    }
    const created = await prisma.guildBackupSchedule.create({
      data: {
        guildId,
        cron: input.cron,
        components: (input.components ?? ["roles", "channels", "perms", "config"]) as never,
        keepLast: input.keepLast ?? 5,
      },
    });
    return { ok: true, id: created.id };
  }

  async listSchedules(guildId: string) {
    return prisma.guildBackupSchedule.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
  }

  async deleteSchedule(
    guildId: string,
    scheduleId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const deleted = await prisma.guildBackupSchedule.deleteMany({
      where: { id: scheduleId, guildId },
    });
    if (deleted.count === 0) {
      return { ok: false, error: "Schedule no encontrado." };
    }
    return { ok: true };
  }

  async prune(guildId: string, keep: number): Promise<number> {
    const backups = await prisma.guildBackup.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    const toDelete = backups.slice(keep);
    for (const backup of toDelete) {
      await prisma.guildBackup
        .delete({ where: { id: backup.id } })
        .catch(() => undefined);
    }
    return toDelete.length;
  }
}

export function isCronDue(cron: string, date: Date = new Date()): boolean {
  const [minute, hour, day, month, dow] = cron.trim().split(/\s+/);
  const matches = (field: string, value: number): boolean =>
    field === "*" || Number(field) === value;
  return (
    matches(minute, date.getMinutes()) &&
    matches(hour, date.getHours()) &&
    matches(day, date.getDate()) &&
    matches(month, date.getMonth() + 1) &&
    matches(dow, date.getDay())
  );
}

export async function getBotClient() {
  return getClient();
}
