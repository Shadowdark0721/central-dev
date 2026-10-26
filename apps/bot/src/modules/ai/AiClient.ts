import { logger } from "../../logger.js";
import type { AiConfig, AiEndpoint } from "./AiConfig.js";
import { endpointReady } from "./AiConfig.js";

export type AiRole = "chat" | "classifier";

export type AiImage = { mimeType: string; data: string };

export type AiRequest = {
  role: AiRole;
  system: string;
  user: string;
  images?: AiImage[];
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
};

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

type OpenAiResponse = {
  choices?: { message?: { content?: string } }[];
};

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const MAX_WAIT_MS = 15_000;
const MIN_GAP_MS = 900;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayMs(error: Error): number | null {
  const match = /^AI_\d{3}:(\d+)/.exec(error.message);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? Math.min(value, MAX_WAIT_MS) : null;
}

function stripJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  const fenced = trimmed.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  if (fenced.startsWith("{")) return fenced;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start >= 0 && end > start) return fenced.slice(start, end + 1);
  return trimmed;
}

export class AiClient {
  private queue: Promise<void> = Promise.resolve();
  private lastCallAt = 0;

  constructor(private readonly config: AiConfig) {}

  private async throttle(): Promise<void> {
    const previous = this.queue;
    let release: () => void = () => undefined;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    const gap = this.lastCallAt + MIN_GAP_MS - Date.now();
    if (gap > 0) await wait(gap);
    this.lastCallAt = Date.now();
    release();
  }

  isReady(role: AiRole): boolean {
    if (!this.config.enabled) return false;
    return endpointReady(this.config[role]);
  }

  get chatModel(): string {
    return this.config.chat.model;
  }

  get classifierModel(): string {
    return this.config.classifier.model;
  }

  get chatProvider(): string {
    return this.config.chat.provider;
  }

  get classifierProvider(): string {
    return this.config.classifier.provider;
  }

  async generate(request: AiRequest): Promise<string> {
    const endpoint = this.config[request.role];
    if (!this.isReady(request.role)) {
      throw new Error(`La IA de ${request.role} no esta configurada`);
    }
    if (endpoint.provider === "mock") {
      return request.json ? '{"action":"ninguna"}' : "Modo mock: no hay proveedor configurado.";
    }
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        await this.throttle();
        const text = await this.call(endpoint, request);
        return request.json ? stripJson(text) : text.trim();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (!this.isRetryable(lastError) || attempt === MAX_ATTEMPTS - 1) break;
        const suggested = retryDelayMs(lastError);
        await wait(suggested ?? 1500 * (attempt + 1));
      }
    }
    const backup = this.config.fallback;
    if (request.role === "chat" && backup) {
      try {
        await this.throttle();
        const text = await this.call(backup, request);
        logger.warn({ model: backup.model }, "Central respondio con el proveedor de respaldo");
        return text.trim();
      } catch (error) {
        logger.warn({ err: error }, "Tambien fallo el proveedor de respaldo");
      }
    }
    throw lastError ?? new Error("Fallo la llamada a la IA");
  }

  private isRetryable(error: Error): boolean {
    const match = /^AI_(\d{3})/.exec(error.message);
    if (!match) return false;
    return RETRYABLE.has(Number(match[1]));
  }

  private async call(endpoint: AiEndpoint, request: AiRequest): Promise<string> {
    if (endpoint.provider === "gemini") return this.callGemini(endpoint, request);
    return this.callOpenAi(endpoint, request);
  }

  private async callGemini(endpoint: AiEndpoint, request: AiRequest): Promise<string> {
    const url = `${endpoint.baseUrl}/models/${endpoint.model}:generateContent?key=${endpoint.apiKey}`;
    const parts: Record<string, unknown>[] = [{ text: request.user }];
    for (const image of request.images ?? []) {
      parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
    }
    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: request.temperature ?? 0.4,
        maxOutputTokens: request.maxTokens ?? 400,
        ...(request.json ? { responseMimeType: "application/json" } : {}),
      },
    };
    const response = await this.post(url, body, {});
    const parsed = response.body as GeminiResponse;
    const text = parsed.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    if (!text) throw new Error(`AI_${response.status}: respuesta vacia`);
    return text;
  }

  private async callOpenAi(endpoint: AiEndpoint, request: AiRequest): Promise<string> {
    const url = `${endpoint.baseUrl}/chat/completions`;
    const images = request.images ?? [];
    const userContent = images.length
      ? [
          { type: "text", text: request.user },
          ...images.map((image) => ({
            type: "image_url",
            image_url: { url: `data:${image.mimeType};base64,${image.data}` },
          })),
        ]
      : request.user;
    const body: Record<string, unknown> = {
      model: endpoint.model,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: userContent },
      ],
      temperature: request.temperature ?? 0.4,
      max_tokens: request.maxTokens ?? 400,
    };
    if (request.json && endpoint.provider !== "cloudflare") {
      body.response_format = { type: "json_object" };
    }
    const response = await this.post(url, body, { Authorization: `Bearer ${endpoint.apiKey}` });
    const parsed = response.body as OpenAiResponse;
    const text = parsed.choices?.[0]?.message?.content ?? "";
    if (!text) throw new Error(`AI_${response.status}: respuesta vacia`);
    return text;
  }

  private async post(
    url: string,
    body: Record<string, unknown>,
    headers: Record<string, string>,
  ): Promise<{ status: number; body: unknown }> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`AI_timeout: ${message}`);
    }
    const raw = await response.text();
    if (!response.ok) {
      logger.warn(
        { status: response.status, body: raw.slice(0, 200), url: url.split("?")[0] },
        "Fallo la llamada a la IA",
      );
      const suggested = /"retryDelay":\s*"(\d+)(?:\.\d+)?s"/.exec(raw);
      const retryMs = suggested ? Number(suggested[1]) * 1000 : 0;
      throw new Error(`AI_${response.status}:${retryMs}: ${raw.slice(0, 160)}`);
    }
    try {
      return { status: response.status, body: JSON.parse(raw) };
    } catch {
      throw new Error("AI_parse: respuesta no es JSON");
    }
  }
}
