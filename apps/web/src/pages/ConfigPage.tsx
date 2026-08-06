import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  ReasonDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { DiscordPicker } from "../components/DiscordPicker";

type Tab = "general" | "reasons";

const TABS: { id: Tab; label: string }[] = [
  { id: "general", label: "General" },
  { id: "reasons", label: "Razones de tickets" },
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
      <p className="mt-1 text-sm text-slate-400">
        Ajustes generales y razones del panel de tickets.
      </p>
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

  const runSetup = async () => {
    setStatus("");
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonsSeeded?: number;
        panelChannelId?: string;
        transcriptChannelId?: string;
      }>(`/api/guilds/${guildId}/setup`);
      if (!result.ok) {
        setStatus(`No se pudo configurar: ${result.reason ?? "desconocido"}`);
        return;
      }
      const updated = await api.get<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
      );
      setConfig(updated);
      setStatus(
        `Setup listo: panel en <#${result.panelChannelId ?? ""}>, ${result.reasonsSeeded ?? 0} razones sembradas`,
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
        onChange={(value) =>
          setConfig({ ...config, closeMessage: value || null })
        }
      />
      <div className="flex flex-wrap items-center gap-3">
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
          Sincronizar panel
        </button>
        <button
          onClick={runSetup}
          className="rounded-lg bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
        >
          Configurar automaticamente
        </button>
        {status && <span className="text-xs text-slate-400">{status}</span>}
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

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= reasons.length) {
      return;
    }
    setStatus("");
    const next = [...reasons];
    const current = next[index];
    const swapped = next[target];
    next[index] = { ...swapped, sortOrder: current.sortOrder };
    next[target] = { ...current, sortOrder: swapped.sortOrder };
    try {
      await Promise.all([
        api.put(`/api/guilds/${guildId}/reasons/${next[index].id}`, {
          sortOrder: next[index].sortOrder,
        }),
        api.put(`/api/guilds/${guildId}/reasons/${next[target].id}`, {
          sortOrder: next[target].sortOrder,
        }),
      ]);
      await reload();
      setStatus("Orden actualizado");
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
        {reasons.map((reason, index) => (
          <div
            key={reason.id}
            className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
          >
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none">
                {reason.emoji ?? "•"}
              </span>
              <p className="font-semibold text-white">{reason.label}</p>
              <div className="ml-auto flex gap-1">
                <button
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-400 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Arriba
                </button>
                <button
                  onClick={() => move(index, 1)}
                  disabled={index === reasons.length - 1}
                  className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-400 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Abajo
                </button>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
