import { Events, type Client } from "discord.js";
import { registerEvents } from "./events/index.js";
import { createClient } from "./client.js";
import { setClient } from "./clientStore.js";
import { config } from "./env.js";
import { logger } from "./logger.js";
import { deployCommands } from "./registerCommands.js";
import {
  activityService,
  backupScheduleService,
  gameManager,
  giveawayService,
  seasonalEventService,
  pollService,
  voiceCounterService,
  forcedNickService,
  forcedMuteService,
  tempBanService,
  forumDeleteWarningService,
  messageMonitorService,
  ghostPingService,
  deletedMessagesService,
  reputationService,
} from "./services.js";

const FIXED_GATEWAY = {
  url: "wss://gateway.discord.gg",
  shards: 1,
  session_start_limit: {
    total: 1000,
    remaining: 999,
    reset_after: 0,
    max_concurrency: 1,
  },
};

export async function startBot(): Promise<void> {
  logger.info("Arrancando bot: creando client");
  const client = createClient();
  setClient(client);
  registerEvents(client);
  const rest = client.rest;
  const originalGet = rest.get.bind(rest);
  rest.get = ((fullRoute: `/${string}`, options?: object) => {
    if (typeof fullRoute === "string" && fullRoute.endsWith("/gateway/bot")) {
      return Promise.resolve(FIXED_GATEWAY);
    }
    return originalGet(fullRoute, options);
  }) as typeof rest.get;
  logger.info("Arrancando bot: logueando en Discord");
  client.on("debug", (msg) => {
    const short = msg.length > 300 ? msg.slice(0, 300) : msg;
    logger.info({ dbg: short }, "discord-debug");
  });
  try {
    await Promise.race([
      client.login(config.token),
      new Promise((_resolve, reject) =>
        setTimeout(() => reject(new Error("Timeout en client.login (30s)")), 30000),
      ),
    ]);
    logger.info("Arrancando bot: login completado");
  } catch (err) {
    logger.error(err, "Fallo el login en Discord");
    throw err;
  }

  const ready = await new Promise<boolean>((resolve) => {
    const timeout = setTimeout(() => resolve(false), 15000);
    client.once(Events.ClientReady, () => {
      clearTimeout(timeout);
      resolve(true);
    });
  });

  if (!ready) {
    throw new Error("El bot no alcanzo el estado ready a tiempo");
  }

  try {
    const guildIds = [...client.guilds.cache.keys()];
    const count = await deployCommands(guildIds);
    logger.info(
      `Comandos Discord sincronizados (${count}) en ${guildIds.length || 1} servidor(es)`,
    );
  } catch (err) {
    logger.error(err, "No se pudieron sincronizar los comandos Discord");
  }

  activityService.start();
  gameManager.start();
  pollService.start();
  voiceCounterService.start();
  forcedNickService.start();
  forcedMuteService.start();
  tempBanService.start();
  forumDeleteWarningService.start();
  void messageMonitorService.start();
  const monitorResync = setInterval(() => {
    void messageMonitorService.start();
  }, 60000);
  monitorResync.unref();
  void ghostPingService.start();
  if (config.retentionEnabled) {
    giveawayService.start();
    seasonalEventService.start();
  }
  if (config.backupsEnabled) {
    backupScheduleService.start();
  }
  if (config.deletedMessagesEnabled) {
    void deletedMessagesService.start();
  }
  if (config.reputationEnabled) {
    reputationService.start();
  }
  logger.info("Bot listo");
}
