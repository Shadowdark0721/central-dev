import { config } from "dotenv";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "prisma/config";

const rootEnv = join(process.cwd(), "../../.env");
if (existsSync(rootEnv)) {
  config({ path: rootEnv });
} else {
  config();
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
});
