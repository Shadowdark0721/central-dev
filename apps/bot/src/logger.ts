import { pino } from "pino";
import { devDestination } from "./devLog.js";

export const logger = pino({ name: "central-dev-bot" }, devDestination());
