import "dotenv/config";

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
}

const isTestProfile = process.env.BOT_PROFILE === "test";

export const config = {
  token: requiredEnv(isTestProfile ? "TEST_DISCORD_TOKEN" : "DISCORD_TOKEN"),
  clientId:
    process.env[isTestProfile ? "TEST_DISCORD_CLIENT_ID" : "DISCORD_CLIENT_ID"] ??
    "",
  guildId: isTestProfile
    ? requiredEnv("TEST_DISCORD_GUILD_ID")
    : (process.env.DISCORD_GUILD_ID ?? ""),
  guildIds: (process.env.DISCORD_GUILD_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  adminRoleIds: (process.env.ADMIN_ROLE_IDS ?? "").split(",").filter(Boolean),
  economyEnabled: (process.env.ECONOMY_ENABLED ?? "true") === "true",
  retentionEnabled: (process.env.RETENTION_ENABLED ?? "true") === "true",
  backupsEnabled: (process.env.BACKUPS_ENABLED ?? "true") === "true",
  deletedMessagesEnabled: (process.env.DELETED_MESSAGES_ENABLED ?? "true") === "true",
  reputationEnabled: (process.env.REPUTATION_ENABLED ?? "true") === "true",
  antiPingStrict: (process.env.ANTI_PING_STRICT ?? "false") === "true",
  antiPingEnabled: (process.env.ANTI_PING_ENABLED ?? "false") === "true",
  offenseGuardEnabled: (process.env.OFFENSE_GUARD_ENABLED ?? "true") === "true",
  protectedUserIds: (process.env.PROTECTED_DISCORD_USER_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  publicUrl: process.env.PUBLIC_URL ?? "",
};
