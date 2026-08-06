import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  JoinRoleDTO,
  ReactionRoleMessageDTO,
  ReasonDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { DiscordPicker } from "../components/DiscordPicker";

type Tab = "general" | "reasons" | "autoroles";

const TABS: { id: Tab; label: string }[] = [
  { id: "general", label: "General" },
  { id: "reasons", label: "Razones" },
  { id: "autoroles", label: "Autoroles" },
];

export function ConfigPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<Tab>("general");
  const [loaded, setLoaded] = useState(false);

  if (!loaded) {
    return (
      <LoadedGate
        guildId={guildId ?? ""}
        onReady={() => setLoaded(true)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-xl font-bold text-white">Configuracion</h1>
      <div className="mt-4 flex gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === item.id
                ? "bg-indigo-500 text-white"
                : "bg-slate-800/60 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "general" && <GeneralTab guildId={guildId ?? ""} />}
        {tab === "reasons" && <ReasonsTab guildId={guildId ?? ""} />}
        {tab === "autoroles" && <AutorolesTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function LoadedGate({
  guildId,
  onReady,
}: {
  guildId: string;
  onReady: () => void;
}) {
  useEffect(() => {
    if (!guildId) return;
    void api
      .get<GuildConfigDTO>(`/api/guilds/${guildId}/config`)
      .catch(() => undefined)
      .finally(onReady);
  }, [guildId, onReady]);
  return <Spinner />;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
      />
    </label>
  );
}

function GeneralTab({ guildId }: { guildId: string }) {
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    void api
      .get<GuildConfigDTO>(`/api/guilds/${guildId}/config`)
      .then(setConfig);
  }, [guildId]);

  if (!config) {
    return <Spinner />;
  }

  const save = async () => {
    setStatus("");
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      setConfig(updated);
      setStatus("Guardado");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const syncPanel = async () => {
    setStatus("");
    try {
      const result = await api.post<{ ok: boolean; reason?: string }>(
        `/api/guilds/${guildId}/panel/sync`,
      );
      setStatus(
        result.ok
          ? "Panel sincronizado en Discord"
          : `No se pudo sincronizar: ${result.reason ?? "desconocido"}`,
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="liquid-glass space-y-4 rounded-xl border border-slate-800 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Canal del panel
          </span>
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.panelChannelId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, panelChannelId: value || null })
            }
            placeholder="Elegir canal..."
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Categoria de tickets
          </span>
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["category"]}
            value={config.ticketCategoryId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, ticketCategoryId: value || null })
            }
            placeholder="Elegir categoria..."
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Canal de transcripciones
          </span>
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.transcriptChannelId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, transcriptChannelId: value || null })
            }
            placeholder="Elegir canal..."
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Roles admin
          </span>
          <DiscordPicker
            guildId={guildId}
            kind="role"
            multiple
            value={config.adminRoleIds}
            onChange={(value) => setConfig({ ...config, adminRoleIds: value })}
            placeholder="Elegir roles..."
          />
        </label>
      </div>
      <TextArea
        label="Mensaje de bienvenida del ticket"
        value={config.welcomeMessage ?? ""}
        onChange={(value) =>
          setConfig({ ...config, welcomeMessage: value || null })
        }
      />
      <TextArea
        label="Mensaje de cierre del ticket"
        value={config.closeMessage ?? ""}
        onChange={(value) => setConfig({ ...config, closeMessage: value || null })}
      />
      <div className="flex items-center gap-3">
        <button
          onClick={save}
          className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400"
        >
          Guardar
        </button>
        <button
          onClick={syncPanel}
          className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
        >
          Sincronizar panel en Discord
        </button>
        {status && (
          <span className="text-xs text-slate-400">{status}</span>
        )}
      </div>
    </div>
  );
}

