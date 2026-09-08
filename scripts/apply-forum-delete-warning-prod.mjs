import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve("C:/Central Dev/.env");
const envText = readFileSync(envPath, "utf8");
const tokenLine = envText.split("\n").find((line) => line.startsWith("SUPABASE_ACCESS_TOKEN="));
const token = tokenLine?.slice("SUPABASE_ACCESS_TOKEN=".length).trim();
if (!token) {
  console.error("NO_TOKEN");
  process.exit(1);
}

const query = [
  `DO $$ BEGIN CREATE TYPE "ForumDeleteWarningStatus" AS ENUM ('ACTIVE', 'CANCELLED', 'RESPONDED', 'DELETED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `CREATE TABLE IF NOT EXISTS "ForumDeleteWarning" ("id" TEXT NOT NULL PRIMARY KEY, "guildId" TEXT NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE, "threadId" TEXT NOT NULL, "parentChannelId" TEXT, "ownerId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "reason" TEXT, "warningMessageId" TEXT, "durationSeconds" INTEGER NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "status" "ForumDeleteWarningStatus" NOT NULL DEFAULT 'ACTIVE', "cancelledById" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ForumDeleteWarning_guildId_threadId_key" ON "ForumDeleteWarning"("guildId", "threadId");`,
  `CREATE INDEX IF NOT EXISTS "ForumDeleteWarning_guildId_status_expiresAt_idx" ON "ForumDeleteWarning"("guildId", "status", "expiresAt");`,
  `CREATE INDEX IF NOT EXISTS "ForumDeleteWarning_threadId_status_idx" ON "ForumDeleteWarning"("threadId", "status");`,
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
console.log(response.status);
console.log(body.slice(0, 800));
if (!response.ok) process.exit(1);
