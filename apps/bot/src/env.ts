import "dotenv/config";

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
}

export const config = {
  token: requiredEnv("DISCORD_TOKEN"),
  clientId: process.env.DISCORD_CLIENT_ID ?? "",
  guildId: process.env.DISCORD_GUILD_ID ?? "",
  guildIds: (process.env.DISCORD_GUILD_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  adminRoleIds: (process.env.ADMIN_ROLE_IDS ?? "").split(",").filter(Boolean),
};
