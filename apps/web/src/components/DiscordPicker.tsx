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

function colorHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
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
      const root = rootRef.current;
      const target = event.target as Node;
      if (root && !root.contains(target)) {
        const dropdown = document.getElementById("lg-discord-picker-dropdown");
        if (dropdown && dropdown.contains(target)) return;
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
  const filteredChannels = useMemo(() => {
    if (kind !== "channel") return [] as GuildChannelInfo[];
    if (!queryLower) return pool as GuildChannelInfo[];
    return (pool as GuildChannelInfo[]).filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.id.includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const filteredRoles = useMemo(() => {
    if (kind !== "role") return [] as GuildRoleInfo[];
    if (!queryLower) return pool as GuildRoleInfo[];
    return (pool as GuildRoleInfo[]).filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.id.includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const channelGroups = useMemo(() => {
    if (kind !== "channel") return [] as { label: string; items: DisplayItem[] }[];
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
    if (kind !== "role") return [] as { label: string; items: DisplayItem[] }[];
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
    <div ref={rootRef} className="discord-picker">
      <div className="discord-picker__field">
        <span className="discord-picker__icon" aria-hidden>
          {kind === "role" ? "r" : "#"}
        </span>
        <input
          ref={inputRef}
          value={props.multiple ? query : props.value}
          onChange={(event) => {
            if (props.multiple) {
              setQuery(event.target.value);
            } else {
              props.onChange(event.target.value);
            }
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
          placeholder={
            placeholder ?? (kind === "channel" ? "Elegir canal..." : "Elegir rol...")
          }
          className="discord-picker__input"
        />
        {props.multiple && (
          <span className="discord-picker__hint">Enter para agregar</span>
        )}
      </div>

      {selectedItems.length > 0 && (
        <div className="discord-picker__chips">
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
        <div className="discord-picker__chips">
          {selectedIds
            .filter((id) => !byId.has(id))
            .map((id) => (
              <span key={id} className="chip">
                <span className="text-mono">{id}</span>
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  aria-label="Quitar"
                  style={{
                    background: "transparent",
                    border: 0,
                    color: "var(--text-muted)",
                    cursor: "pointer",
                  }}
                >
                  x
                </button>
              </span>
            ))}
        </div>
      )}

      {showDropdown && (
        <div
          id="lg-discord-picker-dropdown"
          className="discord-picker__dropdown liquid-glass liquid-glass--before"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
        >
          <div
            className="discord-picker__scroll"
            style={{ maxHeight: pos.maxHeight }}
          >
            {error && !resources && (
              <p className="discord-picker__empty discord-picker__empty--warn">
                {error}. Escribi el ID manualmente o fija que el bot este online.
              </p>
            )}
            {!resources && !error && (
              <p className="discord-picker__empty">Cargando canales y roles...</p>
            )}
            {resources &&
              (kind === "channel" ? filteredChannels : filteredRoles).length === 0 && (
                <p className="discord-picker__empty">Sin resultados</p>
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
                className="discord-picker__manual"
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
    <div className="discord-picker__group">
      <p className="discord-picker__group-label">{label}</p>
      {items.map((item) => {
        const selected = selectedIds.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onToggle(item.id)}
            className={`discord-picker__option ${selected ? "discord-picker__option--active" : ""}`}
          >
            <Leading item={item} kind={kind} />
            <span className="discord-picker__option-name">{item.name}</span>
            <span className="discord-picker__option-id text-mono">{item.id}</span>
            {selected && <span className="discord-picker__option-check">ok</span>}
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
    <span className="chip chip--accent">
      {kind === "role" && item.color ? (
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: colorHex(item.color),
            display: "inline-block",
          }}
        />
      ) : null}
      <span style={{ maxWidth: 192, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {item.name}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Quitar"
        style={{
          background: "transparent",
          border: 0,
          color: "var(--text-muted)",
          cursor: "pointer",
        }}
      >
        x
      </button>
    </span>
  );
}

function Leading({ item, kind }: { item: DisplayItem; kind: "channel" | "role" }) {
  if (kind === "role") {
    if (item.color) {
      return (
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: "50%",
            flex: "none",
            background: colorHex(item.color),
          }}
        />
      );
    }
    return (
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: "50%",
          flex: "none",
          background: "rgba(255, 255, 255, 0.15)",
        }}
      />
    );
  }
  const icon = item.type ? TYPE_ICON[item.type] : "#";
  return (
    <span
      style={{
        width: 24,
        height: 24,
        flex: "none",
        borderRadius: 8,
        background: "var(--bg-elev-1)",
        border: "1px solid var(--border-soft)",
        display: "grid",
        placeItems: "center",
        fontSize: 12,
        fontWeight: 700,
        color: "var(--text-secondary)",
      }}
    >
      {icon}
    </span>
  );
}
