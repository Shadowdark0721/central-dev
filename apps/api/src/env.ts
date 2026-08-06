import "dotenv/config";

export const apiConfig = {
  port: Number(process.env.PORT ?? 8080),
  publicUrl: process.env.PUBLIC_URL ?? "http://localhost:8080",
  sessionSecret: process.env.SESSION_SECRET ?? "dev-only-secret",
  clientId: process.env.DISCORD_CLIENT_ID ?? "",
  clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
  adminRoleIds: (process.env.ADMIN_ROLE_IDS ?? "").split(",").filter(Boolean),
  startBot: process.env.START_BOT === "true",
  isProd: process.env.NODE_ENV === "production",
};
