import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { TicketListDTO, TicketStatusValue } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { StatusBadge } from "../components/StatusBadge";
import { Tabs, type TabItem } from "../components/Tabs";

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

  useEffect(() => {
    if (!guildId) return;
    const query = status ? `?status=${status}&page=1&pageSize=25` : "?page=1&pageSize=25";
    api
      .get<TicketListDTO>(`/api/guilds/${guildId}/tickets${query}`)
      .then(setData)
      .catch(() => setData(null));
  }, [guildId, status]);

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Tickets</p>
          <h1 className="text-h1">Tickets del servidor</h1>
        </div>
        <Tabs
          items={FILTERS}
          value={status}
          onChange={(value) =>
            setSearchParams(value ? { status: value } : {})
          }
          ariaLabel="Filtro de tickets"
        />
      </header>

      {!data ? (
        <Spinner />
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
          <div className="lg-scroller" style={{ maxHeight: "calc(100vh - 280px)", overflow: "auto" }}>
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
                {data.items.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
                      No hay tickets con ese filtro.
                    </td>
                  </tr>
                )}
                {data.items.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <Link to={ticket.id} className="ticket-table__link">
                        #{ticket.number}
                      </Link>
                    </td>
                    <td>{ticket.reason ?? "—"}</td>
                    <td className="text-mono" style={{ color: "var(--text-faint)" }}>
                      {ticket.openerId}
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
