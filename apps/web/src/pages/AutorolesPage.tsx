import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  JoinRoleDTO,
  ReactionRoleMessageDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { DiscordPicker } from "../components/DiscordPicker";

interface EntryDraft {
  emoji: string;
  roleId: string;
}

function hexToNumber(hex: string): number | null {
  const value = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return null;
  }
  return parseInt(value, 16);
}

function numberToHex(value: number | null | undefined): string {
  if (value == null) {
    return "#5865F2";
  }
  return `#${value.toString(16).padStart(6, "0")}`;
}

export function AutorolesPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [joinRole, setJoinRole] = useState<JoinRoleDTO | null>(null);
  const [messages, setMessages] = useState<ReactionRoleMessageDTO[] | null>(
    null,
  );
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

  const toggleJoin = () => {
    const next = { ...joinRole, enabled: !joinRole.enabled };
    setJoinRole(next);
    void api
      .put(`/api/guilds/${guildId}/autorole`, next)
      .then(() => setStatus(next.enabled ? "Activado" : "Desactivado"))
      .catch((err) => setStatus(err instanceof Error ? err.message : "Error"));
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Autoroles</h1>
          <p className="mt-1 text-sm text-slate-400">
            Rol de bienvenida y mensajes de reaction roles.
          </p>
        </div>
        {status && <span className="text-xs text-slate-400">{status}</span>}
      </div>

      <div className="mt-6 space-y-6">
        <section className="liquid-glass rounded-xl border border-slate-800 p-6">
          <h2 className="text-sm font-semibold text-white">
            Rol de bienvenida
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Se asigna automaticamente a quien entra al servidor.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Rol de bienvenida
              </span>
              <DiscordPicker
                guildId={guildId ?? ""}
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
                onClick={toggleJoin}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  joinRole.enabled
                    ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                    : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
              >
                {joinRole.enabled ? "Activado" : "Desactivado"}
              </button>
            </div>
          </div>
        </section>

        <section className="liquid-glass rounded-xl border border-slate-800 p-6">
          <h2 className="text-sm font-semibold text-white">
            Reaction roles
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Crea el mensaje, reacciona y el bot asigna el rol.
          </p>
          <CreateMessageForm
            guildId={guildId ?? ""}
            onPublished={() => {
              void reload();
              setStatus("Mensaje publicado en Discord");
            }}
          />
          <div className="mt-6 space-y-4">
            {messages.length === 0 && (
              <p className="text-sm text-slate-500">
                Todavia no hay mensajes de reaction roles.
              </p>
            )}
            {messages.map((message) => (
              <MessageCard
                key={message.id}
                guildId={guildId ?? ""}
                message={message}
                onChanged={() => void reload()}
                onDeleted={() => {
                  void reload();
                  setStatus("Mensaje eliminado");
                }}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function CreateMessageForm({
  guildId,
  onPublished,
}: {
  guildId: string;
  onPublished: () => void;
}) {
  const [channelId, setChannelId] = useState("");
  const [title, setTitle] = useState("Elige tu rol");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#5865F2");
  const [entries, setEntries] = useState<EntryDraft[]>([]);
  const [status, setStatus] = useState("");

  const addEntry = () => {
    setEntries([...entries, { emoji: "", roleId: "" }]);
  };

  const updateEntry = (index: number, patch: Partial<EntryDraft>) => {
    setEntries(
      entries.map((entry, itemIndex) =>
        itemIndex === index ? { ...entry, ...patch } : entry,
      ),
    );
  };

  const removeEntry = (index: number) => {
    setEntries(entries.filter((_, itemIndex) => itemIndex !== index));
  };

  const publish = async () => {
    setStatus("");
    if (!channelId) {
      setStatus("Elegi un canal donde publicar");
      return;
    }
    const cleanEntries = entries.filter(
      (entry) => entry.emoji.trim() && entry.roleId.trim(),
    );
    try {
      await api.post(`/api/guilds/${guildId}/reaction-messages/publish`, {
        channelId,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        color: hexToNumber(color),
        entries: cleanEntries.map((entry) => ({
          emoji: entry.emoji.trim(),
          roleId: entry.roleId.trim(),
        })),
      });
      setChannelId("");
      setTitle("Elige tu rol");
      setDescription("");
      setColor("#5865F2");
      setEntries([]);
      onPublished();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/40 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Publicar mensaje nuevo
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Canal
          </span>
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={channelId}
            onChange={setChannelId}
            placeholder="Elegir canal..."
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Titulo
          </span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Color
          </span>
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950/50"
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Descripcion
          </span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            placeholder="Reacciona con un emoji para obtener tu rol."
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-3 space-y-2">
        {entries.map((entry, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              value={entry.emoji}
              onChange={(event) => updateEntry(index, { emoji: event.target.value })}
              placeholder="Emoji"
              className="w-32 rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-1.5 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex-1">
              <DiscordPicker
                guildId={guildId}
                kind="role"
                value={entry.roleId}
                onChange={(value) => updateEntry(index, { roleId: value })}
                placeholder="Elegir rol..."
              />
            </div>
            <button
              onClick={() => removeEntry(index)}
              className="rounded-lg bg-red-500/15 px-2.5 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25"
            >
              Quitar
            </button>
          </div>
        ))}
        <button
          onClick={addEntry}
          className="w-full rounded-lg border border-dashed border-slate-700 px-3 py-2 text-xs font-medium text-slate-400 transition hover:border-indigo-500/60 hover:text-indigo-300"
        >
          Agregar entrada emoji -&gt; rol
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={publish}
          className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400"
        >
          Publicar en Discord
        </button>
        {status && <span className="text-xs text-slate-400">{status}</span>}
      </div>
    </div>
  );
}

function MessageCard({
  guildId,
  message,
  onChanged,
  onDeleted,
}: {
  guildId: string;
  message: ReactionRoleMessageDTO;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [title, setTitle] = useState(message.embedTitle ?? "");
  const [description, setDescription] = useState(
    message.embedDescription ?? "",
  );
  const [color, setColor] = useState(numberToHex(message.embedColor));
  const [emoji, setEmoji] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState("");

  const save = async () => {
    setStatus("");
    try {
      await api.put(
        `/api/guilds/${guildId}/reaction-messages/${message.id}`,
        {
          title: title.trim() || null,
          description: description.trim() || null,
          color: hexToNumber(color),
        },
      );
      onChanged();
      setStatus("Mensaje actualizado");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const toggleActive = async () => {
    setStatus("");
    try {
      await api.put(
        `/api/guilds/${guildId}/reaction-messages/${message.id}`,
        { active: !message.active },
      );
      onChanged();
      setStatus(message.active ? "Desactivado" : "Activado");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const remove = async () => {
    setStatus("");
    try {
      await api.del(
        `/api/guilds/${guildId}/reaction-messages/${message.id}`,
      );
      onDeleted();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const addEntry = async () => {
    setStatus("");
    if (!emoji.trim() || !roleId.trim()) {
      setStatus("Completa emoji y rol");
      return;
    }
    try {
      await api.post(
        `/api/guilds/${guildId}/reaction-messages/${message.id}/entries`,
        { emoji: emoji.trim(), roleId: roleId.trim() },
      );
      setEmoji("");
      setRoleId("");
      onChanged();
      setStatus("Entrada agregada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  const removeEntry = async (entryId: string) => {
    setStatus("");
    try {
      await api.del(
        `/api/guilds/${guildId}/reaction-messages/${message.id}/entries/${entryId}`,
      );
      onChanged();
      setStatus("Entrada eliminada");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-4">
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs text-slate-300">
          {message.messageId}
        </p>
        <button
          onClick={toggleActive}
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
            message.active
              ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
              : "bg-slate-800 text-slate-400 hover:bg-slate-700"
          }`}
        >
          {message.active ? "Activo" : "Inactivo"}
        </button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Titulo
          </span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Color
          </span>
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950/50"
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Descripcion
          </span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
          />
        </label>
      </div>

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
              onClick={() => removeEntry(entry.id)}
              className="text-xs text-red-400 transition hover:text-red-300"
            >
              Quitar
            </button>
          </div>
        ))}
        <div className="flex items-center gap-2">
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
            onClick={addEntry}
            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
          >
            Agregar
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={save}
          className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
        >
          Guardar cambios
        </button>
        <button
          onClick={remove}
          className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25"
        >
          Eliminar mensaje
        </button>
        {status && <span className="text-xs text-slate-400">{status}</span>}
      </div>
    </div>
  );
}
