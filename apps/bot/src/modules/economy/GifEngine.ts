const CACHE_TTL_MS = 10 * 60 * 1000;

export class GifEngine {
  private cache = new Map<string, { url: string; at: number }>();
  private key: string | undefined;

  constructor(apiKey?: string) {
    this.key = apiKey?.trim() || undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.key);
  }

  async getGif(searchTerm: string): Promise<string | null> {
    if (!this.key) {
      return null;
    }
    const cached = this.cache.get(searchTerm);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.url;
    }
    try {
      const url =
        "https://api.giphy.com/v1/gifs/search" +
        `?api_key=${encodeURIComponent(this.key)}` +
        `&q=${encodeURIComponent(searchTerm)}` +
        "&limit=1&rating=r";
      const response = await fetch(url);
      if (!response.ok) {
        return null;
      }
      const body = (await response.json()) as {
        data?: { images?: { original?: { url?: string } } }[];
      };
      const gifUrl = body.data?.[0]?.images?.original?.url ?? null;
      if (!gifUrl) {
        return null;
      }
      this.cache.set(searchTerm, { url: gifUrl, at: Date.now() });
      return gifUrl;
    } catch {
      return null;
    }
  }
}
