const WINDOW_MS = 60_000;

export class RateLimiterService {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  try(
    key: string,
    max: number,
    windowMs = WINDOW_MS,
  ): { ok: boolean; retryInSeconds?: number } {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (this.buckets.size >= 256) {
        for (const [bucketKey, existing] of this.buckets) {
          if (existing.resetAt <= now) {
            this.buckets.delete(bucketKey);
          }
        }
      }
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { ok: true };
    }
    if (bucket.count >= max) {
      return {
        ok: false,
        retryInSeconds: Math.ceil((bucket.resetAt - now) / 1000),
      };
    }
    bucket.count += 1;
    return { ok: true };
  }
}