function ReasonsTab({ guildId }: { guildId: string }) {
  const [reasons, setReasons] = useState<ReasonDTO[] | null>(null);
  const [status, setStatus] = useState("");

  const reload = async () => {
    setReasons(await api.get<ReasonDTO[]>(`/api/guilds/${guildId}/reasons`));
  };

  useEffect(() => {
    void reload();
  }, [guildId]);

  if (!reasons) {
    return <Spinner />;
  }

  const patch = async (id: string, body: Partial<ReasonDTO>) => {
    setStatus("");
    try {
      await api.put(`/api/guilds/${guildId}/reasons/${id}`, body);
      await reload();
      setStatus("Razon actualizada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const create = async () => {
    setStatus("");
    try {
      await api.post(`/api/guilds/${guildId}/reasons`, {
        label: "Nueva razon",
        sortOrder: reasons.length,
      });
      await reload();
      setStatus("Razon creada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const remove = async (id: string) => {
    setStatus("");
    try {
      await api.del(`/api/guilds/${guildId}/reasons/${id}`);
      await reload();
      setStatus("Razon eliminada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="liquid-glass rounded-xl border border-slate-800 p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">
          Razones del panel de tickets
        </h2>
        <button
          onClick={create}
          className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
        >
          Agregar razon
        </button>
      </div>
      <div className="mt-4 space-y-3">
        {reasons.map((reason) => (
          <div
            key={reason.id}
            className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Etiqueta"
                value={reason.label}
                onChange={(value) =>
                  setReasons(
                    reasons.map((item) =>
                      item.id === reason.id ? { ...item, label: value } : item,
                    ),
                  )
                }
              />
              <Field
                label="Emoji"
                value={reason.emoji ?? ""}
                onChange={(value) =>
                  setReasons(
                    reasons.map((item) =>
                      item.id === reason.id
                        ? { ...item, emoji: value || null }
                        : item,
                    ),
                  )
                }
              />
              <label className="block">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Rol a llamar
                </span>
                <DiscordPicker
                  guildId={guildId}
                  kind="role"
                  value={reason.roleId ?? ""}
                  onChange={(value) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id
                          ? { ...item, roleId: value || null }
                          : item,
                      ),
                    )
                  }
                  placeholder="Elegir rol..."
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Categoria de tickets
                </span>
                <DiscordPicker
                  guildId={guildId}
                  kind="channel"
                  channelTypes={["category"]}
                  value={reason.categoryId ?? ""}
                  onChange={(value) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id
                          ? { ...item, categoryId: value || null }
                          : item,
                      ),
                    )
                  }
                  placeholder="Elegir categoria..."
                />
              </label>
            </div>
            <TextArea
              label="Descripcion"
              value={reason.description ?? ""}
              onChange={(value) =>
                setReasons(
                  reasons.map((item) =>
                    item.id === reason.id
                      ? { ...item, description: value || null }
                      : item,
                  ),
                )
              }
            />
            <div className="mt-3 flex items-center gap-3">
              <button
                onClick={() => patch(reason.id, reason)}
                className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
              >
                Guardar
              </button>
              <button
                onClick={() => patch(reason.id, { enabled: !reason.enabled })}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  reason.enabled
                    ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                    : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
              >
                {reason.enabled ? "Habilitada" : "Deshabilitada"}
              </button>
              <button
                onClick={() => remove(reason.id)}
                className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25"
              >
                Eliminar
              </button>
              {status && <span className="text-xs text-slate-400">{status}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AutorolesTab({ guildId }: { guildId: string }) {
  const [joinRole, setJoinRole] = useState<JoinRoleDTO | null>(null);
  const [messages, setMessages] = useState<ReactionRoleMessageDTO[] | null>(null);
  const [status, setStatus] = useState("");

  const reload = async () => {
    const [joinData, messagesData] = await Promise.all([
      api.get<JoinRoleDTO>(`/api/guilds/${guildId}/autorole`),
      api.get<ReactionRoleMessageDTO[]>(
        `/api/guilds/${guildId}/reaction-messages`,
      ),
    ]);
    setJoinRole(joinData);
    setMessages(messagesData);
  };

  useEffect(() => {
    void reload();
  }, [guildId]);

  if (!joinRole || !messages) {
    return <Spinner />;
  }

  const saveJoin = async () => {
    setStatus("");
    try {
      await api.put(`/api/guilds/${guildId}/autorole`, joinRole);
      setStatus("Rol de entrada guardado");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const addEntry = async (
    messageId: string,
    emoji: string,
    roleId: string,
  ) => {
    setStatus("");
    try {
      await api.post(
        `/api/guilds/${guildId}/reaction-messages/${messageId}/entries`,
        { emoji, roleId },
      );
      await reload();
      setStatus("Entrada agregada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const removeEntry = async (messageId: string, entryId: string) => {
    setStatus("");
    try {
      await api.del(
        `/api/guilds/${guildId}/reaction-messages/${messageId}/entries/${entryId}`,
      );
      await reload();
      setStatus("Entrada eliminada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="liquid-glass rounded-xl border border-slate-800 p-6">
        <h2 className="text-sm font-semibold text-white">
          Rol de bienvenida
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Se asigna automaticamente al entrar al servidor.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Rol de bienvenida
            </span>
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={joinRole.roleId ?? ""}
              onChange={(value) =>
                setJoinRole({ ...joinRole, roleId: value || null })
              }
              placeholder="Elegir rol..."
            />
          </label>
          <div className="flex items-end gap-3">
            <button
              onClick={saveJoin}
              className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400"
            >
              Guardar
            </button>
            <button
              onClick={() => {
                const next = { ...joinRole, enabled: !joinRole.enabled };
                setJoinRole(next);
                void api
                  .put(`/api/guilds/${guildId}/autorole`, next)
                  .then(() => setStatus(next.enabled ? "Activado" : "Desactivado"))
                  .catch((err) =>
                    setStatus(err instanceof Error ? err.message : "Error"),
                  );
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                joinRole.enabled
                  ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700"
              }`}
            >
              {joinRole.enabled ? "Activado" : "Desactivado"}
            </button>
            {status && <span className="text-xs text-slate-400">{status}</span>}
          </div>
        </div>
      </div>

      <div className="liquid-glass rounded-xl border border-slate-800 p-6">
        <h2 className="text-sm font-semibold text-white">Reaction roles</h2>
        <p className="mt-1 text-xs text-slate-500">
          Los mensajes se crean en Discord con /autorole reaction create. Aqui
          gestionas las entradas emoji - rol.
        </p>
        <div className="mt-4 space-y-4">
          {messages.length === 0 && (
            <p className="text-sm text-slate-500">
              Todavia no hay mensajes de reaction roles.
            </p>
          )}
          {messages.map((message) => (
            <div
              key={message.id}
              className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
            >
              <p className="font-mono text-xs text-slate-300">
                {message.embedTitle ?? "Sin titulo"} · {message.messageId}
              </p>
              <div className="mt-3 space-y-2">
                {message.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg bg-slate-900/60 px-3 py-2"
                  >
                    <span className="text-sm text-slate-200">
                      {entry.emoji} -&gt; <span className="font-mono">{entry.roleId}</span>
                    </span>
                    <button
                      onClick={() => removeEntry(message.id, entry.id)}
                      className="text-xs text-red-400 transition hover:text-red-300"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
                <AddEntryForm
                  guildId={guildId}
                  messageId={message.id}
                  onAdd={(emoji, roleId) =>
                    void addEntry(message.id, emoji, roleId)
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AddEntryForm({
  guildId,
  messageId,
  onAdd,
}: {
  guildId: string;
  messageId: string;
  onAdd: (emoji: string, roleId: string) => void;
}) {
  const [emoji, setEmoji] = useState("");
  const [roleId, setRoleId] = useState("");

  return (
    <div className="mt-3 flex gap-2">
      <input
        value={emoji}
        onChange={(event) => setEmoji(event.target.value)}
        placeholder="Emoji"
        className="w-32 rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-1.5 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
      />
      <div className="flex-1">
        <DiscordPicker
          guildId={guildId}
          kind="role"
          value={roleId}
          onChange={setRoleId}
          placeholder="Elegir rol..."
        />
      </div>
      <button
        onClick={() => {
          if (!emoji.trim() || !roleId.trim()) return;
          onAdd(emoji.trim(), roleId.trim());
          setEmoji("");
          setRoleId("");
        }}
        className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
      >
        Agregar
      </button>
    </div>
  );
}
