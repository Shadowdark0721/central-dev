import { Client, GatewayIntentBits, Partials } from "discord.js";

const DISCORD_API = "https://canary.discord.com/api";

export function createClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessageReactions,
    ],
    partials: [
      Partials.Message,
      Partials.Channel,
      Partials.Reaction,
      Partials.User,
    ],
    rest: { api: DISCORD_API },
  });
}

export const CENTRAL_DISCORD_API = DISCORD_API;
