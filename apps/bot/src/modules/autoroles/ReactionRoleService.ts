import { prisma } from "@central-dev/db";
import {
  PermissionFlagsBits,
  type GuildMember,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from "discord.js";
import { REACTION_ROLE_RATE_LIMIT_MS } from "@central-dev/shared";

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

export class ReactionRoleService {
  private lastAssignments = new Map<string, number>();

  async onReactionAdd(reaction: AnyReaction, user: AnyUser): Promise<void> {
    await this.apply(reaction, user, true);
  }

  async onReactionRemove(reaction: AnyReaction, user: AnyUser): Promise<void> {
    await this.apply(reaction, user, false);
  }

  async addEntry(
    messageId: string,
    emojiInput: string,
    roleId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const messageRow = await prisma.reactionRoleMessage.findUnique({
      where: { messageId },
    });
    if (!messageRow) {
      return {
        ok: false,
        message: "No existe un reaction role con ese mensaje.",
      };
    }
    const parsed = parseEmoji(emojiInput);
    await prisma.reactionRoleEntry.upsert({
      where: {
        messageId_emoji: { messageId, emoji: parsed.key },
      },
      update: { roleId },
      create: { messageId, emoji: parsed.key, roleId },
    });
    return {
      ok: true,
      message: `Entrada ${parsed.key} -> <@&${roleId}> agregada.`,
    };
  }

  async removeEntry(
    messageId: string,
    emojiInput: string,
  ): Promise<{ ok: boolean; message: string }> {
    const parsed = parseEmoji(emojiInput);
    const deleted = await prisma.reactionRoleEntry.deleteMany({
      where: { messageId, emoji: parsed.key },
    });
    if (deleted.count === 0) {
      return { ok: false, message: "No existe esa entrada." };
    }
    return { ok: true, message: `Entrada ${parsed.key} eliminada.` };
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

    const entry = await prisma.reactionRoleEntry.findFirst({
      where: { messageId: message.id, emoji: emojiKey(reaction) },
      include: { message: true },
    });
    if (!entry || !entry.message.active) {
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
