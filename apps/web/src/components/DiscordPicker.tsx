import { useEffect, useMemo, useRef, useState } from "react";
import {
  useGuildResources,
  type GuildChannelInfo,
  type GuildRoleInfo,
} from "../lib/useGuildResources";

const TYPE_ICON: Record<string, string> = {
  text: "#",
  voice: "v",
  category: "c",
  news: "#",
  forum: "f",
  stage: "s",
  directory: "d",
};

const TYPE_LABEL: Record<string, string> = {
  text: "Texto",
  voice: "Voz",
  category: "Categoria",
  news: "Anuncios",
  forum: "Foro",
  stage: "Escenario",
  directory: "Directorio",
};

interface DiscordPickerBaseProps {
  guildId: string;
  kind: "channel" | "role";
  placeholder?: string;
  channelTypes?: string[];
}

type DiscordPickerProps = DiscordPickerBaseProps &
  (
    | {
        multiple?: false;
        value: string;
        onChange: (value: string) => void;
      }
    | {
        multiple: true;
        value: string[];
        onChange: (value: string[]) => void;
      }
  );

export function DiscordPicker(props: DiscordPickerProps) {
  const { guildId, kind, placeholder, channelTypes } = props;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const { resources, error } = useGuildResources(guildId);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const channels = useMemo(() => {
    if (kind !== "channel" || !resources) return [];
    return resources.channels.filter((channel) =>
      channelTypes ? channelTypes.includes(channel.type) : true,
    );
  }, [kind, resources, channelTypes]);

  const roles = useMemo(() => {
    if (kind !== "role" || !resources) return [];
    return resources.roles.filter(
      (role) => !role.name.includes("@everyone"),
    );
  }, [kind, resources]);

  const query = search.trim().toLowerCase();
  const filteredChannels = useMemo(() => {
    if (kind !== "channel") return [];
    if (!query) return channels;
    return channels.filter(
      (channel) =>
        channel.name.toLowerCase().includes(query) || channel.id.includes(query),
    );
  }, [kind, channels, query]);

  const filteredRoles = useMemo(() => {
    if (kind !== "role") return [];
    if (!query) return roles;
    return roles.filter(
      (role) => role.name.toLowerCase().includes(query) || role.id.includes(query),
    );
  }, [kind, roles, query]);

  const selectedIds = useMemo(
    () => (props.multiple ? props.value : props.value ? [props.value] : []),
    [props.multiple, props.value],
  );

  const selectedChannels = channels.filter((channel) =>
    selectedIds.includes(channel.id),
  );
  const selectedRoles = roles.filter((role) => selectedIds.includes(role.id));
  const selectedItems =
    kind === "channel" ? selectedChannels : selectedRoles;

  const channelGroups = useMemo(() => {
    if (kind !== "channel") return [];
    const categories = new Map<string, GuildChannelInfo[]>();
    const uncategorized: GuildChannelInfo[] = [];
    for (const channel of filteredChannels) {
      if (channel.type === "category") continue;
      if (channel.parentId && resources) {
        const parent = resources.channels.find(
          (entry) => entry.id === channel.parentId,
        );
        const key = parent ? parent.name : "";
        if (!categories.has(key)) categories.set(key, []);
        categories.get(key)!.push(channel);
      } else {
        uncategorized.push(channel);
      }
    }
    const groups: { label: string; items: GuildChannelInfo[] }[] = [];
    for (const [label, items] of categories) {
      groups.push({ label: label || "General", items });
    }
    groups.push({ label: "Sin categoria", items: uncategorized });
    return groups.filter((group) => group.items.length > 0);
  }, [kind, filteredChannels, resources]);

  const roleGroups = useMemo(() => {
    if (kind !== "role") return [];
    const managed: GuildRoleInfo[] = [];
    const regular: GuildRoleInfo[] = [];
    for (const role of filteredRoles) {
      if (role.managed) managed.push(role);
      else regular.push(role);
    }
    return [
      { label: "Roles", items: regular },
      { label: "Bot / integraciones", items: managed },
    ].filter((group) => group.items.length > 0);
  }, [kind, filteredRoles]);

  const toggle = (id: string) => {
    if (props.multiple) {
      const next = props.value.includes(id)
        ? props.value.filter((value) => value !== id)
        : [...props.value, id];
      props.onChange(next);
    } else {
      props.onChange(id);
      setOpen(false);
      setSearch("");
    }
  };

  const clear = () => {
    if (props.multiple) props.onChange([]);
    else {
      props.onChange("");
      setOpen(false);
      setSearch("");
    }
  };

  const hasSelection = selectedIds.length > 0;
  const hasError = Boolean(error);
  const loading = !resources && !hasError;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="mt-1.5 flex min-h-[38px] w-full items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-left text-sm text-slate-200 transition hover:border-indigo-500/60 focus:border-indigo-500 focus:outline-none"
      >
        {selectedItems.length > 0 ? (
          <div className="flex flex-1 flex-wrap gap-1.5">
            {selectedItems.map((item) => (
              <RenderChip key={item.id} item={item} kind={kind} />
            ))}
          </div>
        ) : (
          <span className="flex-1 text-slate-500">
            {placeholder ??
              (kind === "channel" ? "Elegir canal..." : "Elegir rol...")}
          </span>
        )}
        <span className="text-xs text-slate-500">{open ? "^" : "v"}</span>
      </button>

      {hasSelection && (
        <button
          type="button"
          onClick={clear}
          className="absolute -right-2 -top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-[10px] text-slate-300 transition hover:bg-red-500/80 hover:text-white"
          title="Limpiar"
        >
          x
        </button>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-slate-700 bg-slate-950/95 shadow-2xl backdrop-blur">
          <div className="border-b border-slate-800 p-2">
            <input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                kind === "channel"
                  ? "Buscar canal o ID..."
                  : "Buscar rol o ID..."
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="max-h-72 overflow-y-auto p-1">
            {hasError && (
              <p className="px-3 py-4 text-center text-xs text-amber-300">
                {error}. Asegurate de que el bot este online y en el servidor.
              </p>
            )}
            {loading && (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                Cargando...
              </p>
            )}
            {resources &&
              (kind === "channel"
                ? filteredChannels
                : filteredRoles
              ).length === 0 && (
                <p className="px-3 py-4 text-center text-xs text-slate-500">
                  Sin resultados
                </p>
              )}
            {kind === "channel" &&
              channelGroups.map((group) => (
                <GroupRow
                  key={group.label}
                  label={group.label}
                  items={group.items}
                  selectedIds={selectedIds}
                  kind="channel"
                  onToggle={toggle}
                />
              ))}
            {kind === "role" &&
              roleGroups.map((group) => (
                <GroupRow
                  key={group.label}
                  label={group.label}
                  items={group.items}
                  selectedIds={selectedIds}
                  kind="role"
                  onToggle={toggle}
                />
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GroupRow({
  label,
  items,
  selectedIds,
  kind,
  onToggle,
}: {
  label: string;
  items: (GuildChannelInfo | GuildRoleInfo)[];
  selectedIds: string[];
  kind: "channel" | "role";
  onToggle: (id: string) => void;
}) {
  return (
    <div className="mb-1">
      <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      {items.map((item) => {
        const selected = selectedIds.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onToggle(item.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
              selected
                ? "bg-indigo-500/20 text-indigo-100"
                : "text-slate-200 hover:bg-slate-800/70"
            }`}
          >
            <RenderLeading item={item} kind={kind} />
            <span className="flex-1 truncate">{item.name}</span>
            <span className="shrink-0 font-mono text-[10px] text-slate-600">
              {item.id}
            </span>
            {selected && (
              <span className="shrink-0 text-xs text-indigo-400">ok</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RenderChip({
  item,
  kind,
}: {
  item: { id: string; name: string; color?: number; type?: string };
  kind: "channel" | "role";
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2 py-0.5 text-xs text-indigo-200">
      {kind === "role" && item.color ? (
        <span
          className="inline-block h-2.5 w-2.5 rounded-full"
          style={{
            backgroundColor: `#${item.color.toString(16).padStart(6, "0")}`,
          }}
        />
      ) : null}
      <span className="truncate">{item.name}</span>
    </span>
  );
}

function RenderLeading({
  item,
  kind,
}: {
  item: { id: string; name: string; color?: number; type?: string };
  kind: "channel" | "role";
}) {
  if (kind === "role") {
    if (item.color) {
      return (
        <span
          className="inline-block h-3 w-3 shrink-0 rounded-full"
          style={{
            backgroundColor: `#${item.color.toString(16).padStart(6, "0")}`,
          }}
        />
      );
    }
    return (
      <span className="inline-block h-3 w-3 shrink-0 rounded-full bg-slate-600" />
    );
  }
  const icon = item.type ? TYPE_ICON[item.type] : "#";
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-xs font-bold text-slate-400">
      {icon}
    </span>
  );
}
