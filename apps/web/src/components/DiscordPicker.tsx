import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useGuildResources,
  type GuildChannelInfo,
  type GuildMemberInfo,
  type GuildRoleInfo,
} from "../lib/useGuildResources";
import { discordAvatarUrl } from "../lib/discord";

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

const TYPE_BADGE: Record<string, string> = {
  text: "text",
  voice: "voice",
  category: "category",
  news: "news",
  forum: "forum",
  stage: "voice",
  directory: "forum",
};

interface DiscordPickerBaseProps {
  guildId: string;
  kind: "channel" | "role" | "member";
  placeholder?: string;
  channelTypes?: string[];
  emptyLabel?: string;
  excludeBots?: boolean;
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

type Pickable = GuildChannelInfo | GuildRoleInfo | GuildMemberInfo;

interface DisplayItem {
  id: string;
  name: string;
  color?: number;
  type?: string;
  managed?: boolean;
  username?: string;
  avatar?: string | null;
  bot?: boolean;
}

function colorHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function typeMeta(kind: "channel" | "role" | "member", item: DisplayItem): string {
  if (kind === "member") {
    const handle = item.username ? `@${item.username}` : item.id;
    return item.bot ? `Bot · ${handle}` : handle;
  }
  if (kind === "role") {
    return item.managed ? "Bot / integracion" : "Rol del servidor";
  }
  const label = TYPE_LABEL[item.type ?? ""] ?? item.type ?? "Canal";
  if (item.type === "category") return "Categoria del servidor";
  return `Canal de ${label.toLowerCase()}`;
}

function typeBadgeClass(
  kind: "channel" | "role" | "member",
  item: DisplayItem,
): string {
  if (kind === "member") return item.bot ? "bot" : "role";
  if (kind === "role") return item.managed ? "bot" : "role";
  return TYPE_BADGE[item.type ?? ""] ?? "text";
}

function typeBadgeText(
  kind: "channel" | "role" | "member",
  item: DisplayItem,
): string {
  if (kind === "member") return item.bot ? "Bot" : "Miembro";
  if (kind === "role") return item.managed ? "Bot" : "Rol";
  const label = TYPE_LABEL[item.type ?? ""] ?? item.type ?? "Canal";
  return label.slice(0, 8);
}

export function DiscordPicker(props: DiscordPickerProps) {
  const { guildId, kind, placeholder, channelTypes, emptyLabel, excludeBots } =
    props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [maxHeight, setMaxHeight] = useState(280);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { resources, error } = useGuildResources(guildId);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    setMaxHeight(Math.max(160, Math.min(280, spaceBelow)));
  }, []);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      const root = rootRef.current;
      const target = event.target as Node;
      if (root && !root.contains(target)) setOpen(false);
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
    if (kind === "member") return resources.members;
    return resources.channels;
  }, [resources, kind]);

  const pool = useMemo<Pickable[]>(() => {
    if (!resources) return [];
    if (kind === "role") {
      return (allPool as GuildRoleInfo[]).filter(
        (role) => !role.name.includes("@everyone"),
      );
    }
    if (kind === "member") {
      return (allPool as GuildMemberInfo[]).filter((member) =>
        excludeBots ? !member.bot : true,
      );
    }
    return (allPool as GuildChannelInfo[]).filter((channel) =>
      channelTypes ? channelTypes.includes(channel.type) : true,
    );
  }, [allPool, kind, channelTypes, resources, excludeBots]);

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

  const filteredMembers = useMemo(() => {
    if (kind !== "member") return [] as GuildMemberInfo[];
    if (!queryLower) return pool as GuildMemberInfo[];
    return (pool as GuildMemberInfo[]).filter(
      (item) =>
        item.name.toLowerCase().includes(queryLower) ||
        item.username.toLowerCase().includes(queryLower),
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

  const memberGroups = useMemo(() => {
    if (kind !== "member") return [] as { label: string; items: DisplayItem[] }[];
    const humans: GuildMemberInfo[] = [];
    const bots: GuildMemberInfo[] = [];
    for (const item of filteredMembers) {
      if (item.bot) bots.push(item);
      else humans.push(item);
    }
    return [
      { label: "Miembros", items: humans as DisplayItem[] },
      { label: "Bots", items: bots as DisplayItem[] },
    ].filter((group) => group.items.length > 0);
  }, [kind, filteredMembers]);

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

  const singleSelected = !props.multiple ? selectedItems[0] : undefined;
  const singleRaw = !props.multiple && Boolean(props.value);
  const selectedUnknown = singleRaw && !singleSelected;
  const displayTrigger =
    emptyLabel ??
    placeholder ??
    (kind === "channel"
      ? "Elegir canal"
      : kind === "member"
        ? "Elegir miembro"
        : "Elegir rol");
  const displaySubtitle =
    kind === "channel"
      ? "Busca por nombre o categoria"
      : kind === "member"
        ? "Busca por nombre o usuario"
        : "Busca por nombre de rol";

  const clearSingle = () => {
    if (props.multiple) return;
    props.onChange("");
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      ref={rootRef}
      className={`discord-picker ${open ? "discord-picker--open" : ""}`}
    >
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
              <Leading item={singleSelected} kind={kind} size="lg" />
              <span className="discord-picker__label-wrap">
                <span className="discord-picker__label">{singleSelected.name}</span>
                <span className="discord-picker__subtitle">
                  {typeMeta(kind, singleSelected)}
                </span>
              </span>
              <span
                className={`discord-picker__badge discord-picker__badge--${typeBadgeClass(kind, singleSelected)}`}
              >
                {typeBadgeText(kind, singleSelected)}
              </span>
            </>
          ) : selectedUnknown ? (
            <>
              <span className="discord-picker__leading-icon">#</span>
              <span className="discord-picker__label-wrap">
                <span className="discord-picker__label text-mono">{props.value}</span>
                <span className="discord-picker__subtitle">ID manual</span>
              </span>
              <span className="discord-picker__badge">ID</span>
            </>
          ) : (
            <>
              <span className="discord-picker__leading-icon discord-picker__leading-icon--muted">
                {kind === "channel" ? "#" : "@"}
              </span>
              <span className="discord-picker__label-wrap">
                <span className="discord-picker__label discord-picker__label--muted">
                  {displayTrigger}
                </span>
                <span className="discord-picker__subtitle">{displaySubtitle}</span>
              </span>
            </>
          )}
          <span className="discord-picker__chevron" aria-hidden>
            ▾
          </span>
        </button>
        {singleRaw && (
          <button
            type="button"
            onClick={clearSingle}
            className="discord-picker__trigger-clear"
            aria-label="Quitar seleccion"
          >
            ×
          </button>
        )}
      </div>

      {props.multiple && (
        <div className="discord-picker__chips">
          {selectedItems.length === 0 && !hasUnknown && (
            <span className="discord-picker__hint">{displayTrigger}</span>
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
                    ×
                  </button>
                </span>
              ))}
        </div>
      )}

      {open && (
        <div className="discord-picker__panel" role="listbox">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              kind === "channel"
                ? "Buscar canal, categoria..."
                : kind === "member"
                  ? "Buscar miembro..."
                  : "Buscar rol..."
            }
            className="discord-picker__search"
            autoComplete="off"
          />
          <div className="discord-picker__list" style={{ maxHeight }}>
            {error && !resources && (
              <p className="discord-picker__empty discord-picker__empty--warn">
                {error}. Verifica que el bot este online.
              </p>
            )}
            {!resources && !error && (
              <p className="discord-picker__empty">Cargando...</p>
            )}
            {resources &&
              (kind === "channel"
                ? filteredChannels
                : kind === "member"
                  ? filteredMembers
                  : filteredRoles
              ).length === 0 && (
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
            {kind === "member" &&
              memberGroups.map((group) => (
                <GroupRow
                  key={group.label}
                  label={group.label}
                  items={group.items}
                  selectedIds={selectedIds}
                  kind="member"
                  onToggle={toggle}
                />
              ))}
            {kind !== "member" && query.trim() && (
              <button
                type="button"
                onClick={() => {
                  const manual = query.trim();
                  if (!manual) return;
                  if (props.multiple) {
                    if (!props.value.includes(manual)) {
                      props.onChange([...props.value, manual]);
                    }
                  } else {
                    props.onChange(manual);
                    setOpen(false);
                  }
                  setQuery("");
                }}
                className="discord-picker__manual"
              >
                Usar &quot;{query.trim()}&quot; como ID manual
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
  kind: "channel" | "role" | "member";
  onToggle: (id: string) => void;
}) {
  return (
    <div className="discord-picker__group">
      <p className="discord-picker__group-label">[ {label} ]</p>
      {items.map((item) => {
        const selected = selectedIds.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onToggle(item.id)}
            className={`discord-picker__option ${selected ? "discord-picker__option--selected" : ""}`}
            role="option"
            aria-selected={selected}
          >
            <Leading item={item} kind={kind} size="lg" />
            <span className="discord-picker__option-body">
              <span className="discord-picker__option-name">{item.name}</span>
              <span className="discord-picker__option-meta">
                {typeMeta(kind, item)}
              </span>
            </span>
            <span
              className={`discord-picker__badge discord-picker__badge--${typeBadgeClass(kind, item)}`}
            >
              {typeBadgeText(kind, item)}
            </span>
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
  kind: "channel" | "role" | "member";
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
        ×
      </button>
    </span>
  );
}

function Leading({
  item,
  kind,
  size = "md",
}: {
  item: DisplayItem;
  kind: "channel" | "role" | "member";
  size?: "md" | "lg";
}) {
  if (kind === "member") {
    return (
      <img
        src={discordAvatarUrl(item.id, item.avatar, size === "lg" ? 64 : 48)}
        alt=""
        className={`discord-picker__leading-avatar ${size === "lg" ? "discord-picker__leading-avatar--lg" : ""}`}
      />
    );
  }
  if (kind === "role") {
    return (
      <span
        className={`discord-picker__leading-dot ${size === "lg" ? "discord-picker__leading-dot--lg" : ""}`}
        style={{
          background: item.color
            ? colorHex(item.color)
            : "rgba(255, 255, 255, 0.18)",
        }}
      />
    );
  }
  const icon = item.type ? TYPE_ICON[item.type] : "#";
  return (
    <span
      className={`discord-picker__leading-icon ${size === "lg" ? "discord-picker__leading-icon--lg" : ""}`}
    >
      {icon}
    </span>
  );
}
