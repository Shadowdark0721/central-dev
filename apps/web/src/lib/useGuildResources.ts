import { useEffect, useState } from "react";
import { api } from "./api-client";

export interface GuildChannelInfo {
  id: string;
  name: string;
  type: string;
  parentId: string | null;
  position: number;
}

export interface GuildRoleInfo {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
  hoist: boolean;
}

export interface GuildResources {
  channels: GuildChannelInfo[];
  roles: GuildRoleInfo[];
}

const cache = new Map<string, GuildResources>();

export function useGuildResources(guildId: string) {
  const [resources, setResources] = useState<GuildResources | null>(
    () => cache.get(guildId) ?? null,
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    const cached = cache.get(guildId);
    if (cached) {
      setResources(cached);
      return;
    }
    let alive = true;
    api
      .get<GuildResources>(`/api/guilds/${guildId}/resources`)
      .then((data) => {
        if (!alive) return;
        cache.set(guildId, data);
        setResources(data);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "Error");
      });
    return () => {
      alive = false;
    };
  }, [guildId]);

  return { resources, error };
}
