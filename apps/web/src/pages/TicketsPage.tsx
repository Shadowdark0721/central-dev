import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { TicketListDTO, TicketStatusValue, TicketSummaryDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { StatusBadge } from "../components/StatusBadge";
import { Tabs, type TabItem } from "../components/Tabs";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { DiscordUser } from "../components/DiscordUser";
import { ExportButtons } from "../components/ExportButtons";

const FILTERS: TabItem<TicketStatusValue | "">[] = [
  { id: "", label: "Todos" },
  { id: "OPEN", label: "Abiertos" },
  { id: "CLAIMED", label: "Reclamados" },
  { id: "CLOSED", label: "Cerrados" },
];

export function TicketsPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = (searchParams.get("status") ?? "") as TicketStatusValue | "";
  const [data, setData] = useState<TicketListDTO | null>(null);
  const [summary, setSummary] = useState<TicketSummaryDTO | null>(null);

  useEffect(() => {
    if (!guildId) return;
    const query = status ? `?status=${status}&page=1&pageSize=25` : "?page=1&pageSize=25";
    api
      .get<TicketListDTO>(`/api/guilds/${guildId}/tickets${query}`)
      .then(setData)
      .catch(() => setData(null));
  }, [guildId, status]);

  useEffect(() => {
    if (!guildId) return;
    api
      .get<TicketSummaryDTO>(`/api/guilds/${guildId}/tickets/summary`)
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [guildId]);

  const stats: Array<{
    label: string;
    value: number;
    chip: string;
    dotClass: string;
    filterValue: TicketStatusValue | "";
  }> = [
    {
      label: "Abiertos",
      value: summary?.open ?? 0,
      chip: "chip chip--warn",
      dotClass: "glow-dot glow-dot--warn",
      filterValue: "OPEN",
    },
    {
      label: "Reclamados",
      value: summary?.claimed ?? 0,
      chip: "chip chip--info",
      dotClass: "glow-dot",
      filterValue: "CLAIMED",
    },
    {
      label: "Cerrados",
      value: summary?.closed ?? 0,
      chip: "chip",
      dotClass: "glow-dot glow-dot--off",
      filterValue: "CLOSED",
    },
    {
      label: "Historicos",
      value: summary?.total ?? 0,
      chip: "chip chip--accent",
      dotClass: "glow-dot",
      filterValue: "",
    },
  ];

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Tickets</p>
          <h1 className="text-h1">Tickets del servidor</h1>
        </div>
        <div className="app-row" style={{ gap: 10, flexWrap: "wrap" }}>
          {guildId && <ExportButtons guildId={guildId} kind="tickets" label="Tickets" />}
        <Tabs
          items={FILTERS}
          value={status}
          onChange={(value) =>
            setSearchParams(value ? { status: value } : {})
          }
          ariaLabel="Filtro de tickets"
        />
        </div>
      </header>

      <Card title="Resumen" subtitle="Cifras globales del sistema de tickets.">
        <div className="app-grid app-grid--stats">
          {stats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() =>
                setSearchParams(stat.filterValue ? { status: stat.filterValue } : {})
              }
              className={`stat-card liquid-glass liquid-glass--before liquid-glass--hover ${status === stat.filterValue ? "liquid-glass--active" : ""}`}
              style={{ textAlign: "left", cursor: "pointer", border: 0 }}
            >
              <div className="app-row" style={{ justifyContent: "space-between" }}>
                <span className="stat-card__label">{stat.label}</span>
                <span className={stat.chip}>
                  <span className={stat.dotClass} />
                </span>
              </div>
              <span className="stat-card__value">{stat.value}</span>
              <span className="stat-card__delta">Filtrar →</span>
            </button>
          ))}
        </div>
      </Card>

      <Card
        title="Numeracion actual"
        subtitle="Cada panel numera sus tickets por separado y reinicia cuando se cierran todos."
      >
        {!summary || summary.byReason.length === 0 ? (
          <EmptyState
            title="Sin paneles configurados"
            description="Los contadores por panel apareceran cuando haya paneles de tickets activos."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {summary.byReason.map((entry) => {
              const active = new Set(entry.numbers);
              const next = entry.open === 0 ? 1 : entry.counter + 1;
              return (
                <div
                  key={entry.reasonId}
                  className="app-row"
                  style={{
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div className="app-row" style={{ gap: 8, minWidth: 0 }}>
                    <span className="reason-emoji">{entry.emoji ?? "#"}</span>
                    <span className="text-body" style={{ fontWeight: 600 }}>
                      {entry.label}
                    </span>
                  </div>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <div className="app-row" style={{ gap: 4, flexWrap: "wrap" }}>
                      {Array.from({ length: entry.counter }, (_, i) => i + 1).map(
                        (n) => (
                          <span
                            key={n}
                            className={`ticket-num ${active.has(n) ? "ticket-num--active" : ""}`}
                          >
                            {n}
                          </span>
                        ),
                      )}
                    </div>
                    <span className="chip chip--accent">Siguiente: {next}</span>
                    <span className="chip">
                      {entry.open} abierto{entry.open === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No hay tickets"
          description="Aun no hay tickets con ese filtro."
        />
      ) : (
        <div className="card liquid-glass" style={{ padding: 0, overflow: "hidden" }}>
          <div
            className="app-row"
            style={{
              justifyContent: "space-between",
              padding: "12px 16px",
              borderBottom: "1px solid var(--border-hair)",
            }}
          >
            <span className="text-meta">{data.total} ticket(s) en total</span>
          </div>
          <div className="lg-scroller" style={{ maxHeight: "calc(100vh - 360px)", overflow: "auto" }}>
            <table className="ticket-table">
              <thead>
                <tr>
                  <th>Numero</th>
                  <th>Razon</th>
                  <th>Abierto por</th>
                  <th>Estado</th>
                  <th>Creado</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <Link to={ticket.id} className="ticket-table__link">
                        {ticket.reason ?? "-"} #{ticket.number}
                      </Link>
                    </td>
                    <td>{ticket.reason ?? "—"}</td>
                    <td>
                      <DiscordUser
                        userId={ticket.openerId}
                        name={ticket.openerName}
                        avatarUrl={ticket.openerAvatarUrl}
                        size="sm"
                      />
                    </td>
                    <td>
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td style={{ color: "var(--text-muted)" }}>
                      {new Date(ticket.createdAt).toLocaleString("es")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
