CREATE TABLE "BanVoteJudgeRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "BanVoteJudgeRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "BanVoteJudgeRole_guildId_roleId_key" ON "BanVoteJudgeRole"("guildId", "roleId");

CREATE TABLE "BanVote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "targetUserName" TEXT,
    "targetAvatarUrl" TEXT,
    "requiredVotes" INTEGER NOT NULL,
    "forVotes" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT,
    "messageId" TEXT,
    "channelId" TEXT,
    "createdById" TEXT NOT NULL,
    "judgeBannedById" TEXT,
    "closedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BanVote_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "BanVote_guildId_status_idx" ON "BanVote"("guildId", "status");
CREATE INDEX "BanVote_messageId_idx" ON "BanVote"("messageId");

CREATE TABLE "BanVoteBallot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "banVoteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BanVoteBallot_banVoteId_fkey" FOREIGN KEY ("banVoteId") REFERENCES "BanVote" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "BanVoteBallot_banVoteId_userId_key" ON "BanVoteBallot"("banVoteId", "userId");

ALTER TABLE "Guild" ADD COLUMN "banVoteEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN "banVoteChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "banVoteDefaultThreshold" INTEGER NOT NULL DEFAULT 5;
