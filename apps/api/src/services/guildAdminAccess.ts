import { prisma } from "@central-dev/db";

const ROLE_IDS_TTL_MS = 60_000;
const MEMBER_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 1000;

const roleIdsCache = new Map<
  string,
  { roleIds: string[]; checkedAt: number }
>();
const memberCache = new Map<
  string,
  { allowed: boolean; checkedAt: number }
>();

export async function getGuildAdminRoleIds(guildId: string): Promise<string[]> {
  const hit = roleIdsCache.get(guildId);
  if (hit && Date.now() - hit.checkedAt < ROLE_IDS_TTL_MS) {
    return hit.roleIds;
  }
  const rows = await prisma.adminRole.findMany({
    where: { guildId },
    select: { roleId: true },
  });
  const roleIds = rows.map((row) => row.roleId);
  roleIdsCache.set(guildId, { roleIds, checkedAt: Date.now() });
  if (roleIdsCache.size > MAX_CACHE_ENTRIES) {
    roleIdsCache.clear();
  }
  return roleIds;
}

export async function memberHasAnyRole(
  userId: string,
  guildId: string,
  roleIds: string[],
): Promise<boolean> {
  if (roleIds.length === 0) {
    return false;
  }
  const key = `${guildId}:${userId}`;
  const hit = memberCache.get(key);
  if (hit && Date.now() - hit.checkedAt < MEMBER_TTL_MS) {
    return hit.allowed;
  }
  let allowed = false;
  try {
    const { getClient } = await import("@central-dev/bot/clientStore");
    const client = getClient();
    const guild = await client.guilds.fetch(guildId);
    const member = await guild.members.fetch(userId);
    allowed = member.roles.cache.some((role) => roleIds.includes(role.id));
  } catch {
    allowed = false;
  }
  memberCache.set(key, { allowed, checkedAt: Date.now() });
  if (memberCache.size > MAX_CACHE_ENTRIES) {
    memberCache.clear();
  }
  return allowed;
}
