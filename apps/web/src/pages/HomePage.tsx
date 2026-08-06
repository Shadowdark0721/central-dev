import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  TicketSummaryDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";

export function HomePage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [summary, setSummary] = useState<TicketSummaryDTO | null>(null);
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    setError("");
    Promise.all([
      api.get<TicketSummaryDTO>(`/api/guilds/${guildId}/tickets/summary`),
      api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`),
    ])
      .then(([summaryData, configData]) => {
        setSummary(summaryData);
        setConfig(configData);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, [guildId]);

  if (!summary || !config) {
    return error ? (
      <p className="text-sm text-red-400">{error}</p>
    ) : (
      <Spinner />
    );
  }

  const cards = [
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

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-xl font-bold text-white">Resumen del servidor</h1>
      <p className="mt-1 text-sm text-slate-400">
        Estado general del sistema de tickets.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition hover:border-slate-700 hover:bg-slate-900"
          >
            <p className={`text-3xl font-bold ${card.className}`}>{card.value}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">
              {card.label}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h2 className="text-sm font-semibold text-white">Configuracion rapida</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Canal del panel</dt>
            <dd className="text-slate-200">{config.panelChannelId ?? "Sin configurar"}</dd>
          </div>
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Categoria de tickets</dt>
            <dd className="text-slate-200">{config.ticketCategoryId ?? "Sin configurar"}</dd>
          </div>
          <div className="flex justify-between gap-4 rounded-lg bg-slate-950/50 px-3 py-2">
            <dt className="text-slate-400">Canal de transcripciones</dt>
            <dd className="text-slate-200">{config.transcriptChannelId ?? "Sin configurar"}</dd>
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
