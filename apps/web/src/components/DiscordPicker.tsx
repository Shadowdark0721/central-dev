import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

type Pickable = GuildChannelInfo | GuildRoleInfo;

interface DisplayItem {
  id: string;
  name: string;
  color?: number;
  type?: string;
  managed?: boolean;
}

interface DropdownPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function DiscordPicker(props: DiscordPickerProps) {
  const { guildId, kind, placeholder, channelTypes } = props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState<DropdownPos | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { resources, error } = useGuildResources(guildId);

  const measure = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const maxHeight = Math.max(120, spaceBelow);
    setPos({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
  }, []);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onScroll = () => {
      if (open) measure();
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, measure]);

  useEffect(() => {
    if (open) measure();
  }, [open, measure, resources]);

  const openDropdown = () => {
    measure();
    setOpen(true);
  };

  const pool = useMemo<Pickable[]>(() => {
    if (!resources) return [];
    if (kind === "role") {
      return resources.roles.filter((role) => !role.name.includes("@everyone"));
    }
    return resources.channels.filter((channel) =>
      channelTypes ? channelTypes.includes(channel.type) : true,
    );
  }, [resources, kind, channelTypes]);

  const byId = useMemo(() => {
    const map = new Map<string, Pickable>();
    for (const item of pool) map.set(item.id, item);
    return map;
  }, [pool]);

  const selectedIds = useMemo(
    () => (props.multiple ? props.value : props.value ? [props.value] : []),
    [props.multiple, props.value],
  );

  const selectedItems = selectedIds
    .map((id) => byId.get(id))
    .filter((item): item is Pickable => Boolean(item));

  const hasUnknown = selectedIds.some((id) => !byId.has(id));

  const queryLower = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!queryLower) return pool;
    return pool.filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.id.includes(queryLower),
    );
  }, [pool, queryLower]);

  const filteredChannels = useMemo(() => {
    if (kind !== "channel") return [];
    if (!queryLower) return pool as GuildChannelInfo[];
    return (pool as GuildChannelInfo[]).filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.id.includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const filteredRoles = useMemo(() => {
    if (kind !== "role") return [];
    if (!queryLower) return pool as GuildRoleInfo[];
    return (pool as GuildRoleInfo[]).filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.id.includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const channelGroups = useMemo(() => {
    if (kind !== "channel") return [];
    const categories = new Map<string, GuildChannelInfo[]>();
    const uncategorized: GuildChannelInfo[] = [];
    for (const item of filteredChannels) {
      if (item.type === "category") continue;
      const parent = item.parentId ? byId.get(item.parentId) : undefined;
      const label = parent?.name ?? "";
      if (item.parentId && parent) {
        if (!categories.has(label)) categories.set(label, []);
        categories.get(label)!.push(item);
      } else {
        uncategorized.push(item);
      }
    }
    const groups: { label: string; items: DisplayItem[] }[] = [];
    for (const [label, items] of categories) {
      groups.push({ label: label || "General", items });
    }
    groups.push({ label: "Sin categoria", items: uncategorized });
    return groups.filter((group) => group.items.length > 0);
  }, [kind, filteredChannels, byId]);

  const roleGroups = useMemo(() => {
    if (kind !== "role") return [];
    const managed: GuildRoleInfo[] = [];
    const regular: GuildRoleInfo[] = [];
    for (const item of filteredRoles) {
      if (item.managed) managed.push(item);
      else regular.push(item);
    }
    return [
      { label: "Roles", items: regular as DisplayItem[] },
      { label: "Bot / integraciones", items: managed as DisplayItem[] },
    ].filter((group) => group.items.length > 0);
  }, [kind, filteredRoles]);

  const toggle = (id: string) => {
    if (props.multiple) {
      const next = props.value.includes(id)
        ? props.value.filter((value) => value !== id)
        : [...props.value, id];
      props.onChange(next);
      setQuery("");
    } else {
      props.onChange(id);
      setOpen(false);
      setQuery("");
    }
  };

  const showDropdown = open && pos;

  return (
    <div ref={rootRef} className="relative mt-1.5">
      <input
        ref={inputRef}
        value={props.multiple ? "" : props.value}
        onChange={(event) => {
          if (!props.multiple) props.onChange(event.target.value);
        }}
        onFocus={openDropdown}
        onClick={openDropdown}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            const target =
              kind === "channel" ? filteredChannels[0] : filteredRoles[0];
            if (target) toggle(target.id);
            else if (props.multiple) {
              const manual = query.trim();
              if (manual) {
                props.onChange([...props.value, manual]);
                setQuery("");
              }
            }
          }
          if (event.key === "Escape") setOpen(false);
        }}
        placeholder={placeholder ?? (kind === "channel" ? "Elegir canal..." : "Elegir rol...")}
        className="w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
      />

      {selectedItems.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {selectedItems.map((item) => (
            <Chip
              key={item.id}
              item={item}
              kind={kind}
              onRemove={() => toggle(item.id)}
            />
          ))}
        </div>
      )}
      {hasUnknown && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {selectedIds
            .filter((id) => !byId.has(id))
            .map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-700/60 px-2 py-0.5 font-mono text-[10px] text-slate-300"
              >
                {id}
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  className="text-slate-400 hover:text-red-300"
                >
                  x
                </button>
              </span>
            ))}
        </div>
      )}

      {showDropdown && (
        <div
          className="fixed z-50 overflow-hidden rounded-xl border border-slate-700 bg-slate-950/95 shadow-2xl"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
        >
          <div
            className="overflow-y-auto p-1"
            style={{ maxHeight: pos.maxHeight }}
          >
            {error && !resources && (
              <p className="px-3 py-3 text-center text-xs text-amber-300">
                {error}. Escribi el ID manualmente o fija que el bot este online.
              </p>
            )}
            {!resources && !error && (
              <p className="px-3 py-3 text-center text-xs text-slate-500">
                Cargando canales y roles...
              </p>
            )}
            {resources &&
              (kind === "channel" ? filteredChannels : filteredRoles).length ===
                0 && (
                <p className="px-3 py-3 text-center text-xs text-slate-500">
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
            {props.multiple && query.trim() && (
              <button
                type="button"
                onClick={() => {
                  const manual = query.trim();
                  if (manual && !props.value.includes(manual)) {
                    props.onChange([...props.value, manual]);
                  }
                  setQuery("");
                }}
                className="mt-1 w-full rounded-lg border border-dashed border-slate-700 px-2 py-1.5 text-left font-mono text-xs text-indigo-300 transition hover:border-indigo-500/60"
              >
                Usar "{query.trim()}" como ID manual
              </button>
            )}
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
  items: DisplayItem[];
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
            <Leading item={item} kind={kind} />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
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

function Chip({
  item,
  kind,
  onRemove,
}: {
  item: DisplayItem;
  kind: "channel" | "role";
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2 py-0.5 text-xs text-indigo-200">
      {kind === "role" && item.color ? (
        <span
          className="inline-block h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: colorHex(item.color) }}
        />
      ) : null}
      <span className="max-w-48 truncate">{item.name}</span>
      <button
        type="button"
        onClick={onRemove}
        className="text-indigo-300/70 transition hover:text-red-300"
      >
        x
      </button>
    </span>
  );
}

function Leading({
  item,
  kind,
}: {
  item: DisplayItem;
  kind: "channel" | "role";
}) {
  if (kind === "role") {
    if (item.color) {
      return (
        <span
          className="inline-block h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: colorHex(item.color) }}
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

function colorHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}
