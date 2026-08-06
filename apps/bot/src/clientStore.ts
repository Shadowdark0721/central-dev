import type { Client } from "discord.js";

let client: Client | null = null;

export function setClient(value: Client): void {
  client = value;
}

export function getClient(): Client {
  if (!client) {
    throw new Error("Client de Discord no inicializado");
  }
  return client;
}
