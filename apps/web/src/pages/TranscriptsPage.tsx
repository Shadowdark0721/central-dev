import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { TicketDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";
import { DiscordUser } from "../components/DiscordUser";

export function TranscriptsPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tickets, setTickets] = useState<TicketDTO[] | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ items: TicketDTO[] }>(
        `/api/guilds/${guildId}/tickets?status=CLOSED&page=1&pageSize=50`,
      )
      .then((data) => setTickets(data.items))
      .catch((err) =>
        toast.error("No se pudieron cargar las transcripciones", String((err as Error).message)),
      );
  }, [guildId, toast]);

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Transcripciones</p>
        <h1 className="text-h1">Tickets cerrados</h1>
        <p className="text-body">
          Descarga en HTML o texto plano. Acceso restringido a admins.
        </p>
      </header>

      {!tickets ? (
        <Spinner />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="Todavia no hay tickets cerrados"
          description="Cuando se cierre un ticket, su transcripcion aparecera aqui."
        />
      ) : (
        <div className="app-stack">
          {tickets.map((ticket) => (
            <Card key={ticket.id} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 16 }}>
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <DiscordUser
                    userId={ticket.openerId}
                    name={ticket.openerName}
                    avatarUrl={ticket.openerAvatarUrl}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {ticket.reason ?? "Ticket"} #{ticket.number}
                    </p>
                    <p className="text-body" style={{ color: "var(--text-faint)", fontSize: 12 }}>
                      Cerrado el{" "}
                      {ticket.closedAt
                        ? new Date(ticket.closedAt).toLocaleString("es")
                        : "-"}
                    </p>
                  </div>
                </div>
                {ticket.transcriptUrl ? (
                  <div className="app-row">
                    <a
                      href={ticket.transcriptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--primary btn--sm"
                    >
                      HTML
                    </a>
                    <a
                      href={`${ticket.transcriptUrl}?format=txt`}
                      target="_blank"
                      rel="noreferrer"
                      download={`ticket-${ticket.number}.txt`}
                      className="btn btn--ghost btn--sm"
                    >
                      TXT
                    </a>
                  </div>
                ) : (
                  <span className="text-meta">Sin transcripcion</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
