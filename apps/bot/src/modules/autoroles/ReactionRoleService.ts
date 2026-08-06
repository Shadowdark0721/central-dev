import { prisma } from "@central-dev/db";
import {
  EmbedBuilder,
  PermissionFlagsBits,
  type EmojiIdentifierResolvable,
  type Guild,
  type GuildMember,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from "discord.js";
import { EMBED_COLOR, REACTION_ROLE_RATE_LIMIT_MS } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";

type AnyReaction = MessageReaction | PartialMessageReaction;
type AnyUser = User | PartialUser;

export interface ParsedEmoji {
  key: string;
  reactable: string | { name: string; id: string };
}

export function parseEmoji(raw: string): ParsedEmoji {
  const trimmed = raw.trim();
  const custom = /^<a?:(\w+):(\d{17,20})>$/.exec(trimmed);
  if (custom) {
    const name = custom[1];
    const id = custom[2];
    return { key: `${name}:${id}`, reactable: { name, id } };
  }
  const explicit = /^(\w+):(\d{17,20})$/.exec(trimmed);
  if (explicit) {
    const name = explicit[1];
    const id = explicit[2];
    return { key: `${name}:${id}`, reactable: { name, id } };
  }
  return { key: trimmed, reactable: trimmed };
}

export function emojiKey(
  reaction: { emoji: { name: string | null; id: string | null } },
): string {
  const emoji = reaction.emoji;
  return emoji.id ? `${emoji.name}:${emoji.id}` : (emoji.name ?? "");
}

export interface ReactionPublishEntry {
  emoji: string;
  roleId: string;
}

export interface ReactionPublishInput {
  title?: string;
  description?: string;
  color?: number | null;
  entries?: ReactionPublishEntry[];
}

export interface ReactionUpdateInput {
  title?: string | null;
  description?: string | null;
  color?: number | null;
  active?: boolean;
}

export class ReactionRoleService {
  private lastAssignments = new Map<string, number>();

  async onReactionAdd(reaction: AnyReaction, user: AnyUser): Promise<void> {
    await this.apply(reaction, user, true);
  }

  async onReactionRemove(reaction: AnyReaction, user: AnyUser): Promise<void> {
    await this.apply(reaction, user, false);
  }

  async publish(guild: Guild, channelId: string, input: ReactionPublishInput) {
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased()) {
      throw new Error("El canal indicado no es un canal de texto");
    }
    const title = input.title ?? "Elige tu rol";
    const description =
      input.description ?? "Reacciona con un emoji para obtener tu rol.";
    const color = input.color ?? EMBED_COLOR;
    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(title)
      .setDescription(description);
    const message = await channel.send({ embeds: [embed] });
    const row = await prisma.reactionRoleMessage.create({
      data: {
        guildId: guild.id,
        channelId,
        messageId: message.id,
        embedTitle: title,
        embedDescription: description,
        embedColor: color,
      },
    });
    for (const entry of input.entries ?? []) {
      const parsed = parseEmoji(entry.emoji);
      await prisma.reactionRoleEntry.upsert({
        where: {
          messageId_emoji: { messageId: row.id, emoji: parsed.key },
        },
        update: { roleId: entry.roleId },
        create: {
          messageId: row.id,
          emoji: parsed.key,
          roleId: entry.roleId,
        },
      });
      await message
        .react(parsed.reactable as EmojiIdentifierResolvable)
        .catch(() => undefined);
    }
    const published = await prisma.reactionRoleMessage.findUnique({
      where: { id: row.id },
      include: { entries: true },
    });
    if (!published) {
      throw new Error("No se pudo recuperar el mensaje publicado");
    }
    return published;
  }

  async update(guild: Guild, messageId: string, patch: ReactionUpdateInput) {
    const row = await prisma.reactionRoleMessage.findFirst({
      where: { id: messageId, guildId: guild.id },
    });
    if (!row) {
      throw new Error("Mensaje de reaction roles no encontrado");
    }
    const title = patch.title ?? row.embedTitle ?? "Elige tu rol";
    const description =
      patch.description ??
      row.embedDescription ??
      "Reacciona con un emoji para obtener tu rol.";
    const color = patch.color ?? row.embedColor ?? EMBED_COLOR;
    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(title)
      .setDescription(description);
    try {
      const channel = await guild.channels.fetch(row.channelId);
      if (channel?.isTextBased()) {
        const message = await channel.messages.fetch(row.messageId);
        await message.edit({ embeds: [embed] });
      }
    } catch {
      void 0;
    }
    const data: {
      embedTitle: string;
      embedDescription: string;
      embedColor: number;
      active?: boolean;
    } = {
      embedTitle: title,
      embedDescription: description,
      embedColor: color,
    };
    if (patch.active !== undefined) {
      data.active = patch.active;
    }
    const updated = await prisma.reactionRoleMessage.update({
      where: { id: messageId },
      data,
      include: { entries: true },
    });
    if (updated.active) {
      await this.syncReactions(guild, updated).catch(() => undefined);
    }
    return updated;
  }

  private async syncReactions(
    guild: Guild,
    row: {
      channelId: string;
      messageId: string;
      entries: Array<{ emoji: string }>;
    },
  ): Promise<void> {
    try {
      const channel = await guild.channels.fetch(row.channelId);
      if (!channel?.isTextBased()) {
        return;
      }
      const message = await channel.messages.fetch(row.messageId);
      for (const entry of row.entries) {
        const parsed = parseEmoji(entry.emoji);
        await message
          .react(parsed.reactable as EmojiIdentifierResolvable)
          .catch(() => undefined);
      }
    } catch {
      void 0;
    }
  }

  async addEntry(
    messageId: string,
    emojiInput: string,
    roleId: string,
  ): Promise<{ ok: boolean; message: string; key?: string }> {
    const messageRow = await prisma.reactionRoleMessage.findFirst({
      where: { OR: [{ id: messageId }, { messageId }] },
    });
    if (!messageRow) {
      return {
        ok: false,
        message: "No existe un reaction role con ese mensaje.",
      };
    }
    const parsed = parseEmoji(emojiInput);
    const rawKey = emojiInput.trim();
    if (rawKey !== parsed.key) {
      await prisma.reactionRoleEntry.deleteMany({
        where: { messageId: messageRow.id, emoji: rawKey },
      });
    }
    await prisma.reactionRoleEntry.upsert({
      where: {
        messageId_emoji: { messageId: messageRow.id, emoji: parsed.key },
      },
      update: { roleId },
      create: { messageId: messageRow.id, emoji: parsed.key, roleId },
    });
    await this.reactOnMessage(
      messageRow,
      messageRow.messageId,
      parsed.reactable,
    );
    return {
      ok: true,
      message: `Entrada ${parsed.key} -> <@&${roleId}> agregada.`,
      key: parsed.key,
    };
  }

  async removeEntry(
    messageId: string,
    emojiInput: string,
  ): Promise<{ ok: boolean; message: string }> {
    const messageRow = await prisma.reactionRoleMessage.findFirst({
      where: { OR: [{ id: messageId }, { messageId }] },
    });
    if (!messageRow) {
      return { ok: false, message: "No existe ese mensaje de reaction roles." };
    }
    const parsed = parseEmoji(emojiInput);
    const rawKey = emojiInput.trim();
    const deleted = await prisma.reactionRoleEntry.deleteMany({
      where: {
        messageId: messageRow.id,
        emoji: { in: [parsed.key, rawKey] },
      },
    });
    if (deleted.count === 0) {
      return { ok: false, message: "No existe esa entrada." };
    }
    await this.unreactOnMessage(
      messageRow,
      messageRow.messageId,
      parsed.key,
    );
    return { ok: true, message: `Entrada ${parsed.key} eliminada.` };
  }

  private async reactOnMessage(
    messageRow: { channelId: string },
    messageId: string,
    reactable: string | { name: string; id: string },
  ): Promise<void> {
    try {
      const channel = await getClient().channels.fetch(messageRow.channelId);
      if (channel?.isTextBased()) {
        const message = await channel.messages.fetch(messageId);
        await message.react(reactable as EmojiIdentifierResolvable);
      }
    } catch {
      return;
    }
  }

  private async unreactOnMessage(
    messageRow: { channelId: string },
    messageId: string,
    key: string,
  ): Promise<void> {
    try {
      const channel = await getClient().channels.fetch(messageRow.channelId);
      if (channel?.isTextBased()) {
        const message = await channel.messages.fetch(messageId);
        const reaction = message.reactions.cache.find(
          (item) => emojiKey(item) === key,
        );
        if (reaction) {
          await reaction.remove();
        }
      }
    } catch {
      return;
    }
  }

  private async apply(
    reaction: AnyReaction,
    user: AnyUser,
    assign: boolean,
  ): Promise<void> {
    if (user.bot) {
      return;
    }
    if (reaction.partial) {
      await reaction.fetch().catch(() => undefined);
    }
    const message = reaction.message;
    if (!message.guild) {
      return;
    }

    const messageRow = await prisma.reactionRoleMessage.findUnique({
      where: { messageId: message.id },
      include: { entries: true },
    });
    if (!messageRow || !messageRow.active) {
      return;
    }
    const key = emojiKey(reaction);
    const entry = messageRow.entries.find(
      (item) => parseEmoji(item.emoji).key === key,
    );
    if (!entry) {
      return;
    }

    const member = await message.guild.members
      .fetch(user.id)
      .catch(() => null);
    if (!member) {
      return;
    }
    if (!this.canAssign(member, entry.roleId)) {
      return;
    }
    if (!this.consumeRateLimit(member.id)) {
      return;
    }

    if (assign) {
      if (!member.roles.cache.has(entry.roleId)) {
        await member.roles.add(entry.roleId).catch(() => undefined);
        await this.log(member, "ROLE_REACTION_ASSIGNED", entry.roleId);
      }
    } else if (member.roles.cache.has(entry.roleId)) {
      await member.roles.remove(entry.roleId).catch(() => undefined);
      await this.log(member, "ROLE_REACTION_REMOVED", entry.roleId);
    }
  }

  private consumeRateLimit(userId: string): boolean {
    const now = Date.now();
    const last = this.lastAssignments.get(userId) ?? 0;
    if (now - last < REACTION_ROLE_RATE_LIMIT_MS) {
      return false;
    }
    this.lastAssignments.set(userId, now);
    return true;
  }

  private canAssign(member: GuildMember, roleId: string): boolean {
    const me = member.guild.members.me;
    if (!me) {
      return false;
    }
    const target = member.guild.roles.cache.get(roleId);
    if (!target || target.managed) {
      return false;
    }
    return (
      me.roles.highest.position > target.position &&
      me.permissions.has(PermissionFlagsBits.ManageRoles)
    );
  }

  private async log(
    member: GuildMember,
    action: string,
    roleId: string,
  ): Promise<void> {
    await prisma.auditLog
      .create({
        data: {
          guildId: member.guild.id,
          actorId: member.id,
          action,
          targetType: "ROLE",
          targetId: roleId,
        },
      })
      .catch(() => undefined);
  }
}
