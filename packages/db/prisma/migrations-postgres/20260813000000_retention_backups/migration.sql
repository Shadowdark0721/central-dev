-- CreateEnum
CREATE TYPE "GiveawayStatus" AS ENUM ('ACTIVE', 'DRAWN', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GiveawayPrizeType" AS ENUM ('COINS', 'GEMS', 'ROLE');

-- CreateEnum
CREATE TYPE "DailyQuestType" AS ENUM ('MESSAGES', 'GAMES_PLAYED', 'GAMES_WON', 'DAILY_CLAIM', 'WORK');

-- CreateEnum
CREATE TYPE "SeasonalEventStatus" AS ENUM ('ACTIVE', 'FINISHED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "EconomyTransactionType" ADD VALUE 'GIVEAWAY_PRIZE';
ALTER TYPE "EconomyTransactionType" ADD VALUE 'QUEST_REWARD';
ALTER TYPE "EconomyTransactionType" ADD VALUE 'ACHIEVEMENT_REWARD';
ALTER TYPE "EconomyTransactionType" ADD VALUE 'EVENT_REWARD';

-- CreateTable
CREATE TABLE "GuildGiveaway" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "prizeType" "GiveawayPrizeType" NOT NULL,
    "prizeValue" INTEGER,
    "prizeRoleId" TEXT,
    "winners" INTEGER NOT NULL DEFAULT 1,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "GiveawayStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuildGiveaway_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildGiveaway_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildGiveawayEntry" (
    "id" TEXT NOT NULL,
    "giveawayId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuildGiveawayEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildGiveawayEntry_giveawayId_fkey" FOREIGN KEY ("giveawayId") REFERENCES "GuildGiveaway" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildDailyQuest" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "type" "DailyQuestType" NOT NULL,
    "target" INTEGER NOT NULL,
    "rewardCoins" INTEGER NOT NULL DEFAULT 0,
    "rewardGems" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuildDailyQuest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildDailyQuest_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildDailyQuestCompletion" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuildDailyQuestCompletion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildDailyQuestCompletion_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GuildDailyQuestCompletion_questId_fkey" FOREIGN KEY ("questId") REFERENCES "GuildDailyQuest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "emoji" TEXT,
    "rewardCoins" INTEGER NOT NULL DEFAULT 0,
    "rewardGems" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Achievement_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AchievementUnlock" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AchievementUnlock_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AchievementUnlock_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AchievementUnlock_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildSeasonalEvent" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "rewardRoleId" TEXT,
    "leaderboardPeriod" TEXT NOT NULL DEFAULT 'WEEKLY',
    "maxPosition" INTEGER NOT NULL DEFAULT 10,
    "status" "SeasonalEventStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuildSeasonalEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildSeasonalEvent_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildBackup" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT,
    "label" TEXT,
    "components" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuildBackup_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildBackup_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildBackupAsset" (
    "id" TEXT NOT NULL,
    "backupId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contentType" TEXT,
    "base64" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuildBackupAsset_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildBackupAsset_backupId_fkey" FOREIGN KEY ("backupId") REFERENCES "GuildBackup" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GuildBackupSchedule" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "cron" TEXT NOT NULL,
    "components" TEXT,
    "keepLast" INTEGER NOT NULL DEFAULT 5,
    "lastRunAt" TIMESTAMP(3),
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuildBackupSchedule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuildBackupSchedule_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "GuildGiveawayEntry_giveawayId_userId_key" ON "GuildGiveawayEntry"("giveawayId", "userId");
CREATE INDEX "GuildGiveaway_guildId_status_idx" ON "GuildGiveaway"("guildId", "status");
CREATE INDEX "GuildGiveaway_guildId_endsAt_idx" ON "GuildGiveaway"("guildId", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "GuildDailyQuest_guildId_date_type_key" ON "GuildDailyQuest"("guildId", "date", "type");
CREATE INDEX "GuildDailyQuest_guildId_date_idx" ON "GuildDailyQuest"("guildId", "date");
CREATE UNIQUE INDEX "GuildDailyQuestCompletion_questId_userId_key" ON "GuildDailyQuestCompletion"("questId", "userId");
CREATE INDEX "GuildDailyQuestCompletion_guildId_userId_idx" ON "GuildDailyQuestCompletion"("guildId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_guildId_key_key" ON "Achievement"("guildId", "key");
CREATE INDEX "Achievement_guildId_idx" ON "Achievement"("guildId");
CREATE UNIQUE INDEX "AchievementUnlock_guildId_userId_achievementId_key" ON "AchievementUnlock"("guildId", "userId", "achievementId");
CREATE INDEX "AchievementUnlock_guildId_userId_idx" ON "AchievementUnlock"("guildId", "userId");

-- CreateIndex
CREATE INDEX "GuildSeasonalEvent_guildId_status_idx" ON "GuildSeasonalEvent"("guildId", "status");
CREATE INDEX "GuildSeasonalEvent_guildId_endsAt_idx" ON "GuildSeasonalEvent"("guildId", "endsAt");

-- CreateIndex
CREATE INDEX "GuildBackup_guildId_createdAt_idx" ON "GuildBackup"("guildId", "createdAt");
CREATE INDEX "GuildBackupAsset_backupId_idx" ON "GuildBackupAsset"("backupId");
CREATE INDEX "GuildBackupSchedule_guildId_idx" ON "GuildBackupSchedule"("guildId");

