import "dotenv/config";

const isProd = process.env.NODE_ENV === "production";
const isTestProfile = process.env.BOT_PROFILE === "test";

const sessionSecret = process.env.SESSION_SECRET ?? "dev-only-secret";
if (isProd && sessionSecret === "dev-only-secret") {
  throw new Error("SESSION_SECRET es obligatorio en produccion");
}

export const apiConfig = {
  port: Number(process.env.PORT ?? 8080),
  publicUrl: process.env.PUBLIC_URL ?? "http://localhost:8080",
  sessionSecret,
  clientId:
    process.env[isTestProfile ? "TEST_DISCORD_CLIENT_ID" : "DISCORD_CLIENT_ID"] ??
    "",
  clientSecret:
    process.env[
      isTestProfile ? "TEST_DISCORD_CLIENT_SECRET" : "DISCORD_CLIENT_SECRET"
    ] ?? "",
  adminRoleIds: (process.env.ADMIN_ROLE_IDS ?? "").split(",").filter(Boolean),
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  startBot: process.env.START_BOT === "true",
  devEnabled:
    !isProd || process.env.DEV_COMMAND_CENTER === "true",
  isProd,
};
