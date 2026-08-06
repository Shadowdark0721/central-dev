import { prisma } from "@central-dev/db";
import {
  PermissionFlagsBits,
  type GuildMember,
} from "discord.js";
import { config } from "../env.js";

export async function isGuildAdmin(member: GuildMember): Promise<boolean> {
  if (config.adminRoleIds.includes(member.id)) {
    return true;
  }
  if (member.roles.cache.some((role) => config.adminRoleIds.includes(role.id))) {
    return true;
  }
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return true;
  }
  const adminRoles = await prisma.adminRole.findMany({
    where: { guildId: member.guild.id },
  });
  return adminRoles.some((adminRole) =>
    member.roles.cache.has(adminRole.roleId),
  );
}
