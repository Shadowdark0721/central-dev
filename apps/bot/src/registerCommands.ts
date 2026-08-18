import { REST, Routes } from "discord.js";
import { commands, contextMenuCommands } from "./commands/index.js";
import { config } from "./env.js";
import { CENTRAL_DISCORD_API } from "./client.js";

function commandBody() {
  return [
    ...[...commands.values()].map((command) => command.builder.toJSON()),
    ...contextMenuCommands.map((command) => command.builder.toJSON()),
  ];
}

function resolveGuildIds(extraGuildIds?: string[]): string[] {
  const merged = [
    ...(extraGuildIds ?? []),
    config.guildId,
    ...config.guildIds,
  ].filter(Boolean);
  return [...new Set(merged)];
}

export async function deployCommands(
  extraGuildIds?: string[],
): Promise<number> {
  if (!config.clientId) {
    throw new Error("Falta DISCORD_CLIENT_ID");
  }

  const rest = new REST({ api: CENTRAL_DISCORD_API }).setToken(config.token);
  const body = commandBody();
  const guildIds = resolveGuildIds(extraGuildIds);

  if (guildIds.length === 0) {
    await rest.put(Routes.applicationCommands(config.clientId), { body });
    return body.length;
  }

  for (const guildId of guildIds) {
    await rest.put(
      Routes.applicationGuildCommands(config.clientId, guildId),
      { body },
    );
  }

  await rest.put(Routes.applicationCommands(config.clientId), { body: [] });
  return body.length;
}
