import { prisma } from "@central-dev/db";
import {
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
} from "discord.js";
import { logger } from "../../logger.js";

export class JoinRoleService {
  async apply(member: GuildMember): Promise<void> {
    const joinRole = await prisma.guildJoinRole.findUnique({
      where: { guildId: member.guild.id },
    });
    if (!joinRole?.enabled) {
      return;
    }

    if (member.user.bot) {
      if (!joinRole.applyToBots || !joinRole.botRoleId) {
        return;
      }
      if (member.roles.cache.has(joinRole.botRoleId)) {
        return;
      }
      if (!this.canAssign(member, joinRole.botRoleId)) {
        return;
      }
      await member.roles.add(joinRole.botRoleId).catch(() => undefined);
      await prisma.auditLog
        .create({
          data: {
            guildId: member.guild.id,
            actorId: member.id,
            action: "ROLE_AUTO_ASSIGNED_BOT",
            targetType: "ROLE",
            targetId: joinRole.botRoleId,
          },
        })
        .catch(() => undefined);
      return;
    }

    if (!joinRole.roleId) {
      return;
    }
    if (member.roles.cache.has(joinRole.roleId)) {
      return;
    }
    if (!this.canAssign(member, joinRole.roleId)) {
      return;
    }

    await member.roles.add(joinRole.roleId).catch(() => undefined);
    await prisma.auditLog
      .create({
        data: {
          guildId: member.guild.id,
          actorId: member.id,
          action: "ROLE_AUTO_ASSIGNED",
          targetType: "ROLE",
          targetId: joinRole.roleId,
        },
      })
      .catch(() => undefined);
  }

  async applyToAll(
    guild: Guild,
  ): Promise<{ ok: boolean; reason?: string; assigned: number; bots: number }> {
    const joinRole = await prisma.guildJoinRole.findUnique({
      where: { guildId: guild.id },
    });
    if (!joinRole?.enabled) {
      return {
        ok: false,
        reason: "El join role no esta habilitado",
        assigned: 0,
        bots: 0,
      };
    }
    await guild.members.fetch().catch(() => undefined);
    const me = guild.members.me;
    if (!me) {
      return {
        ok: false,
        reason: "No tengo permisos para leer los miembros",
        assigned: 0,
        bots: 0,
      };
    }
    let assigned = 0;
    let bots = 0;
    let failed = 0;
    for (const member of guild.members.cache.values()) {
      if (member.user.bot) {
        if (!joinRole.applyToBots || !joinRole.botRoleId) {
          continue;
        }
        if (member.roles.cache.has(joinRole.botRoleId)) {
          continue;
        }
        if (!this.canAssign(member, joinRole.botRoleId)) {
          continue;
        }
        const ok = await member.roles
          .add(joinRole.botRoleId)
          .then(() => true)
          .catch(() => false);
        if (ok) {
          bots += 1;
        } else {
          failed += 1;
        }
        continue;
      }
      if (!joinRole.roleId) {
        continue;
      }
      if (member.roles.cache.has(joinRole.roleId)) {
        continue;
      }
      if (!this.canAssign(member, joinRole.roleId)) {
        continue;
      }
      const ok = await member.roles
        .add(joinRole.roleId)
        .then(() => true)
        .catch(() => false);
      if (ok) {
        assigned += 1;
      } else {
        failed += 1;
      }
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: me.id,
          action: "ROLE_AUTO_ASSIGN_ALL",
          details: { assigned, bots },
        },
      })
      .catch(() => undefined);
    logger.info(
      { guildId: guild.id, assigned, bots, failed },
      "Join role aplicado a todos los miembros",
    );
    if (failed > 0) {
      logger.warn(
        { guildId: guild.id, failed },
        "Algunos miembros no pudieron recibir el join role",
      );
    }
    return { ok: true, assigned, bots };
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
}
