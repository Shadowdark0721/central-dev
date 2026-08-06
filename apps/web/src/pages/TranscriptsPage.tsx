import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { TicketDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";

export function TranscriptsPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tickets, setTickets] = useState<TicketDTO[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    setError("");
    api
      .get<{ items: TicketDTO[] }>(
        `/api/guilds/${guildId}/tickets?status=CLOSED&page=1&pageSize=50`,
      )
      .then((data) => setTickets(data.items))
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, [guildId]);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-xl font-bold text-white">Transcripciones</h1>
      <p className="mt-1 text-sm text-slate-400">
        Descarga en HTML o texto plano. Acceso restringido a admins.
      </p>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      {!tickets && !error && <Spinner />}

      {tickets && (
        <div className="mt-6 space-y-2">
          {tickets.length === 0 && (
            <p className="text-sm text-slate-500">
              Todavia no hay tickets cerrados.
            </p>
          )}
          {tickets.map((ticket) => (
            <div
              key={ticket.id}
              className="liquid-glass flex items-center justify-between rounded-xl border border-slate-800 px-4 py-3"
            >
              <div>
                <p className="font-semibold text-white">Ticket #{ticket.number}</p>
                <p className="text-xs text-slate-500">
                  {ticket.reason ?? "Sin razon"} · cerrado el{" "}
                  {ticket.closedAt
                    ? new Date(ticket.closedAt).toLocaleString("es")
                    : "-"}
                </p>
              </div>
              {ticket.transcriptUrl ? (
                <div className="flex items-center gap-2">
                  <a
                    href={ticket.transcriptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
                  >
                    HTML
                  </a>
                  <a
                    href={`${ticket.transcriptUrl}?format=txt`}
                    target="_blank"
                    rel="noreferrer"
                    download={`ticket-${ticket.number}.txt`}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
                  >
                    TXT
                  </a>
                </div>
              ) : (
                <span className="text-xs text-slate-600">Sin transcripcion</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
