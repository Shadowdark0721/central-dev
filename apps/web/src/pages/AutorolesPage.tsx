import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  JoinRoleDTO,
  ReactionRoleEntryDTO,
  ReactionRoleMessageDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Field, Input, TextArea } from "../components/Field";
import { DiscordPicker } from "../components/DiscordPicker";
import { useGuildResources } from "../lib/useGuildResources";
import { useToast } from "../lib/toast";

export function AutorolesPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [joinRole, setJoinRole] = useState<JoinRoleDTO | null>(null);
  const [messages, setMessages] = useState<ReactionRoleMessageDTO[] | null>(null);
  const [entries, setEntries] = useState<ReactionRoleEntryDTO[] | null>(null);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    const [joinData, messagesData] = await Promise.all([
      api
        .get<JoinRoleDTO>(`/api/guilds/${guildId}/autorole`)
        .catch(() => null as JoinRoleDTO | null),
      api
        .get<ReactionRoleMessageDTO[]>(`/api/guilds/${guildId}/reaction-messages`)
        .catch(() => [] as ReactionRoleMessageDTO[]),
    ]);
    setJoinRole(joinData);
    setMessages(messagesData);
    setActiveMessageId((current) => {
      if (current) return current;
      return messagesData[0]?.id ?? null;
    });
  }, [guildId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!guildId || !activeMessageId) {
      setEntries(null);
      return;
    }
    let alive = true;
    api
      .get<ReactionRoleEntryDTO[]>(
        `/api/guilds/${guildId}/reaction-messages/${activeMessageId}/entries`,
      )
      .then((data) => {
        if (alive) setEntries(data);
      })
      .catch((err) => {
        if (!alive) return;
        toast.error("No se pudieron cargar las entradas", String(err.message ?? err));
        setEntries([]);
      });
    return () => {
      alive = false;
    };
  }, [guildId, activeMessageId, toast]);

  const saveJoin = async () => {
    if (!guildId || !joinRole) return;
    setBusy(true);
    try {
      const updated = await api.put<JoinRoleDTO>(
        `/api/guilds/${guildId}/autorole`,
        joinRole,
      );
      setJoinRole(updated);
      toast.success("Join role guardado");
    } catch (err) {
      toast.error("No se pudo guardar el join role", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const addEntry = async (emoji: string, roleId: string) => {
    if (!guildId || !activeMessageId) return;
    if (!emoji.trim() || !roleId) {
      toast.error("Falta emoji o rol", "Emoji y rol son obligatorios");
      return;
    }
    setBusy(true);
    try {
      const entry = await api.post<ReactionRoleEntryDTO>(
        `/api/guilds/${guildId}/reaction-messages/${activeMessageId}/entries`,
        { emoji, roleId },
      );
      setEntries((current) => (current ? [...current, entry] : [entry]));
      toast.success("Entrada agregada");
    } catch (err) {
      toast.error("No se pudo agregar la entrada", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const removeEntry = async (entryId: string) => {
    if (!guildId || !activeMessageId) return;
    setBusy(true);
    try {
      await api.del(
        `/api/guilds/${guildId}/reaction-messages/${activeMessageId}/entries/${entryId}`,
      );
      setEntries((current) =>
        current ? current.filter((item) => item.id !== entryId) : current,
      );
      toast.success("Entrada eliminada");
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (!joinRole || !messages) {
    return <Spinner />;
  }

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <h1 className="text-h1">Autoroles</h1>
        <p className="text-body">
          Asigna roles automaticamente cuando alguien entra al servidor
          (join role) o reacciona a un mensaje (reaction roles).
        </p>
      </header>

      <Card title="Join role" subtitle="Se aplica a cada miembro nuevo al entrar al servidor.">
        <div className="app-grid app-grid--2">
          <Field label="Rol a asignar">
            <DiscordPicker
              guildId={guildId ?? ""}
              kind="role"
              value={joinRole.roleId ?? ""}
              onChange={(value) =>
                setJoinRole({
                  ...joinRole,
                  roleId: value || null,
                  enabled: value ? true : joinRole.enabled,
                })
              }
              placeholder="Elegir rol..."
              emptyLabel="Sin rol asignado"
            />
          </Field>
          <Field label="Estado">
            <Button
              variant={joinRole.enabled ? "primary" : "ghost"}
              onClick={() =>
                setJoinRole({ ...joinRole, enabled: !joinRole.enabled })
              }
              disabled={!joinRole.roleId}
            >
              {joinRole.enabled ? "Habilitado" : "Deshabilitado"}
            </Button>
          </Field>
        </div>
        <p className="text-body" style={{ color: "var(--text-muted)", fontSize: 13 }}>
          {joinRole.roleId
            ? joinRole.enabled
              ? "Los miembros nuevos recibiran este rol al entrar."
              : "Hay un rol guardado, pero esta pausado. Activalo para aplicarlo."
            : "Elige un rol y guarda para activar el join role."}
        </p>
        <div className="app-row" style={{ justifyContent: "flex-end" }}>
          <Button variant="primary" onClick={saveJoin} loading={busy}>
            Guardar join role
          </Button>
        </div>
      </Card>

      <Card
        title="Reaction roles"
        subtitle="Crea un embed en un canal con emojis. Cada reaccion asigna el rol configurado."
      >
        {messages.length === 0 ? (
          <EmptyState
            title="Aun no hay mensajes de reaction roles"
            description="Pedi a un admin que cree un mensaje desde Discord. Aqui aparecera automaticamente."
          />
        ) : (
          <div className="app-stack">
            <Field label="Mensaje activo">
              <div className="discord-picker">
                <ActiveMessageSelect
                  value={activeMessageId}
                  onChange={setActiveMessageId}
                  messages={messages}
                />
              </div>
            </Field>

            <NewEntryForm
              onAdd={(emoji, roleId) => void addEntry(emoji, roleId)}
              guildId={guildId ?? ""}
              disabled={busy || !activeMessageId}
            />

            {entries === null ? (
              <Spinner />
            ) : entries.length === 0 ? (
              <EmptyState
                title="Sin entradas todavia"
                description="Anade emoji y rol para empezar."
              />
            ) : (
              <div className="app-stack">
                {entries.map((entry) => (
                  <Card key={entry.id} tight glass={false}>
                    <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                      <div className="app-row" style={{ flex: 1, minWidth: 0, gap: 12 }}>
                        <span className="text-h2" style={{ fontFamily: "var(--font-mono)" }}>
                          {entry.emoji}
                        </span>
                        <RoleLabel guildId={guildId ?? ""} roleId={entry.roleId} />
                      </div>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void removeEntry(entry.id)}
                        disabled={busy}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

function RoleLabel({ guildId, roleId }: { guildId: string; roleId: string }) {
  const { resources } = useGuildResources(guildId);
  const role = resources?.roles.find((item) => item.id === roleId);
  const color = role?.color
    ? `#${role.color.toString(16).padStart(6, "0")}`
    : "rgba(255, 255, 255, 0.18)";
  return (
    <div className="discord-user" style={{ gap: 8 }}>
      <span
        className="discord-picker__leading-dot"
        style={{ background: color }}
      />
      <div className="discord-user__meta">
        <span className="discord-user__name">{role?.name ?? "Rol guardado"}</span>
        <span className="discord-user__id text-mono">{roleId}</span>
      </div>
    </div>
  );
}

function NewEntryForm({
  onAdd,
  guildId,
  disabled,
}: {
  onAdd: (emoji: string, roleId: string) => void;
  guildId: string;
  disabled: boolean;
}) {
  const [emoji, setEmoji] = useState("");
  const [roleId, setRoleId] = useState("");

  return (
    <Card tight glass={false}>
      <div className="app-grid app-grid--2">
        <Field label="Emoji">
          <Input
            value={emoji}
            onChange={(event) => setEmoji(event.target.value)}
            placeholder=":smile: o emoji unicode"
          />
        </Field>
        <Field label="Rol">
          <DiscordPicker
            guildId={guildId}
            kind="role"
            value={roleId}
            onChange={(value) => setRoleId(value)}
            placeholder="Elegir rol..."
          />
        </Field>
      </div>
      <div className="app-row" style={{ justifyContent: "flex-end" }}>
        <Button
          variant="primary"
          onClick={() => {
            onAdd(emoji.trim(), roleId);
            setEmoji("");
            setRoleId("");
          }}
          disabled={disabled}
        >
          Agregar entrada
        </Button>
      </div>
    </Card>
  );
}

function ActiveMessageSelect({
  value,
  onChange,
  messages,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  messages: ReactionRoleMessageDTO[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [maxHeight, setMaxHeight] = useState(220);

  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      setMaxHeight(Math.max(120, Math.min(220, spaceBelow)));
    };
    measure();
    const onDoc = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("scroll", measure, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);

  const current = messages.find((m) => m.id === value);

  return (
    <div ref={ref} className={`discord-picker ${open ? "discord-picker--open" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`discord-picker__trigger ${open ? "discord-picker__trigger--open" : ""}`}
      >
        <span className="discord-picker__leading-icon discord-picker__leading-icon--lg">#</span>
        <span className="discord-picker__label-wrap">
          <span className="discord-picker__label">
            {current?.embedTitle ?? "Sin titulo"}
          </span>
          <span className="discord-picker__subtitle">Mensaje de reaccion</span>
        </span>
        <span className="discord-picker__badge discord-picker__badge--forum">Msg</span>
        <span className="discord-picker__chevron" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="discord-picker__panel">
          <div className="discord-picker__list" style={{ maxHeight }}>
            <div className="discord-picker__group">
              <p className="discord-picker__group-label">[ Mensajes ]</p>
              {messages.map((message) => (
                <button
                  key={message.id}
                  type="button"
                  onClick={() => {
                    onChange(message.id);
                    setOpen(false);
                  }}
                  className={`discord-picker__option ${message.id === value ? "discord-picker__option--selected" : ""}`}
                >
                  <span className="discord-picker__leading-icon discord-picker__leading-icon--lg">#</span>
                  <span className="discord-picker__option-body">
                    <span className="discord-picker__option-name">
                      {message.embedTitle ?? "Sin titulo"}
                    </span>
                    <span className="discord-picker__option-meta">Mensaje de reaccion</span>
                  </span>
                  <span className="discord-picker__badge discord-picker__badge--forum">Msg</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
