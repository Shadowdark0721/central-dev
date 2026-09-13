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

const guildId = process.argv[2] ?? "1485419548571336737";

const query = [
  `UPDATE "Guild"
   SET "activityEnabled" = true,
       "xpEnabled" = true,
       "activityAnnounceChannelId" = COALESCE("activityAnnounceChannelId", "announcementChannelId"),
       "xpAnnounceChannelId" = COALESCE("xpAnnounceChannelId", "announcementChannelId")
   WHERE "id" = '${guildId}';`,
  `SELECT "id", "activityEnabled", "xpEnabled", "activityAnnounceChannelId", "xpAnnounceChannelId" FROM "Guild" WHERE "id" = '${guildId}';`,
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
console.log(body.slice(0, 600));
