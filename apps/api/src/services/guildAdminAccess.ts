import { prisma } from "@central-dev/db";

export async function getGuildAdminRoleIds(guildId: string): Promise<string[]> {
  const rows = await prisma.adminRole.findMany({
    where: { guildId },
    select: { roleId: true },
  });
  return rows.map((row) => row.roleId);
}

export async function memberHasAnyRole(
  userId: string,
  guildId: string,
  roleIds: string[],
): Promise<boolean> {
  if (roleIds.length === 0) {
    return false;
  }
  try {
    const { getClient } = await import("@central-dev/bot/clientStore");
    const client = getClient();
    const guild = await client.guilds.fetch(guildId);
    const member = await guild.members.fetch(userId);
    return member.roles.cache.some((role) => roleIds.includes(role.id));
  } catch {
    return false;
  }
}
