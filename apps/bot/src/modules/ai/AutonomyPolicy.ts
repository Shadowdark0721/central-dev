import { normalizeWords } from "./AiPermissions.js";

const QUESTION_HINT = /^(?:consejo|error|existe|funciona|hay|me|necesito|no|puedo|que|quien|sabes|se|sirve|tengo|vale)\b/;
const QUESTION_WORDS =
  /\b(?:alguien sabe|alguien me|como|cuando|cuanto|donde|error|me ayudan|me ayuda|no me deja|por que|problema|que es|que son|se puede|sirve|tengo un problema)\b/;
const DIRECTED = /<@!?\d{17,20}>/;
const GREETING =
  /^(?:buenas noches|buenas tardes|buenos dias|buen dia|una consulta|consulta|buenas|hola|che)\b[\s,]*/i;

const recentByChannel = new Map<string, number>();
let dayKey = "";
let answeredToday = 0;

function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function autonomyEnabled(): boolean {
  return (process.env.AI_AUTONOMY ?? "true").trim() !== "false";
}

export function looksLikeQuestion(text: string): boolean {
  const clean = text.trim().replace(GREETING, "");
  if (clean.length < envNumber("AI_AUTONOMY_MIN_CHARS", 12)) return false;
  if (DIRECTED.test(clean)) return false;
  if (/https?:\/\//i.test(clean)) return false;
  if (clean.includes("?") || clean.includes("¿")) return true;
  const normalized = normalizeWords(clean);
  if (QUESTION_WORDS.test(normalized)) return true;
  return QUESTION_HINT.test(normalized);
}

export function questionQuery(text: string): string {
  return text
    .replace(GREETING, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function canAnswer(channelId: string): boolean {
  if (!autonomyEnabled()) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) {
    dayKey = today;
    answeredToday = 0;
  }
  if (answeredToday >= envNumber("AI_AUTONOMY_DAILY_LIMIT", 40)) return false;
  const cooldown = envNumber("AI_AUTONOMY_COOLDOWN_MS", 120_000);
  const last = recentByChannel.get(channelId) ?? 0;
  return Date.now() - last >= cooldown;
}

export function noteAnswer(channelId: string): void {
  answeredToday += 1;
  recentByChannel.set(channelId, Date.now());
  if (recentByChannel.size > 500) {
    const oldest = recentByChannel.keys().next().value;
    if (oldest) recentByChannel.delete(oldest);
  }
}
