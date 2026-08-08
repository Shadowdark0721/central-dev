import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance, FastifyReply } from "fastify";
import { devLog } from "@central-dev/bot/devLog";
import { apiConfig } from "../env.js";
import { requireAuth } from "../plugins/auth.js";

const currentDir = dirname(fileURLToPath(import.meta.url));
const botRoot = join(currentDir, "../../../bot");
const simScript = join(botRoot, "scripts/simulateFlow.ts");

const SIM_AREAS = new Set([
  "all",
  "tickets",
  "autoroles",
  "postulaciones",
  "economia",
  "minijuegos",
]);

let simRunning = false;
let simChild: ChildProcess | null = null;
let simTimeout: NodeJS.Timeout | null = null;

function releaseSimLock(): void {
  simRunning = false;
  simChild = null;
  if (simTimeout) {
    clearTimeout(simTimeout);
    simTimeout = null;
  }
}

function disabled(reply: FastifyReply): FastifyReply {
  return reply
    .code(404)
    .send({ error: "El Dev Command Center esta desactivado" });
}

function pushSimLine(line: string, isError: boolean): void {
  process.stdout.write(`${line}\n`);
  if (line.startsWith("SIM_REPORT=")) {
    try {
      const report = JSON.parse(line.slice("SIM_REPORT=".length)) as {
        ok: boolean;
        pass: number;
        fail: number;
        filter: string;
        durationMs: number;
      };
      devLog.push({
        level: report.ok ? 30 : 50,
        time: Date.now(),
        msg: `Reporte: ${report.pass} PASS, ${report.fail} FAIL (area ${report.filter}, ${report.durationMs}ms)`,
        pkg: "sim",
        event: true,
      });
      return;
    } catch {
      void 0;
    }
  }
  devLog.push({
    level: isError ? 50 : 30,
    time: Date.now(),
    msg: line,
    pkg: "sim",
  });
}

export async function devRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("onClose", async () => {
    if (simChild && simChild.exitCode === null) {
      simChild.kill("SIGKILL");
    }
    releaseSimLock();
  });

  app.get(
    "/dev/status",
    { preHandler: [requireAuth] },
    async () => ({ enabled: apiConfig.devEnabled }),
  );

  app.get(
    "/dev/logs/history",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!apiConfig.devEnabled) {
        return disabled(reply);
      }
      const query = request.query as { limit?: string };
      const limit = Math.min(500, Math.max(1, Number(query.limit) || 100));
      return { items: devLog.history(limit) };
    },
  );

  app.get(
    "/dev/logs",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!apiConfig.devEnabled) {
        return disabled(reply);
      }
      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      const send = (data: unknown): void => {
        reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
      };
      reply.raw.write(": conectado\n\n");
      const unsubscribe = devLog.subscribe((entry) => send(entry));
      const heartbeat = setInterval(() => {
        reply.raw.write(": ping\n\n");
      }, 15000);
      request.raw.on("close", () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    },
  );

  app.get(
    "/dev/health",
    { preHandler: [requireAuth] },
    async (_request, reply) => {
      if (!apiConfig.devEnabled) {
        return disabled(reply);
      }
      let bot: { uptime: number | null; guilds: number | null } | null = null;
      try {
        const { getClient } = await import("@central-dev/bot/clientStore");
        const client = getClient();
        bot = {
          uptime: client.uptime ?? null,
          guilds: client.guilds?.cache.size ?? null,
        };
      } catch {
        bot = null;
      }
      const memory = process.memoryUsage();
      return {
        enabled: true,
        uptime: process.uptime(),
        memory: {
          rss: memory.rss,
          heapTotal: memory.heapTotal,
          heapUsed: memory.heapUsed,
        },
        node: process.version,
        pid: process.pid,
        bot,
      };
    },
  );

  app.post(
    "/dev/simulate",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!apiConfig.devEnabled) {
        return disabled(reply);
      }
      if (simRunning) {
        return reply
          .code(409)
          .send({ ok: false, reason: "Ya hay una simulacion en curso" });
      }
      const query = request.query as { area?: string };
      const area = String(query.area ?? "all").trim() || "all";
      if (!SIM_AREAS.has(area)) {
        return reply.code(400).send({ ok: false, reason: "Area invalida" });
      }
      let tsxCli: string;
      try {
        tsxCli = createRequire(join(botRoot, "package.json")).resolve(
          "tsx/cli",
        );
      } catch {
        return reply
          .code(503)
          .send({ ok: false, reason: "tsx no esta disponible" });
      }
      const args = [
        tsxCli,
        simScript,
        ...(area !== "all" ? [`--filter=${area}`] : []),
      ];
      const child = spawn(process.execPath, args, {
        cwd: botRoot,
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
      });
      simRunning = true;
      simChild = child;
      simTimeout = setTimeout(() => {
        if (simRunning) {
          child.kill("SIGKILL");
        }
      }, 10 * 60 * 1000);
      let pending = "";
      const forward = (chunk: Buffer, isError: boolean): void => {
        pending += chunk.toString("utf8");
        const lines = pending.split(/\r?\n/);
        pending = lines.pop() ?? "";
        for (const line of lines) {
          pushSimLine(line, isError);
        }
      };
      child.stdout?.on("data", (chunk: Buffer) => forward(chunk, false));
      child.stderr?.on("data", (chunk: Buffer) => forward(chunk, true));
      child.on("error", (err) => {
        releaseSimLock();
        devLog.push({
          level: 50,
          time: Date.now(),
          msg: `No se pudo lanzar la simulacion: ${err.message}`,
          pkg: "sim",
          event: true,
        });
      });
      child.on("close", (code) => {
        releaseSimLock();
        devLog.push({
          level: code === 0 ? 30 : 50,
          time: Date.now(),
          msg: `Simulacion terminada (exit ${code ?? -1})`,
          pkg: "sim",
          event: true,
        });
      });
      devLog.push({
        level: 30,
        time: Date.now(),
        msg: `Simulacion lanzada (area ${area}, pid ${child.pid ?? "?"})`,
        pkg: "sim",
        event: true,
      });
      return { ok: true, pid: child.pid ?? null };
    },
  );
}
