import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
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
import {
  suggestionCommands,
  suggestionContextMenus,
  type SuggestionContextMenuHandler,
} from "./suggestions.js";
import {
  moderationCommands,
  moderationContextMenus,
  type ModerationContextMenuHandler,
} from "./moderation.js";
import { activityCommands } from "./activity.js";
import { economiaCommands } from "./economia.js";
import { economiaAdminCommands } from "./economiaAdmin.js";
import { gameCommands } from "./games.js";
import { retentionCommands } from "./retention.js";
import { communityCommands } from "./community.js";
import { banVoteCommands } from "./banVote.js";
import { foroAvisoCommands } from "./foroAviso.js";
import { foroRevisarCommands } from "./foroRevisar.js";
import {
  reputationCommands,
  reputationContextMenus,
  type ReputationContextMenuHandler,
} from "./reputation.js";
import { perfilCommands } from "./perfil.js";
import { config } from "../env.js";

export interface CommandHandler {
  name: string;
  builder:
    | SlashCommandBuilder
    | SlashCommandOptionsOnlyBuilder
    | SlashCommandSubcommandsOnlyBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}

export type ContextMenuHandler =
  | TicketContextMenuHandler
  | ApplicationContextMenuHandler
  | ModerationContextMenuHandler
  | SuggestionContextMenuHandler
  | ReputationContextMenuHandler;

export const commands = new Map<string, CommandHandler>();

for (const command of [
  ...ticketCommands,
  ...autoroleCommands,
  ...setupCommands,
  ...applicationCommands,
  ...suggestionCommands,
  ...moderationCommands,
  ...banVoteCommands,
  ...foroAvisoCommands,
  ...foroRevisarCommands,
  ...activityCommands,
  ...(config.economyEnabled
    ? [...economiaCommands, ...economiaAdminCommands, ...gameCommands]
    : []),
  ...(config.retentionEnabled ? retentionCommands : []),
  ...(config.reputationEnabled ? reputationCommands : []),
  ...(config.economyEnabled || config.retentionEnabled ? perfilCommands : []),
  ...communityCommands,
]) {
  commands.set(command.name, command);
}

export const contextMenuCommands: ContextMenuHandler[] = [
  ...ticketContextMenus,
  ...applicationContextMenus,
  ...moderationContextMenus,
  ...suggestionContextMenus,
  ...(config.reputationEnabled ? reputationContextMenus : []),
];
