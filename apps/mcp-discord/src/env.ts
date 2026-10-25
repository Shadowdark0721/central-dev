import { config as loadEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

loadEnv({ path: resolve(REPO_ROOT, ".env"), quiet: true });

export type Profile = "test" | "prod";

export type ProfileConfig = {
  profile: Profile;
  token: string;
  guildId: string;
};

export function isProfile(value: string): value is Profile {
  return value === "test" || value === "prod";
}

export function readProfile(profile: Profile, guildOverride?: string): ProfileConfig {
  const tokenName = profile === "test" ? "TEST_DISCORD_TOKEN" : "DISCORD_TOKEN";
  const guildName = profile === "test" ? "TEST_DISCORD_GUILD_ID" : "DISCORD_GUILD_ID";
  const token = process.env[tokenName]?.trim();
  const guildId = (guildOverride ?? process.env[guildName])?.trim();
  if (!token) {
    throw new Error(`Falta ${tokenName} en ${resolve(REPO_ROOT, ".env")}`);
  }
  if (!guildId) {
    throw new Error(`Falta ${guildName} en ${resolve(REPO_ROOT, ".env")} y no se paso --guild`);
  }
  return { profile, token, guildId };
}
