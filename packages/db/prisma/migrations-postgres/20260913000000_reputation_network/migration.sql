DO $$ BEGIN
  CREATE TYPE "ReputationEntryKind" AS ENUM ('BLACKLIST', 'WATCHLIST', 'SCAM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReputationEntryStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReputationSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReputationEvidenceKind" AS ENUM ('LINK', 'IMAGE', 'TEXT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "reputationEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "reputationNetworkEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "reputationAlertOnTicket" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "reputationLogChannelId" TEXT;

CREATE TABLE IF NOT EXISTS "ReputationEntry" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ReputationEntryKind" NOT NULL DEFAULT 'BLACKLIST',
    "status" "ReputationEntryStatus" NOT NULL DEFAULT 'ACTIVE',
    "severity" "ReputationSeverity" NOT NULL DEFAULT 'MEDIUM',
    "reason" TEXT NOT NULL,
    "publicSummary" TEXT,
    "internalNote" TEXT,
    "tags" TEXT,
    "addedById" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReputationEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationEntry_guildId_userId_kind_key" ON "ReputationEntry"("guildId", "userId", "kind");
CREATE INDEX IF NOT EXISTS "ReputationEntry_userId_status_idx" ON "ReputationEntry"("userId", "status");
CREATE INDEX IF NOT EXISTS "ReputationEntry_guildId_status_idx" ON "ReputationEntry"("guildId", "status");
CREATE INDEX IF NOT EXISTS "ReputationEntry_guildId_userId_idx" ON "ReputationEntry"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "ReputationEntry_status_expiresAt_idx" ON "ReputationEntry"("status", "expiresAt");

CREATE TABLE IF NOT EXISTS "ReputationEvidence" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "kind" "ReputationEvidenceKind" NOT NULL DEFAULT 'LINK',
    "label" TEXT,
    "url" TEXT,
    "content" TEXT,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReputationEvidence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ReputationEvidence_entryId_idx" ON "ReputationEvidence"("entryId");

CREATE TABLE IF NOT EXISTS "Vouch" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "ticketId" TEXT,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "comment" TEXT,
    "source" TEXT NOT NULL DEFAULT 'DISCORD',
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Vouch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Vouch_guildId_fromUserId_toUserId_key" ON "Vouch"("guildId", "fromUserId", "toUserId");
CREATE INDEX IF NOT EXISTS "Vouch_guildId_toUserId_idx" ON "Vouch"("guildId", "toUserId");
CREATE INDEX IF NOT EXISTS "Vouch_toUserId_idx" ON "Vouch"("toUserId");

CREATE TABLE IF NOT EXISTS "ReputationRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ReputationRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationRole_guildId_roleId_key" ON "ReputationRole"("guildId", "roleId");

CREATE TABLE IF NOT EXISTS "ReputationReviewRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ReputationReviewRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReputationReviewRole_guildId_roleId_key" ON "ReputationReviewRole"("guildId", "roleId");

ALTER TABLE "ReputationEntry" ADD CONSTRAINT "ReputationEntry_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReputationEvidence" ADD CONSTRAINT "ReputationEvidence_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ReputationEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Vouch" ADD CONSTRAINT "Vouch_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReputationRole" ADD CONSTRAINT "ReputationRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReputationReviewRole" ADD CONSTRAINT "ReputationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
