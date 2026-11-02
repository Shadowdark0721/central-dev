import { config } from "dotenv";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

config({ path: "../../.env", quiet: true });

const { aiAssistant } = await import("../src/modules/ai/AiAssistantService.js");
const { FORUM_RUBRICS, MAIN_FORUMS, forumIdByName } = await import(
  "../src/modules/ai/ForumRubrics.js"
);

const API = "https://discord.com/api/v10";
const TOKEN = process.env.DISCORD_TOKEN?.trim() ?? "";
const GUILD = process.env.AUDIT_GUILD_ID?.trim() || "1485419548571336737";

const args = process.argv.slice(2);
const forumArg = args.includes("--forum") ? args[args.indexOf("--forum") + 1] : "main";
const budgetArg = args.includes("--budget") ? Number(args[args.indexOf("--budget") + 1]) : 400;
const hoursArg = args.includes("--hours") ? Number(args[args.indexOf("--hours") + 1]) : 24;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function createdAt(id: string): number {
  return Number((BigInt(id) >> 22n) + 1420070400000n);
}

type Thread = {
  id: string;
  name: string;
  parent_id: string;
  owner_id?: string;
  thread_metadata?: { archived?: boolean; archive_timestamp?: string };
};
type Row = {
  forum: string;
  threadId: string;
  title: string;
  ownerId: string | null;
  verdict: string;
  destination: string;
  confidence: string;
  motivo: string;
  error: string | null;
};

async function api(path: string): Promise<unknown> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(`${API}${path}`, {
      headers: { Authorization: `Bot ${TOKEN}` },
    });
    if (response.status === 429) {
      const body = (await response.json().catch(() => ({}))) as { retry_after?: number };
      await sleep(Math.ceil((body.retry_after ?? 1) * 1000));
      continue;
    }
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`${path} -> ${response.status} ${text.slice(0, 120)}`);
    }
    return response.json();
  }
  throw new Error(`${path} -> demasiados 429`);
}

async function listArchived(forumId: string): Promise<Thread[]> {
  const seen = new Map<string, Thread>();
  let before: string | undefined;
  for (let page = 0; page < 3; page += 1) {
    const query = before ? `?limit=100&before=${encodeURIComponent(before)}` : "?limit=100";
    const data = (await api(`/channels/${forumId}/threads/archived/public${query}`)) as {
      threads?: Thread[];
      has_more?: boolean;
    };
    const batch = data.threads ?? [];
    for (const thread of batch) seen.set(thread.id, thread);
    if (!data.has_more || batch.length === 0) break;
    before = batch[batch.length - 1].thread_metadata?.archive_timestamp;
    if (!before) break;
  }
  return [...seen.values()];
}

async function listThreads(forumId: string): Promise<Thread[]> {
  const seen = new Map<string, Thread>();
  const active = (await api(`/guilds/${GUILD}/threads/active`)) as { threads?: Thread[] };
  for (const thread of active.threads ?? []) {
    if (thread.parent_id === forumId) seen.set(thread.id, thread);
  }
  for (const thread of await listArchived(forumId)) {
    if (thread.parent_id === forumId) seen.set(thread.id, thread);
  }
  return [...seen.values()];
}

async function threadInfo(
  threadId: string,
  ownerId: string | null,
): Promise<{ text: string; files: number; embeds: number; error: string | null }> {
  try {
    const messages = (await api(`/channels/${threadId}/messages?limit=20`)) as {
      id: string;
      content?: string;
      author?: { id?: string };
      attachments?: unknown[];
      embeds?: unknown[];
    }[];
    const ordered = [...messages].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    let files = 0;
    let embeds = 0;
    const parts: string[] = [];
    for (const message of ordered) {
      if (ownerId && message.author?.id && message.author.id !== ownerId) continue;
      files += message.attachments?.length ?? 0;
      embeds += message.embeds?.length ?? 0;
      const content = (message.content ?? "").trim();
      if (content) parts.push(content);
    }
    return { text: parts.join("\n").trim(), files, embeds, error: null };
  } catch (error) {
    return { text: "", files: 0, embeds: 0, error: String(error).slice(0, 120) };
  }
}

function buildPayload(
  forumName: string,
  rule: string,
  title: string,
  files: number,
  embeds: number,
  text: string,
): string {
  const others = Object.entries(FORUM_RUBRICS)
    .filter(([, entry]) => entry.name !== forumName)
    .map(([, entry]) => `- ${entry.name}: ${entry.rule}`)
    .join("\n");
  return [
    `Foro actual: ${forumName}`,
    `Regla del foro actual: ${rule}`,
    "Otros foros:",
    others,
    `Titulo del post: ${title}`,
    `Adjuntos: ${files} archivos, ${embeds} embeds`,
    "Texto del post:",
    text.slice(0, 1500) || "(sin texto)",
  ].join("\n");
}

