import { useState } from "react";

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

function initials(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "?";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const show = src && !failed;
  const sizeClass = size === "md" ? "" : `avatar--${size}`;
  return (
    <div className={`avatar ${sizeClass} ${className}`} aria-label={name}>
      {show ? (
        <img
          src={src ?? undefined}
          alt={name}
          onError={() => setFailed(true)}
          loading="lazy"
        />
      ) : (
        <span>{initials(name)}</span>
      )}
    </div>
  );
}

interface DiscordIconProps {
  id: string;
  icon: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
}

export function DiscordGuildIcon({ id, icon, name, size = "md" }: DiscordIconProps) {
  const src = icon ? `https://cdn.discordapp.com/icons/${id}/${icon}.png?size=64` : null;
  return <Avatar src={src} name={name} size={size} />;
}
