import { prisma } from "@central-dev/db";
import {
  PermissionFlagsBits,
  type GuildMember,
} from "discord.js";

export class JoinRoleService {
  async apply(member: GuildMember): Promise<void> {
    if (member.user.bot) {
      return;
    }

    const joinRole = await prisma.guildJoinRole.findUnique({
      where: { guildId: member.guild.id },
    });
    if (!joinRole?.enabled || !joinRole.roleId) {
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
