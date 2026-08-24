CREATE TABLE IF NOT EXISTS "BanVoteJudgeUser" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "BanVoteJudgeUser_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "BanVoteJudgeUser_guildId_userId_key" ON "BanVoteJudgeUser"("guildId", "userId");
