import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  emptyLabel?: string;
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

let pickerSeq = 0;
function nextPickerId(): string {
  pickerSeq += 1;
  return `lg-dp-${pickerSeq}`;
}

export function DiscordPicker(props: DiscordPickerProps) {
  const { guildId, kind, placeholder, channelTypes, emptyLabel } = props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState<DropdownPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const idRef = useRef<string | null>(null);
  if (idRef.current === null) idRef.current = nextPickerId();
  const pickerId = idRef.current;
  const { resources, error } = useGuildResources(guildId);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 4;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
    const available = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(220, available));
    const width = Math.min(
      Math.max(rect.width, 220),
      Math.min(320, window.innerWidth - 16),
    );
    let left = rect.left;
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - width - 8);
    }
    if (left < 8) left = 8;
    const top = openUp
      ? Math.max(8, rect.top - gap - maxHeight - 44)
      : rect.bottom + gap;
    setPos({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      const root = rootRef.current;
      const target = event.target as Node;
      if (root && !root.contains(target)) {
        const dropdown = document.getElementById(`${pickerId}-dropdown`);
        if (dropdown && dropdown.contains(target)) return;
        setOpen(false);
      }
    };
    const onScroll = () => {
      if (open) measure();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, measure]);

  useEffect(() => {
    if (open) measure();
  }, [open, measure, resources]);

  const openDropdown = () => {
    measure();
    setOpen((value) => !value);
    setQuery("");
  };

  const allPool = useMemo<Pickable[]>(() => {
    if (!resources) return [];
    if (kind === "role") return resources.roles;
    return resources.channels;
  }, [resources, kind]);

  const pool = useMemo<Pickable[]>(() => {
    if (!resources) return [];
    if (kind === "role") {
      return (allPool as GuildRoleInfo[]).filter(
        (role) => !role.name.includes("@everyone"),
      );
    }
    return (allPool as GuildChannelInfo[]).filter((channel) =>
      channelTypes ? channelTypes.includes(channel.type) : true,
    );
  }, [allPool, kind, channelTypes]);

  const byId = useMemo(() => {
    const map = new Map<string, Pickable>();
    for (const item of allPool) map.set(item.id, item);
    return map;
  }, [allPool]);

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
    return (pool as GuildChannelInfo[]).filter((item) =>
      item.name.toLowerCase().includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const filteredRoles = useMemo(() => {
    if (kind !== "role") return [] as GuildRoleInfo[];
    if (!queryLower) return pool as GuildRoleInfo[];
    return (pool as GuildRoleInfo[]).filter((item) =>
      item.name.toLowerCase().includes(queryLower),
    );
  }, [kind, pool, queryLower]);

  const channelGroups = useMemo(() => {
    if (kind !== "channel") return [] as { label: string; items: DisplayItem[] }[];
    const categories = new Map<string, GuildChannelInfo[]>();
    const uncategorized: GuildChannelInfo[] = [];
    const categoryItems: GuildChannelInfo[] = [];
    for (const item of filteredChannels) {
      if (item.type === "category") {
        categoryItems.push(item);
        continue;
      }
      const parent = item.parentId ? byId.get(item.parentId) : undefined;
      if (item.parentId && parent) {
        if (!categories.has(parent.name)) categories.set(parent.name, []);
        categories.get(parent.name)!.push(item);
      } else {
        uncategorized.push(item);
      }
    }
    const groups: { label: string; items: DisplayItem[] }[] = [];
    if (
      categoryItems.length > 0 &&
      filteredChannels.every((item) => item.type === "category")
    ) {
      groups.push({ label: "Categorias", items: categoryItems });
    }
    for (const [label, items] of categories) {
      groups.push({ label: label || "General", items });
    }
    if (uncategorized.length > 0) {
      groups.push({ label: "Sin categoria", items: uncategorized });
    }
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
    } else {
      props.onChange(id);
      setOpen(false);
    }
  };

  const showDropdown = open && pos;
  const singleSelected = !props.multiple ? selectedItems[0] : undefined;
  const singleRaw = !props.multiple && Boolean(props.value);
  const selectedUnknown = singleRaw && !singleSelected;
  const displayTrigger =
    emptyLabel ??
    placeholder ??
    (kind === "channel" ? "Seleccionar canal" : "Seleccionar rol");

  const clearSingle = () => {
    if (props.multiple) return;
    props.onChange("");
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} className="discord-picker">
      <div className="discord-picker__trigger-wrap">
        <button
          ref={triggerRef}
          type="button"
          onClick={openDropdown}
          className={`discord-picker__trigger ${open ? "discord-picker__trigger--open" : ""}`}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          {singleSelected ? (
            <>
              <Leading item={singleSelected} kind={kind} />
              <span className="discord-picker__trigger-name">
                {singleSelected.name}
              </span>
              <span className="discord-picker__trigger-type">
                {kind === "channel"
                  ? TYPE_LABEL[(singleSelected as GuildChannelInfo).type] ??
                    (singleSelected as GuildChannelInfo).type
                  : (singleSelected as GuildRoleInfo).managed
                    ? "Bot"
                    : "Rol"}
              </span>
            </>
          ) : selectedUnknown ? (
            <>
              <span className="discord-picker__leading-icon">#</span>
              <span className="discord-picker__trigger-name text-mono">
                {props.value}
              </span>
              <span className="discord-picker__trigger-type">ID</span>
            </>
          ) : (
            <>
              <span className="discord-picker__trigger-placeholder">
                {displayTrigger}
              </span>
              <span className="discord-picker__caret" aria-hidden>
                v
              </span>
            </>
          )}
          {(singleSelected || selectedUnknown) && (
            <span className="discord-picker__caret" aria-hidden>
              v
            </span>
          )}
        </button>
        {singleRaw && (
          <button
            type="button"
            onClick={clearSingle}
            className="discord-picker__trigger-clear"
            aria-label="Quitar seleccion"
          >
            x
          </button>
        )}
      </div>

      {props.multiple && (
        <div className="discord-picker__chips">
          {selectedItems.length === 0 && !hasUnknown && (
            <span className="discord-picker__hint">
              {displayTrigger}
            </span>
          )}
          {selectedItems.map((item) => (
            <Chip
              key={item.id}
              item={item}
              kind={kind}
              onRemove={() => toggle(item.id)}
            />
          ))}
          {hasUnknown &&
            selectedIds
              .filter((id) => !byId.has(id))
              .map((id) => (
                <span key={id} className="chip">
                  <span className="text-mono">{id}</span>
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    aria-label="Quitar"
                    className="discord-picker__chip-x"
                  >
                    x
                  </button>
                </span>
              ))}
        </div>
      )}

      {showDropdown &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          id={`${pickerId}-dropdown`}
          className="discord-picker__dropdown liquid-glass liquid-glass--before"
          style={{
            top: pos.top,
            left: pos.left,
            width: pos.width,
            maxHeight: pos.maxHeight + 44,
          }}
          role="listbox"
        >
          <div className="discord-picker__search">
            <span aria-hidden>#</span>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                kind === "channel" ? "Buscar canal..." : "Buscar rol..."
              }
              className="discord-picker__search-input"
            />
          </div>
          <div
            className="discord-picker__scroll"
            style={{ maxHeight: pos.maxHeight }}
          >
            {error && !resources && (
              <p className="discord-picker__empty discord-picker__empty--warn">
                {error}. Verifica que el bot este online.
              </p>
            )}
            {!resources && !error && (
              <p className="discord-picker__empty">Cargando...</p>
            )}
            {resources &&
              (kind === "channel" ? filteredChannels : filteredRoles).length === 0 && (
                <p className="discord-picker__empty">Sin resultados</p>
              )}
            {kind === "channel" &&
              channelGroups.map((group) => (
                <GroupRow
                  key={group.label}
                  label={group.label.toUpperCase()}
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
                  label={group.label.toUpperCase()}
                  items={group.items}
                  selectedIds={selectedIds}
                  kind="role"
                  onToggle={toggle}
                />
              ))}
            {props.multiple ? (
              query.trim() && (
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
              )
            ) : (
              query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    props.onChange(query.trim());
                    setOpen(false);
                    setQuery("");
                  }}
                  className="discord-picker__manual"
                >
                  Usar "{query.trim()}" como ID manual
                </button>
              )
            )}
          </div>
        </div>,
        document.body,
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
            role="option"
            aria-selected={selected}
          >
            <Leading item={item} kind={kind} />
            <span className="discord-picker__option-name">{item.name}</span>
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
          className="discord-picker__chip-dot"
          style={{ background: colorHex(item.color) }}
        />
      ) : null}
      <span className="discord-picker__chip-name">{item.name}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Quitar"
        className="discord-picker__chip-x"
      >
        x
      </button>
    </span>
  );
}

function Leading({ item, kind }: { item: DisplayItem; kind: "channel" | "role" }) {
  if (kind === "role") {
    return (
      <span
        className="discord-picker__leading-dot"
        style={{
          background: item.color ? colorHex(item.color) : "rgba(255, 255, 255, 0.18)",
        }}
      />
    );
  }
  const icon = item.type ? TYPE_ICON[item.type] : "#";
  return (
    <span className="discord-picker__leading-icon">
      {icon}
    </span>
  );
}
