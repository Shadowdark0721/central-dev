import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pnpm = process.env.npm_execpath;

if (!pnpm) {
  console.error("Ejecuta con: pnpm dev:test");
  process.exit(1);
}

const run = (args) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [pnpm, ...args], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env },
    });
    child.on("close", (code) => resolve(code ?? 0));
    child.on("error", (err) => {
      console.error(err);
      resolve(1);
    });
  });

const generateCode = await run(["--filter", "@central-dev/db", "generate"]);
if (generateCode !== 0) {
  process.exit(generateCode);
}
const pushCode = await run(["--filter", "@central-dev/db", "db:push"]);
if (pushCode !== 0) {
  console.error("db push fallo. Revisa el schema antes de seguir.");
  process.exit(pushCode);
}

const api = spawn(
  process.execPath,
  [pnpm, "--filter", "@central-dev/api", "dev"],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      BOT_PROFILE: "test",
      START_BOT: "true",
      DOTENV_CONFIG_PATH: join(root, ".env"),
    },
  },
);
const web = spawn(
  process.execPath,
  [pnpm, "--filter", "@central-dev/web", "dev"],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env },
  },
);

let exiting = false;
const stop = () => {
  if (exiting) {
    return;
  }
  exiting = true;
  api.kill("SIGTERM");
  web.kill("SIGTERM");
  setTimeout(() => process.exit(0), 500);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
api.on("exit", stop);
web.on("exit", stop);
