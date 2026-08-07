import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from "discord.js";
import {
  ticketCommands,
  ticketContextMenus,
  type TicketContextMenuHandler,
} from "./ticket.js";
import { autoroleCommands } from "./autorole.js";
import { setupCommands } from "./setup.js";
import {
  applicationCommands,
  applicationContextMenus,
  type ApplicationContextMenuHandler,
} from "./application.js";
import { suggestionCommands } from "./suggestions.js";
import {
  moderationCommands,
  moderationContextMenus,
  type ModerationContextMenuHandler,
} from "./moderation.js";
import { activityCommands } from "./activity.js";

export interface CommandHandler {
  name: string;
  builder: SlashCommandBuilder | SlashCommandSubcommandsOnlyBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}

export type ContextMenuHandler =
  | TicketContextMenuHandler
  | ApplicationContextMenuHandler
  | ModerationContextMenuHandler;

export const commands = new Map<string, CommandHandler>();

for (const command of [
  ...ticketCommands,
  ...autoroleCommands,
  ...setupCommands,
  ...applicationCommands,
  ...suggestionCommands,
  ...moderationCommands,
  ...activityCommands,
]) {
  commands.set(command.name, command);
}

export const contextMenuCommands: ContextMenuHandler[] = [
  ...ticketContextMenus,
  ...applicationContextMenus,
  ...moderationContextMenus,
];
