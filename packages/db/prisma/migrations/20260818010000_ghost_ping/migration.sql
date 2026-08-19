-- CreateTable
CREATE TABLE "GhostPing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GhostPing_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "GhostPing_guildId_userId_key" ON "GhostPing"("guildId", "userId");
CREATE INDEX "GhostPing_guildId_idx" ON "GhostPing"("guildId");
CREATE INDEX "GhostPing_userId_idx" ON "GhostPing"("userId");