async function main(): Promise<void> {
  if (!TOKEN) throw new Error("Falta DISCORD_TOKEN");
  if (!aiAssistant.classifierEnabled) throw new Error("El clasificador no esta configurado");

  const names = forumArg === "main" ? MAIN_FORUMS : forumArg === "all" ? Object.values(FORUM_RUBRICS).map((r) => r.name) : [forumArg];
  const rows: Row[] = [];
  let calls = 0;

  for (const name of names) {
    const forumId = forumIdByName(name);
    if (!forumId) {
      console.log(`foro desconocido: ${name}`);
      continue;
    }
    const rubric = FORUM_RUBRICS[forumId];
    const all = await listThreads(forumId);
    const cutoff = Date.now() - hoursArg * 3600_000;
    const threads = all.filter((thread) => createdAt(thread.id) >= cutoff);
    console.log(`\n[${name}] ${threads.length} nuevos de las ultimas ${hoursArg}h (${all.length - threads.length} viejos salteados)`);

    for (const thread of threads) {
      if (calls >= budgetArg) {
        console.log(`  tope de ${budgetArg} clasificaciones alcanzado, corto aca`);
        break;
      }
      let text = "";
      let files = 0;
      let embeds = 0;
      let fetchError: string | null = null;
      const info = await threadInfo(thread.id, thread.owner_id ?? null);
      text = info.text;
      files = info.files;
      embeds = info.embeds;
      fetchError = info.error;
      if (fetchError && thread.name.length < 12) {
        rows.push({ forum: name, threadId: thread.id, title: thread.name, ownerId: thread.owner_id ?? null, verdict: "error", destination: "", confidence: "", motivo: "", error: fetchError });
        continue;
      }
      if (text.length < 12 && files === 0 && embeds === 0 && thread.name.length < 12) {
        rows.push({ forum: name, threadId: thread.id, title: thread.name, ownerId: thread.owner_id ?? null, verdict: "sin-texto", destination: "", confidence: "", motivo: "", error: null });
        continue;
      }
      calls += 1;
      const payload = buildPayload(name, rubric.rule, thread.name, files, embeds, text);
      let raw = await aiAssistant.classifyPost(payload);
      if (!raw) {
        await sleep(1200);
        raw = await aiAssistant.classifyPost(payload);
      }
      if (!raw) {
        rows.push({ forum: name, threadId: thread.id, title: thread.name, ownerId: thread.owner_id ?? null, verdict: "error", destination: "", confidence: "", motivo: "", error: "sin respuesta" });
        continue;
      }
      let parsed: { veredicto?: string; foro?: string; confianza?: string; motivo?: string } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        rows.push({ forum: name, threadId: thread.id, title: thread.name, ownerId: thread.owner_id ?? null, verdict: "error", destination: "", confidence: "", motivo: "", error: `json invalido: ${raw.slice(0, 80)}` });
        continue;
      }
      rows.push({
        forum: name,
        threadId: thread.id,
        title: thread.name,
        ownerId: thread.owner_id ?? null,
        verdict: String(parsed.veredicto ?? "").toLowerCase(),
        destination: String(parsed.foro ?? "").toLowerCase(),
        confidence: String(parsed.confianza ?? "").toLowerCase(),
        motivo: String(parsed.motivo ?? ""),
        error: null,
      });
      await sleep(250);
    }

    const mine = rows.filter((row) => row.forum === name);
    const fuera = mine.filter((row) => row.verdict === "fuera" && row.confidence === "alta");
    const revisar = mine.filter((row) => row.verdict === "fuera" && row.confidence !== "alta");
    const sinTexto = mine.filter((row) => row.verdict === "sin-texto");
    const errores = mine.filter((row) => row.verdict === "error");
    const ok = mine.filter((row) => row.verdict === "correcto");
    console.log(
      `  correcto ${ok.length} | fuera alta ${fuera.length} | revisar ${revisar.length} | sin texto ${sinTexto.length} | error ${errores.length}`,
    );
    for (const row of fuera) {
      console.log(`  FUERA ${row.threadId} -> ${row.destination} | ${row.title.slice(0, 60)} | ${row.motivo}`);
    }
    for (const row of revisar) {
      console.log(`  DUDA  ${row.threadId} -> ${row.destination} (${row.confidence}) | ${row.title.slice(0, 60)} | ${row.motivo}`);
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPath = join(tmpdir(), `central-audit-${stamp}.json`);
  writeFileSync(reportPath, JSON.stringify(rows, null, 2), "utf8");
  console.log(`\nclasificaciones: ${calls} (~${Math.round(calls * 19.6)} neuronas)`);
  console.log(`reporte: ${reportPath}`);
}

await main();
