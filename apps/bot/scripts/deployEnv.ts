import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), "../../.env");
loadEnv({ path: envPath, override: true });

const mode = process.argv[2] === "test" ? "test" : "prod";

if (mode === "test") {
  const token = process.env.TEST_DISCORD_TOKEN;
  const clientId = process.env.TEST_DISCORD_CLIENT_ID;
  if (!token || !clientId) {
    console.error("Faltan TEST_DISCORD_TOKEN o TEST_DISCORD_CLIENT_ID");
    process.exit(1);
  }
  process.env.DISCORD_TOKEN = token;
  process.env.DISCORD_CLIENT_ID = clientId;
  if (process.env.TEST_DISCORD_GUILD_ID) {
    process.env.DISCORD_GUILD_ID = process.env.TEST_DISCORD_GUILD_ID;
  } else {
    delete process.env.DISCORD_GUILD_ID;
  }
} else if (!process.env.DISCORD_TOKEN || !process.env.DISCORD_CLIENT_ID) {
  console.error("Faltan DISCORD_TOKEN o DISCORD_CLIENT_ID");
  process.exit(1);
}

const { deployCommands } = await import("../src/registerCommands.ts");
const count = await deployCommands();
console.log(`${mode.toUpperCase()}_COMMANDS_OK`, count);
