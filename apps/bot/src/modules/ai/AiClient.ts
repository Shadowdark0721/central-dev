import { logger } from "../../logger.js";
import type { AiConfig } from "./AiConfig.js";

export type AiRequest = {
  model?: string;
  system: string;
  user: string;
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

export class AiClient {
  constructor(private readonly config: AiConfig) {}

  get enabled(): boolean {
    return this.config.enabled;
  }

  get chatModel(): string {
    return this.config.chatModel;
  }

  get classifierModel(): string {
    return this.config.classifierModel;
  }

  async generate(request: AiRequest): Promise<string> {
    if (!this.config.enabled) {
      throw new Error("La IA esta desactivada");
    }
    if (this.config.provider === "mock") {
      return request.json ? '{"action":"ninguna"}' : "Modo mock: no hay proveedor configurado.";
    }
    const model = request.model ?? this.config.chatModel;
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const text =
          this.config.provider === "opencode"
            ? await this.callOpenAi(model, request)
            : await this.callGemini(model, request);
        return text.trim();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const retryable = /^AI_(429|5\d\d)/.test(lastError.message);
        if (!retryable || attempt === 1) break;
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    throw lastError ?? new Error("Fallo la llamada a la IA");
  }

  private async callGemini(model: string, request: AiRequest): Promise<string> {
    const url = `${this.config.baseUrl}/models/${model}:generateContent?key=${this.config.apiKey}`;
    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: "user", parts: [{ text: request.user }] }],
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

  private async callOpenAi(model: string, request: AiRequest): Promise<string> {
    const url = `${this.config.baseUrl}/chat/completions`;
    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
      temperature: request.temperature ?? 0.4,
      max_tokens: request.maxTokens ?? 400,
      ...(request.json ? { response_format: { type: "json_object" } } : {}),
    };
    const response = await this.post(
      url,
      body,
      { Authorization: `Bearer ${this.config.apiKey}` },
    );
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
      logger.warn({ status: response.status, body: raw.slice(0, 200) }, "Fallo la llamada a la IA");
      throw new Error(`AI_${response.status}: ${raw.slice(0, 160)}`);
    }
    try {
      return { status: response.status, body: JSON.parse(raw) };
    } catch {
      throw new Error("AI_parse: respuesta no es JSON");
    }
  }
}
