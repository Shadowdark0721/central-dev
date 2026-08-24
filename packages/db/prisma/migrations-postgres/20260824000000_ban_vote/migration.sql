CREATE TYPE "BanVoteStatus" AS ENUM ('ACTIVE', 'PASSED', 'CANCELLED', 'JUDGE_BANNED');

CREATE TABLE "BanVoteJudgeRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "BanVoteJudgeRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BanVoteJudgeRole_guildId_roleId_key" ON "BanVoteJudgeRole"("guildId", "roleId");

ALTER TABLE "BanVoteJudgeRole" ADD CONSTRAINT "BanVoteJudgeRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BanVote" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "targetUserName" TEXT,
    "targetAvatarUrl" TEXT,
    "requiredVotes" INTEGER NOT NULL,
    "forVotes" INTEGER NOT NULL DEFAULT 0,
    "status" "BanVoteStatus" NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT,
    "messageId" TEXT,
    "channelId" TEXT,
    "createdById" TEXT NOT NULL,
    "judgeBannedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BanVote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BanVote_guildId_status_idx" ON "BanVote"("guildId", "status");
CREATE INDEX "BanVote_messageId_idx" ON "BanVote"("messageId");

ALTER TABLE "BanVote" ADD CONSTRAINT "BanVote_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BanVoteBallot" (
    "id" TEXT NOT NULL,
    "banVoteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BanVoteBallot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BanVoteBallot_banVoteId_userId_key" ON "BanVoteBallot"("banVoteId", "userId");

ALTER TABLE "BanVoteBallot" ADD CONSTRAINT "BanVoteBallot_banVoteId_fkey" FOREIGN KEY ("banVoteId") REFERENCES "BanVote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteDefaultThreshold" INTEGER NOT NULL DEFAULT 5;
