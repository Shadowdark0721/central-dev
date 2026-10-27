import { PermissionFlagsBits, type GuildMember } from "discord.js";
import { prisma } from "@central-dev/db";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { config } from "../env.js";

export function isOwnerUser(userId: string): boolean {
  return OWNER_DISCORD_USER_IDS.includes(userId);
}

export async function canAccessDashboardWrites(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const grant = await prisma.dashboardAccess.findUnique({
    where: {
      guildId_userId: {
        guildId: member.guild.id,
        userId: member.id,
      },
    },
  });
  return grant?.level === "FULL";
}

export async function isGuildAdmin(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) {
    return true;
  }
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

export async function canModerateForums(
  member: GuildMember,
): Promise<boolean> {
  if (await canAccessDashboardWrites(member)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageThreads)) return true;
  return isGuildAdmin(member);
}

export async function canClaimTicket(member: GuildMember): Promise<boolean> {
  if (await isGuildAdmin(member)) return true;
  const staffRoles = await prisma.staffRole.findMany({
    where: { guildId: member.guild.id },
  });
  return staffRoles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canManageTicketMembers(
  member: GuildMember,
  openerId: string,
): Promise<boolean> {
  if (member.id === openerId) return true;
  return canClaimTicket(member);
}

export async function canCloseTicket(member: GuildMember): Promise<boolean> {
  if (await isGuildAdmin(member)) return true;
  const closeRoles = await prisma.closeRole.findMany({
    where: { guildId: member.guild.id },
  });
  return closeRoles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canReviewApplications(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const [roles, middlemanRoles] = await Promise.all([
    prisma.applicationReviewRole.findMany({
      where: { guildId: member.guild.id },
    }),
    prisma.middlemanApplicationReviewRole.findMany({
      where: { guildId: member.guild.id },
    }),
  ]);
  return [...roles, ...middlemanRoles].some((role) =>
    member.roles.cache.has(role.roleId),
  );
}

export async function canAnnounceApplications(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const [roles, middlemanRoles] = await Promise.all([
    prisma.applicationAnnounceRole.findMany({
      where: { guildId: member.guild.id },
    }),
    prisma.middlemanApplicationAnnounceRole.findMany({
      where: { guildId: member.guild.id },
    }),
  ]);
  return [...roles, ...middlemanRoles].some((role) =>
    member.roles.cache.has(role.roleId),
  );
}

export async function canReviewSuggestions(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const roles = await prisma.suggestionReviewRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canManageReputation(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  if (await canAccessDashboardWrites(member)) return true;
  const roles = await prisma.reputationRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canReviewReputation(
  member: GuildMember,
): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  if (await canAccessDashboardWrites(member)) return true;
  const roles = await prisma.reputationReviewRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canJudgeBanVote(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const [roles, users] = await Promise.all([
    prisma.banVoteJudgeRole.findMany({
      where: { guildId: member.guild.id },
    }),
    prisma.banVoteJudgeUser.findMany({
      where: { guildId: member.guild.id },
    }),
  ]);
  if (users.some((row) => row.userId === member.id)) {
    return true;
  }
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canModerateBan(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const roles = await prisma.banRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canModerateKick(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const roles = await prisma.kickRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canModerateMute(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const roles = await prisma.muteRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}

export async function canModerateWarn(member: GuildMember): Promise<boolean> {
  if (isOwnerUser(member.id)) return true;
  const roles = await prisma.warnRole.findMany({
    where: { guildId: member.guild.id },
  });
  return roles.some((role) => member.roles.cache.has(role.roleId));
}
