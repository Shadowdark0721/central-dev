import { Avatar } from "./Avatar";
import { discordAvatarUrl, shortDiscordTag } from "../lib/discord";

export function DiscordUser({
  userId,
  name,
  avatarUrl,
  avatarHash,
  size = "sm",
  monoId = true,
}: {
  userId: string;
  name?: string | null;
  avatarUrl?: string | null;
  avatarHash?: string | null;
  size?: "sm" | "md";
  monoId?: boolean;
}) {
  const src =
    avatarUrl && avatarUrl.length > 0
      ? avatarUrl
      : discordAvatarUrl(userId, avatarHash);
  const label = shortDiscordTag(userId, name);
  return (
    <div className="discord-user">
      <Avatar src={src} name={label} size={size} />
      <div className="discord-user__meta">
        <span className="discord-user__name">{label}</span>
        {monoId && (
          <span className="discord-user__id text-mono">{userId}</span>
        )}
      </div>
    </div>
  );
}
