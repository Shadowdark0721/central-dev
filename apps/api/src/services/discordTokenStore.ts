type TokenEntry = {
  accessToken: string;
  expiresAt: number;
};

const tokens = new Map<string, TokenEntry>();

export function setDiscordAccessToken(
  userId: string,
  accessToken: string,
  expiresInSeconds: number,
): void {
  const skewMs = 60_000;
  tokens.set(userId, {
    accessToken,
    expiresAt: Date.now() + Math.max(expiresInSeconds, 60) * 1000 - skewMs,
  });
}

export function getDiscordAccessToken(userId: string): string | null {
  const entry = tokens.get(userId);
  if (!entry) {
    return null;
  }
  if (Date.now() >= entry.expiresAt) {
    tokens.delete(userId);
    return null;
  }
  return entry.accessToken;
}
