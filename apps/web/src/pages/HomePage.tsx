import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  JoinRoleDTO,
  ReactionRoleMessageDTO,
  TicketSummaryDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { useGuildResources } from "../lib/useGuildResources";

export function HomePage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [summary, setSummary] = useState<TicketSummaryDTO | null>(null);
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [reactionMessages, setReactionMessages] = useState<
    ReactionRoleMessageDTO[]
  >([]);
  const [joinRole, setJoinRole] = useState<JoinRoleDTO | null>(null);
  const { resources: botResources, error: botResourcesError } =
    useGuildResources(guildId ?? "");
  const [error, setError] = useState("");
  const [setupStatus, setSetupStatus] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);

  const botOnline = botResources ? true : botResourcesError ? false : null;
  const channelCount = botResources?.channels.length ?? 0;
  const roleCount = botResources?.roles.length ?? 0;

  const load = useCallback(() => {
    if (!guildId) return;
    setError("");
    Promise.all([
      api.get<TicketSummaryDTO>(`/api/guilds/${guildId}/tickets/summary`),
      api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`),
      api
        .get<ReactionRoleMessageDTO[]>(
          `/api/guilds/${guildId}/reaction-messages`,
        )
        .catch(() => [] as ReactionRoleMessageDTO[]),
      api
        .get<JoinRoleDTO>(`/api/guilds/${guildId}/autorole`)
        .catch(() => null as JoinRoleDTO | null),
    ])
      .then(([summaryData, configData, messagesData, joinData]) => {
        setSummary(summaryData);
        setConfig(configData);
        setReactionMessages(messagesData);
        setJoinRole(joinData);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, [guildId]);

  useEffect(() => {
    load();
  }, [load]);

  const runSetup = async () => {
    if (!guildId) return;
    setSetupBusy(true);
    setSetupStatus("");
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonsSeeded?: number;
      }>(`/api/guilds/${guildId}/setup`);
      setSetupStatus(
        result.ok
          ? `Setup listo, ${result.reasonsSeeded ?? 0} razones sembradas`
          : `Fallo: ${result.reason ?? "desconocido"}`,
      );
      load();
    } catch (err) {
      setSetupStatus(err instanceof Error ? err.message : "Error");
    } finally {
      setSetupBusy(false);
    }
  };

  if (!summary || !config) {
    return error ? (
      <p className="text-sm text-red-400">{error}</p>
    ) : (
      <Spinner />
    );
  }

  const stats = [
    {
      label: "Abiertos",
      value: summary.open,
      className: "text-amber-300",
      to: "tickets?status=OPEN",
    },
    {
      label: "Reclamados",
      value: summary.claimed,
      className: "text-sky-300",
      to: "tickets?status=CLAIMED",
    },
    {
      label: "Cerrados",
      value: summary.closed,
      className: "text-slate-300",
      to: "tickets?status=CLOSED",
    },
    {
      label: "Total",
      value: summary.total,
      className: "text-indigo-300",
      to: "tickets",
    },
  ];

  const panelReady = Boolean(
    config.panelChannelId && config.panelMessageId,
  );
  const autoroleCount = reactionMessages.filter((message) => message.active)
    .length;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white text-balance">
            Resumen del servidor
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Estado general del sistema de tickets y autoroles.
          </p>
        </div>
        <button
          onClick={runSetup}
          disabled={setupBusy}
          className="rounded-lg bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
        >
          {setupBusy ? "Configurando..." : "Configurar automaticamente"}
        </button>
      </div>
      {setupStatus && (
        <p className="mt-3 text-xs text-slate-400">{setupStatus}</p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="liquid-glass rounded-xl border border-slate-800 p-5 transition hover:border-slate-700"
          >
            <p className={`text-3xl font-bold ${card.className}`}>
              {card.value}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">
              {card.label}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <div className="liquid-glass rounded-xl border border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Bot</h2>
            {botOnline === null ? (
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-slate-600" />
            ) : botOnline ? (
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            )}
          </div>
          <p className="mt-2 text-sm text-slate-300">
            {botOnline === null
              ? "Consultando estado..."
              : botOnline
                ? "Bot en linea"
                : "Bot sin conexion o sin acceso"}
          </p>
          {botOnline && (
            <p className="mt-1 text-xs text-slate-500">
              {channelCount} canales · {roleCount} roles
            </p>
          )}
        </div>

        <Link
          to="config"
          className="liquid-glass rounded-xl border border-slate-800 p-5 transition hover:border-slate-700"
        >
          <h2 className="text-sm font-semibold text-white">
            Panel de tickets
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            {panelReady
              ? "Panel publicado y en sincronia"
              : "Panel sin publicar"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {config.panelChannelId
              ? "Canal del panel configurado"
              : "Falta elegir el canal del panel"}
          </p>
        </Link>

        <Link
          to="autoroles"
          className="liquid-glass rounded-xl border border-slate-800 p-5 transition hover:border-slate-700"
        >
          <h2 className="text-sm font-semibold text-white">Autoroles</h2>
          <p className="mt-2 text-sm text-slate-300">
            {autoroleCount} mensaje(s) activo(s)
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {joinRole?.enabled && joinRole.roleId
              ? "Rol de bienvenida activo"
              : "Sin rol de bienvenida"}
          </p>
        </Link>
      </div>

      <div className="liquid-glass mt-4 rounded-xl border border-slate-800 p-5">
        <h2 className="text-sm font-semibold text-white">
          Configuracion rapida
        </h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Canal del panel</dt>
            <dd className="truncate text-slate-200">
              {config.panelChannelId ?? "Sin configurar"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Categoria de tickets</dt>
            <dd className="truncate text-slate-200">
              {config.ticketCategoryId ?? "Sin configurar"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Canal de transcripciones</dt>
            <dd className="truncate text-slate-200">
              {config.transcriptChannelId ?? "Sin configurar"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Tickets creados</dt>
            <dd className="text-slate-200">{config.ticketNumber}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
