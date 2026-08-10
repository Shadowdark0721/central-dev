CREATE TYPE "DashboardAccessLevel" AS ENUM ('VIEW', 'FULL');

CREATE TABLE IF NOT EXISTS "DashboardAccess" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "level" "DashboardAccessLevel" NOT NULL DEFAULT 'VIEW',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "DashboardAccess_guildId_userId_key" ON "DashboardAccess"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "DashboardAccess_guildId_idx" ON "DashboardAccess"("guildId");