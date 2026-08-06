import { REST, Routes } from "discord.js";
import { commands, contextMenuCommands } from "./commands/index.js";
import { config } from "./env.js";

export async function deployCommands(): Promise<number> {
  if (!config.clientId) {
    throw new Error("Falta DISCORD_CLIENT_ID");
  }

  const rest = new REST().setToken(config.token);
  const body = [
    ...[...commands.values()].map((command) => command.builder.toJSON()),
    ...contextMenuCommands.map((command) => command.builder.toJSON()),
  ];

  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.guildId)
    : Routes.applicationCommands(config.clientId);

  await rest.put(route, { body });
  return body.length;
}
