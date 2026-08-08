ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "xpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "xpCooldownSec" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "xpAnnounceChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "automodEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemberStats" ADD COLUMN IF NOT EXISTS "xp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MemberStats" ADD COLUMN IF NOT EXISTS "level" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "GuildGiveaway" ADD COLUMN IF NOT EXISTS "requiredRoleId" TEXT;
ALTER TABLE "GuildGiveaway" ADD COLUMN IF NOT EXISTS "minLevel" INTEGER;

CREATE TABLE IF NOT EXISTS "LevelRole" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "level" INTEGER NOT NULL,
  CONSTRAINT "LevelRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "LevelRole_guildId_level_key" ON "LevelRole"("guildId", "level");
CREATE INDEX IF NOT EXISTS "LevelRole_guildId_idx" ON "LevelRole"("guildId");

CREATE TABLE IF NOT EXISTS "AutomodRule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "pattern" TEXT,
  "action" TEXT NOT NULL DEFAULT 'DELETE',
  "threshold" INTEGER NOT NULL DEFAULT 0,
  "durationMinutes" INTEGER NOT NULL DEFAULT 60,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AutomodRule_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AutomodRule_guildId_enabled_idx" ON "AutomodRule"("guildId", "enabled");

CREATE TABLE IF NOT EXISTS "Poll" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "messageId" TEXT,
  "question" TEXT NOT NULL,
  "options" TEXT NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Poll_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Poll_guildId_status_idx" ON "Poll"("guildId", "status");
CREATE INDEX IF NOT EXISTS "Poll_guildId_endsAt_idx" ON "Poll"("guildId", "endsAt");

CREATE TABLE IF NOT EXISTS "PollVote" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pollId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "choiceIndex" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PollVote_pollId_userId_key" ON "PollVote"("pollId", "userId");
CREATE INDEX IF NOT EXISTS "PollVote_pollId_idx" ON "PollVote"("pollId");

CREATE TABLE IF NOT EXISTS "GuildTag" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GuildTag_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "GuildTag_guildId_name_key" ON "GuildTag"("guildId", "name");
CREATE INDEX IF NOT EXISTS "GuildTag_guildId_idx" ON "GuildTag"("guildId");

CREATE TABLE IF NOT EXISTS "Appeal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "ticketId" TEXT,
  "sanctionType" TEXT NOT NULL,
  "sanctionId" TEXT,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Appeal_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Appeal_guildId_status_idx" ON "Appeal"("guildId", "status");
CREATE INDEX IF NOT EXISTS "Appeal_guildId_userId_idx" ON "Appeal"("guildId", "userId");

CREATE TABLE IF NOT EXISTS "VoiceCounter" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "counterType" TEXT NOT NULL DEFAULT 'MEMBERS',
  "roleId" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VoiceCounter_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VoiceCounter_guildId_channelId_key" ON "VoiceCounter"("guildId", "channelId");
CREATE INDEX IF NOT EXISTS "VoiceCounter_guildId_enabled_idx" ON "VoiceCounter"("guildId", "enabled");
