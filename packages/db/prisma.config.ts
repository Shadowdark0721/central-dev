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

const isPostgres = process.env.DATABASE_PROVIDER === "postgresql";

export default defineConfig({
  schema: isPostgres
    ? "prisma/schema.postgres.prisma"
    : "prisma/schema.prisma",
  migrations: {
    path: isPostgres
      ? "prisma/migrations-postgres"
      : "prisma/migrations",
  },
});
