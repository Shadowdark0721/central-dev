import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { TicketDetailDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { StatusBadge } from "../components/StatusBadge";
import { Avatar } from "../components/Avatar";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

export function TicketDetailPage() {
  const { guildId, ticketId } = useParams<{
    guildId: string;
    ticketId: string;
  }>();
  const [ticket, setTicket] = useState<TicketDetailDTO | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!guildId || !ticketId) return;
    api
      .get<TicketDetailDTO>(`/api/guilds/${guildId}/tickets/${ticketId}`)
      .then(setTicket)
      .catch((err) =>
        toast.error("No se pudo cargar el ticket", String((err as Error).message)),
      );
  }, [guildId, ticketId, toast]);

  if (!ticket) {
    return <Spinner />;
  }

  return (
    <div className="app-stack">
      <Link
        to="../tickets"
        style={{
          fontSize: 12,
          color: "var(--text-muted)",
          textDecoration: "none",
        }}
      >
        ← Volver a tickets
      </Link>

      <header className="app-row" style={{ justifyContent: "space-between" }}>
        <div>
          <p className="text-meta">Ticket</p>
          <h1 className="text-h1">
            {ticket.reason ?? "Ticket"} #{ticket.number}
          </h1>
          <p className="text-body">
            {ticket.reason ?? "Sin razon"} · Abierto por{" "}
            <DiscordUser
              userId={ticket.openerId}
              name={ticket.openerName}
              avatarUrl={ticket.openerAvatarUrl}
              size="sm"
            />
            {ticket.status === "CLOSED" && ticket.closedById ? (
              <>
                {" "}
                · Cerrado por{" "}
                <DiscordUser userId={ticket.closedById} size="sm" />
                {ticket.closedAt
                  ? ` · ${new Date(ticket.closedAt).toLocaleString("es")}`
                  : null}
              </>
            ) : null}
          </p>
        </div>
        <StatusBadge status={ticket.status} />
      </header>

      {ticket.transcriptUrl && ticket.status === "CLOSED" && (
        <div className="app-row">
          <a
            href={ticket.transcriptUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn--primary btn--sm"
          >
            Ver transcripcion HTML
          </a>
          <a
            href={`${ticket.transcriptUrl}?format=txt`}
            target="_blank"
            rel="noreferrer"
            download={`ticket-${ticket.number}.txt`}
            className="btn btn--ghost btn--sm"
          >
            Descargar TXT
          </a>
        </div>
      )}

      <div className="card liquid-glass liquid-glass--before">
        <div className="card-title">Mensajes</div>
        {ticket.messages.length === 0 ? (
          <EmptyState
            title="Sin mensajes registrados"
            description="Cuando lleguen mensajes, apareceran aqui."
          />
        ) : (
          <div className="timeline">
            {ticket.messages.map((message) => (
              <div key={message.id} className="timeline__item">
                <div className="timeline__avatar">
                  <Avatar
                    src={message.authorAvatarUrl}
                    name={message.authorName ?? message.authorId}
                    size="sm"
                  />
                </div>
                <div className="timeline__body liquid-glass liquid-glass--before">
                  <div className="timeline__head">
                    <span className="timeline__author">
                      {message.authorName ?? message.authorId}
                    </span>
                    <span className="text-mono" style={{ color: "var(--text-faint)" }}>
                      {new Date(message.sentAt).toLocaleString("es")}
                    </span>
                  </div>
                  <div className="timeline__content">{message.content}</div>
                  {message.attachmentUrls && message.attachmentUrls.length > 0 && (
                    <div className="app-row" style={{ flexWrap: "wrap" }}>
                      {message.attachmentUrls.map((attachment) => (
                        <a
                          key={attachment.url}
                          href={attachment.url}
                          target="_blank"
                          rel="noreferrer"
                          className="timeline__attach"
                        >
                          {attachment.name}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
