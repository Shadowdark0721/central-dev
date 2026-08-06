import "dotenv/config";

const isProd = process.env.NODE_ENV === "production";

const sessionSecret = process.env.SESSION_SECRET ?? "dev-only-secret";
if (isProd && sessionSecret === "dev-only-secret") {
  throw new Error("SESSION_SECRET es obligatorio en produccion");
}

export const apiConfig = {
  port: Number(process.env.PORT ?? 8080),
  publicUrl: process.env.PUBLIC_URL ?? "http://localhost:8080",
  sessionSecret,
  clientId: process.env.DISCORD_CLIENT_ID ?? "",
  clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
  adminRoleIds: (process.env.ADMIN_ROLE_IDS ?? "").split(",").filter(Boolean),
  startBot: process.env.START_BOT === "true",
  isProd,
};
