export function sweepExpiredNumbers(
  map: Map<string, number>,
  maxAgeMs: number,
  now = Date.now(),
): void {
  if (map.size < 256) return;
  for (const [key, ts] of map) {
    if (now - ts > maxAgeMs) {
      map.delete(key);
    }
  }
}
