import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { TicketDetailDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { StatusBadge } from "../components/StatusBadge";

export function TicketDetailPage() {
  const { guildId, ticketId } = useParams<{
    guildId: string;
    ticketId: string;
  }>();
  const [ticket, setTicket] = useState<TicketDetailDTO | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId || !ticketId) return;
    setError("");
    api
      .get<TicketDetailDTO>(
        `/api/guilds/${guildId}/tickets/${ticketId}`,
      )
      .then(setTicket)
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, [guildId, ticketId]);

  if (error) {
    return <p className="text-sm text-red-400">{error}</p>;
  }
  if (!ticket) {
    return <Spinner />;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="../tickets"
        className="text-xs text-slate-400 transition hover:text-indigo-300"
      >
        &lt;- Volver a tickets
      </Link>

      <div className="mt-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">
            Ticket #{ticket.number}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ticket.reason ?? "Sin razon"} · Abierto por {ticket.openerId}
          </p>
        </div>
        <StatusBadge status={ticket.status} />
      </div>

      {ticket.transcriptUrl && ticket.status === "CLOSED" && (
        <a
          href={`/api${ticket.transcriptUrl}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
        >
          Ver transcripcion
        </a>
      )}

      <div className="mt-6 space-y-3">
        {ticket.messages.length === 0 && (
          <p className="text-sm text-slate-500">
            Sin mensajes registrados todavia.
          </p>
        )}
        {ticket.messages.map((message) => (
          <div
            key={message.id}
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-4"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs text-indigo-300">
                {message.authorId}
              </p>
              <p className="text-xs text-slate-500">
                {new Date(message.sentAt).toLocaleString("es")}
              </p>
            </div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-200">
              {message.content || "(sin contenido)"}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
