ALTER TABLE "Guild" ADD COLUMN "xpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN "xpCooldownSec" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "Guild" ADD COLUMN "xpAnnounceChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "automodEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemberStats" ADD COLUMN "xp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MemberStats" ADD COLUMN "level" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "GuildGiveaway" ADD COLUMN "requiredRoleId" TEXT;
ALTER TABLE "GuildGiveaway" ADD COLUMN "minLevel" INTEGER;

CREATE TABLE "LevelRole" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "level" INTEGER NOT NULL,
  CONSTRAINT "LevelRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LevelRole_guildId_level_key" ON "LevelRole"("guildId", "level");
CREATE INDEX "LevelRole_guildId_idx" ON "LevelRole"("guildId");

CREATE TABLE "AutomodRule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "pattern" TEXT,
  "action" TEXT NOT NULL DEFAULT 'DELETE',
  "threshold" INTEGER NOT NULL DEFAULT 0,
  "durationMinutes" INTEGER NOT NULL DEFAULT 60,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AutomodRule_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AutomodRule_guildId_enabled_idx" ON "AutomodRule"("guildId", "enabled");

CREATE TABLE "Poll" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "messageId" TEXT,
  "question" TEXT NOT NULL,
  "options" TEXT NOT NULL,
  "endsAt" DATETIME NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdById" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "Poll_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Poll_guildId_status_idx" ON "Poll"("guildId", "status");
CREATE INDEX "Poll_guildId_endsAt_idx" ON "Poll"("guildId", "endsAt");

CREATE TABLE "PollVote" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pollId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "choiceIndex" INTEGER NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PollVote_pollId_userId_key" ON "PollVote"("pollId", "userId");
CREATE INDEX "PollVote_pollId_idx" ON "PollVote"("pollId");

CREATE TABLE "GuildTag" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "GuildTag_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GuildTag_guildId_name_key" ON "GuildTag"("guildId", "name");
CREATE INDEX "GuildTag_guildId_idx" ON "GuildTag"("guildId");

CREATE TABLE "Appeal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "ticketId" TEXT,
  "sanctionType" TEXT NOT NULL,
  "sanctionId" TEXT,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "decidedById" TEXT,
  "decidedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "Appeal_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Appeal_guildId_status_idx" ON "Appeal"("guildId", "status");
CREATE INDEX "Appeal_guildId_userId_idx" ON "Appeal"("guildId", "userId");

CREATE TABLE "VoiceCounter" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "counterType" TEXT NOT NULL DEFAULT 'MEMBERS',
  "roleId" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "VoiceCounter_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "VoiceCounter_guildId_channelId_key" ON "VoiceCounter"("guildId", "channelId");
CREATE INDEX "VoiceCounter_guildId_enabled_idx" ON "VoiceCounter"("guildId", "enabled");
