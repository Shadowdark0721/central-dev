CREATE TABLE IF NOT EXISTS "BanVoteJudgeUser" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "BanVoteJudgeUser_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BanVoteJudgeUser_guildId_userId_key" ON "BanVoteJudgeUser"("guildId", "userId");

ALTER TABLE "BanVoteJudgeUser" ADD CONSTRAINT "BanVoteJudgeUser_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
