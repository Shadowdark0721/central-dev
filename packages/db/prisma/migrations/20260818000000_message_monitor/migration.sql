-- CreateTable
CREATE TABLE "MessageMonitor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MessageMonitor_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MessageMonitor_guildId_userId_key" ON "MessageMonitor"("guildId", "userId");
CREATE INDEX "MessageMonitor_guildId_idx" ON "MessageMonitor"("guildId");
CREATE INDEX "MessageMonitor_userId_idx" ON "MessageMonitor"("userId");
