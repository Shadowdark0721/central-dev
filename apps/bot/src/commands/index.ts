import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from "discord.js";
import { ticketCommands } from "./ticket.js";
import { autoroleCommands } from "./autorole.js";
import { setupCommands } from "./setup.js";
import { applicationCommands } from "./application.js";

export interface CommandHandler {
  name: string;
  builder: SlashCommandBuilder | SlashCommandSubcommandsOnlyBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}

export const commands = new Map<string, CommandHandler>();

for (const command of [
  ...ticketCommands,
  ...autoroleCommands,
  ...setupCommands,
  ...applicationCommands,
]) {
  commands.set(command.name, command);
}
