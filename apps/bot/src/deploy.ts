import "dotenv/config";
import { REST, Routes } from "discord.js";
import { commands } from "./commands/index.js";
import { config } from "./env.js";

async function main(): Promise<void> {
  if (!config.clientId) {
    throw new Error("Falta DISCORD_CLIENT_ID");
  }

  const rest = new REST().setToken(config.token);
  const body = [...commands.values()].map((command) =>
    command.builder.toJSON(),
  );

  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.guildId)
    : Routes.applicationCommands(config.clientId);

  await rest.put(route, { body });
  console.log(`Desplegados ${body.length} comandos`);
}

main().catch((err) => {
  console.error("Fallo el deploy de comandos", err);
  process.exit(1);
});
