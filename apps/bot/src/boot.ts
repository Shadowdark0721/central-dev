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
} from "./services.js";

export async function startBot(): Promise<void> {
  logger.info("Arrancando bot: creando client");
  const client = createClient();
  setClient(client);
  registerEvents(client);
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
  if (config.retentionEnabled) {
    giveawayService.start();
    seasonalEventService.start();
  }
  if (config.backupsEnabled) {
    backupScheduleService.start();
  }
  logger.info("Bot listo");
}
