type WebResult = { title: string; url: string; text: string };

type Cached = { at: number; results: WebResult[] | null };

const cache = new Map<string, Cached>();
const TTL_MS = 10 * 60_000;
const MAX_CACHE = 100;

function searchUrl(): string {
  return process.env.AI_SEARCH_URL?.trim() || "https://api.exa.ai/search";
}

function apiKey(): string {
  return process.env.EXA_API_KEY?.trim() ?? "";
}

export function webSearchReady(): boolean {
  return apiKey().length > 0;
}

export async function searchWeb(query: string, count = 4): Promise<WebResult[] | null> {
  const key = apiKey();
  if (!key) return null;
  const clean = query.replace(/\s+/g, " ").trim().slice(0, 300);
  if (clean.length < 8) return null;
  const cached = cache.get(clean.toLowerCase());
  if (cached && Date.now() - cached.at < TTL_MS) return cached.results;

  let response: Response;
  try {
    response = await fetch(searchUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        query: clean,
        type: "auto",
        numResults: Math.min(Math.max(count, 1), 8),
        contents: { highlights: true },
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    return null;
  }

  if (!response.ok) {
    cache.set(clean.toLowerCase(), { at: Date.now(), results: null });
    return null;
  }

  const body = (await response.json().catch(() => null)) as
    | { results?: { title?: string; url?: string; highlights?: string[]; text?: string }[] }
    | null;
  if (!body?.results) {
    cache.set(clean.toLowerCase(), { at: Date.now(), results: null });
    return null;
  }

  const results: WebResult[] = body.results
    .filter((item) => Boolean(item.url))
    .slice(0, 5)
    .map((item) => ({
      title: (item.title ?? item.url ?? "").slice(0, 160),
      url: item.url ?? "",
      text: (item.highlights?.join(" ") ?? item.text ?? "").replace(/\s+/g, " ").slice(0, 700),
    }))
    .filter((item) => item.url.length > 0);

  const payload = results.length > 0 ? results : null;
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(clean.toLowerCase(), { at: Date.now(), results: payload });
  return payload;
}

export function formatWebResults(results: WebResult[]): string {
  return results
    .map(
      (item, index) =>
        `${index + 1}. ${item.title} (${item.url})\n${item.text || "sin extracto"}`,
    )
    .join("\n\n");
}
