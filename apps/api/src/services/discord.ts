import { apiConfig } from "../env.js";

export interface DiscordUser {
  id: string;
  username: string;
  avatar: string | null;
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  permissions: string;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
}

const DISCORD_API = "https://canary.discord.com/api";

export const discordApi = {
  async exchangeCode(
    code: string,
    redirectUri: string,
  ): Promise<TokenResponse> {
    const body = new URLSearchParams({
      client_id: apiConfig.clientId,
      client_secret: apiConfig.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    });
    const res = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) {
      throw new Error(`No se pudo intercambiar el codigo OAuth: ${res.status}`);
    }
    return (await res.json()) as TokenResponse;
  },

  async getMe(accessToken: string): Promise<DiscordUser> {
    const res = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`No se pudo obtener el usuario: ${res.status}`);
    }
    return (await res.json()) as DiscordUser;
  },

  async getMyGuilds(accessToken: string): Promise<DiscordGuild[]> {
    const res = await fetch(`${DISCORD_API}/users/@me/guilds`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`No se pudieron obtener los servidores: ${res.status}`);
    }
    return (await res.json()) as DiscordGuild[];
  },
};
