import { startBot } from "./boot.js";
import { logger } from "./logger.js";

startBot().catch((err) => {
  logger.error(err, "El bot no pudo arrancar");
  process.exit(1);
});
