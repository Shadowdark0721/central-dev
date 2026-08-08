import { pino } from "pino";
import { devDestination } from "@central-dev/bot/devLog";

export const logger = pino({ name: "central-dev-api" }, devDestination());
