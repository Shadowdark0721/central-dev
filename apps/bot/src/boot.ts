import { Events, type Client } from "discord.js";
import { prisma } from "@central-dev/db";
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
  const client = createClient();
  setClient(client);
  registerEvents(client);

  await prisma.$connect();
  await client.login(config.token);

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
