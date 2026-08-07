import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type { ManageableGuildDTO } from "@central-dev/shared";
import {
  OAUTH_ADMIN_PERMISSION_BITS,
  OWNER_DISCORD_USER_IDS,
} from "@central-dev/shared";
import { signSession } from "../auth/session.js";
import { apiConfig } from "../env.js";
import { discordApi } from "../services/discord.js";
import { setDiscordAccessToken } from "../services/discordTokenStore.js";
import { requireAuth } from "../plugins/auth.js";

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get("/auth/discord", async (request, reply) => {
    if (!apiConfig.clientId || !apiConfig.clientSecret) {
      return reply
        .code(503)
        .send({ error: "OAuth de Discord no configurado" });
    }
    const publicUrlInvalid =
      !apiConfig.publicUrl ||
      apiConfig.publicUrl.includes("TUAPP") ||
      apiConfig.publicUrl.includes("cambiar") ||
      (apiConfig.isProd &&
        (!apiConfig.publicUrl.startsWith("https://") ||
          apiConfig.publicUrl.includes("localhost")));
    if (publicUrlInvalid) {
      return reply
        .code(503)
        .send({ error: "PUBLIC_URL invalida para este entorno" });
    }
    const state = randomBytes(16).toString("hex");
    const url = new URL("https://discord.com/oauth2/authorize");
    url.searchParams.set("client_id", apiConfig.clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set(
      "redirect_uri",
      `${apiConfig.publicUrl}/api/auth/discord/callback`,
    );
    url.searchParams.set(
      "scope",
      "identify guilds applications.commands.permissions.update",
    );
    url.searchParams.set("state", state);
    reply.setCookie("oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 300,
      secure: apiConfig.isProd,
    });
    return reply.redirect(url.toString());
  });

  app.get("/auth/discord/callback", async (request, reply) => {
    const { code, state } = request.query as { code?: string; state?: string };
    if (!code) {
      return reply.code(400).send({ error: "Falta el codigo de autorizacion" });
    }
    if (!state || state !== request.cookies?.oauth_state) {
      return reply.code(400).send({ error: "Estado de OAuth invalido" });
    }

    const tokenData = await discordApi.exchangeCode(
      code,
      `${apiConfig.publicUrl}/api/auth/discord/callback`,
    );
    const me = await discordApi.getMe(tokenData.access_token);
    if (!OWNER_DISCORD_USER_IDS.includes(me.id)) {
      request.log.warn(
        { userId: me.id, username: me.username },
        "Login denegado: no es el dueno del bot",
      );
      reply.clearCookie("oauth_state", { path: "/" });
      return reply.redirect(`${apiConfig.publicUrl}/login?error=denied`);
    }
    setDiscordAccessToken(me.id, tokenData.access_token, tokenData.expires_in);
    const guilds = await discordApi.getMyGuilds(tokenData.access_token);

    let botGuilds: Awaited<
      ReturnType<typeof import("@central-dev/bot/clientStore").getBotGuilds>
    > = [];
    try {
      const { getBotGuilds } = await import("@central-dev/bot/clientStore");
      botGuilds = await getBotGuilds();
    } catch {
      botGuilds = [];
    }
    const botGuildIds = new Set(botGuilds.map((guild) => guild.id));
    const botCanManage = new Set(
      botGuilds
        .filter((guild) => guild.botHasManageChannels)
        .map((guild) => guild.id),
    );

    const adminGuilds = guilds.filter(
      (guild) =>
        (Number(guild.permissions) & OAUTH_ADMIN_PERMISSION_BITS) !== 0,
    );
    const manageable: ManageableGuildDTO[] = adminGuilds
      .filter((guild) => botGuildIds.size === 0 || botGuildIds.has(guild.id))
      .sort((a, b) => {
        const aCan = botCanManage.has(a.id) ? 1 : 0;
        const bCan = botCanManage.has(b.id) ? 1 : 0;
        if (aCan !== bCan) return bCan - aCan;
        return a.name.localeCompare(b.name);
      })
      .map((guild) => ({
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        botReady: botGuildIds.size > 0 && botGuildIds.has(guild.id),
        botCanManage: botCanManage.has(guild.id),
      }));

    await prisma.dashboardUser.upsert({
      where: { discordId: me.id },
      update: {
        username: me.username,
        avatar: me.avatar,
        isAdmin: manageable.length > 0,
        lastLoginAt: new Date(),
      },
      create: {
        discordId: me.id,
        username: me.username,
        avatar: me.avatar,
        isAdmin: manageable.length > 0,
        lastLoginAt: new Date(),
      },
    });

    const token = await signSession({
      sub: me.id,
      username: me.username,
      avatar: me.avatar,
      guilds: manageable,
    });

    reply.clearCookie("oauth_state", { path: "/" });
    reply.setCookie("session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 3600,
      secure: apiConfig.isProd,
    });
    return reply.redirect(`${apiConfig.publicUrl}/`);
  });

  app.get(
    "/me",
    { preHandler: [requireAuth] },
    async (request) => request.session,
  );

  app.get("/auth/logout", async (request, reply) => {
    reply.clearCookie("session", { path: "/" });
    return reply.redirect(`${apiConfig.publicUrl}/login`);
  });
}
