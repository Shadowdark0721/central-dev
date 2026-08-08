import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const targets = [
  join(root, "packages/db/prisma/sim-flow.db"),
  join(root, "packages/db/prisma/sim-flow.db-journal"),
  join(root, "packages/db/prisma/sim-flow.db-wal"),
  join(root, "packages/db/prisma/sim-flow.db-shm"),
];

let removed = 0;
for (const target of targets) {
  if (existsSync(target)) {
    rmSync(target);
    removed += 1;
  }
}
console.log(
  removed > 0
    ? `Sim DB limpiada (${removed} archivo(s))`
    : "No habia sim DB que limpiar",
);
