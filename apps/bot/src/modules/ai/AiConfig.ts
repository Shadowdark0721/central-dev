export type AiProvider = "gemini" | "opencode" | "cloudflare" | "mock";

export type AiEndpoint = {
  provider: AiProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
};

export type AiConfig = {
  enabled: boolean;
  chat: AiEndpoint;
  classifier: AiEndpoint;
  fallback: AiEndpoint | null;
  timeoutMs: number;
  dailyCallLimit: number;
  userRatePerMinute: number;
  maxReplyChars: number;
};

const DEFAULT_MODELS: Record<AiProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  opencode: "jev-1.13-free",
  cloudflare: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  mock: "mock",
};

function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readProvider(value: string | undefined, fallback: AiProvider): AiProvider {
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === "gemini" ||
    normalized === "opencode" ||
    normalized === "cloudflare" ||
    normalized === "mock"
  ) {
    return normalized;
  }
  return fallback;
}

function readApiKey(provider: AiProvider): string {
  if (provider === "gemini") return process.env.GEMINI_API_KEY?.trim() ?? "";
  if (provider === "opencode") return process.env.OPENCODE_API_KEY?.trim() ?? "";
  if (provider === "cloudflare") return process.env.CLOUDFLARE_AI_TOKEN?.trim() ?? "";
  return "";
}

function readBaseUrl(provider: AiProvider): string {
  if (provider === "gemini") return "https://generativelanguage.googleapis.com/v1beta";
  if (provider === "opencode") return "https://opencode.ai/zen/v1";
  if (provider === "cloudflare") {
    const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "";
    return account ? `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1` : "";
  }
  return "";
}

function readEndpoint(role: "CHAT" | "CLASSIFIER", fallback: AiProvider): AiEndpoint {
  const provider = readProvider(process.env[`AI_PROVIDER_${role}`], fallback);
  return {
    provider,
    baseUrl: process.env[`AI_BASE_URL_${role}`]?.trim() || readBaseUrl(provider),
    apiKey: readApiKey(provider),
    model: process.env[`AI_MODEL_${role}`]?.trim() || DEFAULT_MODELS[provider],
  };
}

export function endpointReady(endpoint: AiEndpoint): boolean {
  if (endpoint.provider === "mock") return true;
  return endpoint.apiKey.length > 0 && endpoint.baseUrl.length > 0;
}

function readFallbackEndpoint(provider: AiProvider, primary: AiEndpoint): AiEndpoint | null {
  if (provider === "mock" || provider === primary.provider) return null;
  const endpoint: AiEndpoint = {
    provider,
    baseUrl: process.env.AI_BASE_URL_FALLBACK?.trim() || readBaseUrl(provider),
    apiKey: readApiKey(provider),
    model: process.env.AI_MODEL_FALLBACK?.trim() || DEFAULT_MODELS[provider],
  };
  return endpointReady(endpoint) ? endpoint : null;
}

export function readAiConfig(): AiConfig {
  const fallback = readProvider(process.env.AI_PROVIDER, "gemini");
  const chat = readEndpoint("CHAT", fallback);
  return {
    enabled: process.env.AI_ENABLED?.trim() !== "false",
    chat,
    classifier: readEndpoint("CLASSIFIER", fallback),
    fallback: readFallbackEndpoint(
      readProvider(process.env.AI_PROVIDER_FALLBACK, "cloudflare"),
      chat,
    ),
    timeoutMs: readNumber(process.env.AI_TIMEOUT_MS, 15000),
    dailyCallLimit: readNumber(process.env.AI_DAILY_CALL_LIMIT, 600),
    userRatePerMinute: readNumber(process.env.AI_USER_RATE_PER_MINUTE, 4),
    maxReplyChars: readNumber(process.env.AI_MAX_REPLY_CHARS, 900),
  };
}
