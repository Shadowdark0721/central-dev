export function discordAvatarUrl(
  userId: string,
  avatar: string | null | undefined,
  size = 64,
): string {
  if (avatar) {
    const ext = avatar.startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/avatars/${userId}/${avatar}.${ext}?size=${size}`;
  }
  let index = 0;
  try {
    index = Number((BigInt(userId) >> 22n) % 6n);
  } catch {
    index = 0;
  }
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}

export function shortDiscordTag(userId: string, name?: string | null): string {
  if (name && name.trim()) return name.trim();
  if (userId.length <= 6) return userId;
  return `${userId.slice(0, 4)}...${userId.slice(-4)}`;
}
