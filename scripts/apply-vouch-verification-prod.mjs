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
  `ALTER TABLE "Vouch" ADD COLUMN IF NOT EXISTS "verified" BOOLEAN NOT NULL DEFAULT false;`,
  `ALTER TABLE "Vouch" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);`,
  `SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'Vouch' ORDER BY column_name;`,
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
console.log(body.slice(0, 900));
