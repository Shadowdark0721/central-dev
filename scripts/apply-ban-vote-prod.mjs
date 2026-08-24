import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve("C:/Central Dev/.env");
const envText = readFileSync(envPath, "utf8");
const tokenLine = envText
  .split("\n")
  .find((line) => line.startsWith("SUPABASE_ACCESS_TOKEN="));
const token = tokenLine?.slice("SUPABASE_ACCESS_TOKEN=".length).trim();
if (!token) {
  console.error("NO_TOKEN");
  process.exit(1);
}

const query = [
  `DO $$ BEGIN
    CREATE TYPE "BanVoteStatus" AS ENUM ('ACTIVE', 'PASSED', 'CANCELLED', 'JUDGE_BANNED');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;`,
  `CREATE TABLE IF NOT EXISTS "BanVoteJudgeRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
    "roleId" TEXT NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BanVoteJudgeRole_guildId_roleId_key" ON "BanVoteJudgeRole"("guildId", "roleId");`,
  `CREATE TABLE IF NOT EXISTS "BanVote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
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
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE INDEX IF NOT EXISTS "BanVote_guildId_status_idx" ON "BanVote"("guildId", "status");`,
  `CREATE INDEX IF NOT EXISTS "BanVote_messageId_idx" ON "BanVote"("messageId");`,
  `CREATE TABLE IF NOT EXISTS "BanVoteBallot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "banVoteId" TEXT NOT NULL REFERENCES "BanVote"("id") ON DELETE CASCADE,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BanVoteBallot_banVoteId_userId_key" ON "BanVoteBallot"("banVoteId", "userId");`,
  `CREATE TABLE IF NOT EXISTS "BanVoteJudgeUser" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
    "userId" TEXT NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BanVoteJudgeUser_guildId_userId_key" ON "BanVoteJudgeUser"("guildId", "userId");`,
  `ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteEnabled" BOOLEAN NOT NULL DEFAULT false;`,
  `ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteChannelId" TEXT;`,
  `ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "banVoteDefaultThreshold" INTEGER NOT NULL DEFAULT 5;`,
].join("\n");

const response = await fetch(
  "https://api.supabase.com/v1/projects/lljiyafofhjqlwkssbdt/database/query",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  },
);

const body = await response.text();
console.log("supabase_status", response.status);
console.log(body.slice(0, 1200));

if (!response.ok) {
  process.exit(1);
}

const verifyQuery = `SELECT column_name FROM information_schema.columns WHERE table_name = 'Guild' AND column_name LIKE 'banVote%' ORDER BY column_name;`;
const verify = await fetch(
  "https://api.supabase.com/v1/projects/lljiyafofhjqlwkssbdt/database/query",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: verifyQuery }),
  },
);
console.log("verify_status", verify.status);
console.log((await verify.text()).slice(0, 800));
