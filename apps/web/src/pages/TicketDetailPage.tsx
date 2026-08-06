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
        <div className="mt-4 flex items-center gap-2">
          <a
            href={ticket.transcriptUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
          >
            Ver transcripcion HTML
          </a>
          <a
            href={`${ticket.transcriptUrl}?format=txt`}
            target="_blank"
            rel="noreferrer"
            download={`ticket-${ticket.number}.txt`}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
          >
            Descargar TXT
          </a>
        </div>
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
            className="liquid-glass rounded-xl border border-slate-800 p-4"
          >
            <div className="flex items-center gap-2">
              {message.authorAvatarUrl && (
                <img
                  src={message.authorAvatarUrl}
                  alt=""
                  className="h-7 w-7 rounded-full"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-indigo-300">
                  {message.authorName ?? message.authorId}
                </p>
              </div>
              <p className="shrink-0 text-xs text-slate-500">
                {new Date(message.sentAt).toLocaleString("es")}
              </p>
            </div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-200">
              {message.content || "(sin contenido)"}
            </p>
            {message.attachmentUrls && message.attachmentUrls.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {message.attachmentUrls.map((attachment) => (
                  <a
                    key={attachment.url}
                    href={attachment.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-indigo-300 transition hover:border-indigo-500/60 hover:bg-slate-800"
                  >
                    {attachment.name}
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
