import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type {
  TicketListDTO,
  TicketStatusValue,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { StatusBadge } from "../components/StatusBadge";

const FILTERS: { value: TicketStatusValue | ""; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "OPEN", label: "Abiertos" },
  { value: "CLAIMED", label: "Reclamados" },
  { value: "CLOSED", label: "Cerrados" },
];

export function TicketsPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = (searchParams.get("status") ?? "") as TicketStatusValue | "";
  const [data, setData] = useState<TicketListDTO | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    setError("");
    const query = status ? `?status=${status}&page=1&pageSize=25` : "?page=1&pageSize=25";
    api
      .get<TicketListDTO>(`/api/guilds/${guildId}/tickets${query}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, [guildId, status]);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">Tickets</h1>
        <div className="flex gap-2">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              onClick={() =>
                setSearchParams(
                  filter.value ? { status: filter.value } : {},
                )
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                status === filter.value
                  ? "bg-indigo-500 text-white"
                  : "bg-slate-800/60 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      {!data && !error && <Spinner />}

      {data && (
        <>
          <p className="mt-2 text-xs text-slate-500">
            {data.total} ticket(s) en total
          </p>
          <div className="liquid-glass mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Numero</th>
                  <th className="px-4 py-3">Razon</th>
                  <th className="px-4 py-3">Abierto por</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Creado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/40">
                {data.items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No hay tickets con ese filtro.
                    </td>
                  </tr>
                )}
                {data.items.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`${ticket.id}`}
                        className="font-semibold text-indigo-300 hover:underline"
                      >
                        #{ticket.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {ticket.reason ?? "-"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {ticket.openerId}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {new Date(ticket.createdAt).toLocaleString("es")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
