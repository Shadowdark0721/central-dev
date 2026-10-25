export type AiProvider = "gemini" | "opencode" | "mock";

export type AiConfig = {
  enabled: boolean;
  provider: AiProvider;
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  classifierModel: string;
  timeoutMs: number;
  dailyCallLimit: number;
  userRatePerMinute: number;
  maxReplyChars: number;
};

function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readProvider(value: string | undefined): AiProvider {
  if (value === "opencode" || value === "mock") return value;
  return "gemini";
}

export function readAiConfig(): AiConfig {
  const provider = readProvider(process.env.AI_PROVIDER?.trim().toLowerCase());
  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const opencodeKey = process.env.OPENCODE_API_KEY?.trim() ?? "";
  const apiKey = provider === "opencode" ? opencodeKey : geminiKey;
  const baseUrl =
    process.env.AI_BASE_URL?.trim() ||
    (provider === "opencode" ? "https://opencode.ai/zen/v1" : "https://generativelanguage.googleapis.com/v1beta");

  return {
    enabled: process.env.AI_ENABLED?.trim() !== "false" && (provider === "mock" || apiKey.length > 0),
    provider,
    baseUrl,
    apiKey,
    chatModel: process.env.AI_MODEL_CHAT?.trim() || "gemini-3.5-flash-lite",
    classifierModel: process.env.AI_MODEL_CLASSIFIER?.trim() || "gemini-3.5-flash-lite",
    timeoutMs: readNumber(process.env.AI_TIMEOUT_MS, 15000),
    dailyCallLimit: readNumber(process.env.AI_DAILY_CALL_LIMIT, 600),
    userRatePerMinute: readNumber(process.env.AI_USER_RATE_PER_MINUTE, 4),
    maxReplyChars: readNumber(process.env.AI_MAX_REPLY_CHARS, 900),
  };
}
