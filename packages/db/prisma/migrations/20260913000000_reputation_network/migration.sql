ALTER TABLE "Guild" ADD COLUMN "reputationEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN "reputationNetworkEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN "reputationAlertOnTicket" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Guild" ADD COLUMN "reputationLogChannelId" TEXT;

CREATE TABLE IF NOT EXISTS "ReputationEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'BLACKLIST',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "reason" TEXT NOT NULL,
    "publicSummary" TEXT,
    "internalNote" TEXT,
    "tags" TEXT,
    "addedById" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" DATETIME,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReputationEntry_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationEntry_guildId_userId_kind_key" ON "ReputationEntry"("guildId", "userId", "kind");
CREATE INDEX IF NOT EXISTS "ReputationEntry_userId_status_idx" ON "ReputationEntry"("userId", "status");
CREATE INDEX IF NOT EXISTS "ReputationEntry_guildId_status_idx" ON "ReputationEntry"("guildId", "status");
CREATE INDEX IF NOT EXISTS "ReputationEntry_guildId_userId_idx" ON "ReputationEntry"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "ReputationEntry_status_expiresAt_idx" ON "ReputationEntry"("status", "expiresAt");

CREATE TABLE IF NOT EXISTS "ReputationEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entryId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'LINK',
    "label" TEXT,
    "url" TEXT,
    "content" TEXT,
    "addedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReputationEvidence_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ReputationEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ReputationEvidence_entryId_idx" ON "ReputationEvidence"("entryId");

CREATE TABLE IF NOT EXISTS "Vouch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "ticketId" TEXT,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "comment" TEXT,
    "source" TEXT NOT NULL DEFAULT 'DISCORD',
    "revokedAt" DATETIME,
    "revokedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Vouch_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Vouch_guildId_fromUserId_toUserId_key" ON "Vouch"("guildId", "fromUserId", "toUserId");
CREATE INDEX IF NOT EXISTS "Vouch_guildId_toUserId_idx" ON "Vouch"("guildId", "toUserId");
CREATE INDEX IF NOT EXISTS "Vouch_toUserId_idx" ON "Vouch"("toUserId");

CREATE TABLE IF NOT EXISTS "ReputationRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ReputationRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationRole_guildId_roleId_key" ON "ReputationRole"("guildId", "roleId");

CREATE TABLE IF NOT EXISTS "ReputationReviewRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ReputationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationReviewRole_guildId_roleId_key" ON "ReputationReviewRole"("guildId", "roleId");
