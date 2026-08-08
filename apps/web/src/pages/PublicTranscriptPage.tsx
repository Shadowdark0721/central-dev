import { useEffect, useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import type { TicketDetailDTO } from "@central-dev/shared";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";
import { DiscordUser } from "../components/DiscordUser";
import { TranscriptTimeline } from "../components/TranscriptTimeline";

type ViewState =
  | { kind: "loading" }
  | { kind: "error"; code: number }
  | { kind: "ready"; data: TicketDetailDTO };

export function PublicTranscriptPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [view, setView] = useState<ViewState>({ kind: "loading" });

  useEffect(() => {
    if (!ticketId) return;
    let cancelled = false;
    fetch(`/api/transcripts/${ticketId}`, { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          return { kind: "error" as const, code: 401 };
        }
        if (res.status === 403) {
          return { kind: "error" as const, code: 403 };
        }
        if (res.status === 404) {
          return { kind: "error" as const, code: 404 };
        }
        if (!res.ok) {
          return { kind: "error" as const, code: res.status };
        }
        return {
          kind: "ready" as const,
          data: (await res.json()) as TicketDetailDTO,
        };
      })
      .then((next) => {
        if (!cancelled) setView(next);
      })
      .catch(() => {
        if (!cancelled) setView({ kind: "error", code: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  const shellStyle: CSSProperties = {
    position: "relative",
    minHeight: "100vh",
    padding: 24,
    display: "flex",
    justifyContent: "center",
  };

  if (view.kind === "loading") {
    return (
      <div className="lg-shell" style={shellStyle}>
        <Spinner />
      </div>
    );
  }

  if (view.kind === "error") {
    return (
      <div className="lg-shell" style={shellStyle}>
        <div
          className="liquid-glass liquid-glass--before"
          style={{
            width: "100%",
            maxWidth: 440,
            padding: 32,
            borderRadius: 24,
            display: "flex",
            alignItems: "center",
            alignSelf: "center",
          }}
        >
          {view.code === 401 ? (
            <EmptyState
              title="Inicia sesion para ver la transcripcion"
              description="Necesitas una cuenta de Discord vinculada a este servidor."
              action={
                <a
                  href={`/api/auth/discord?next=/t/${ticketId ?? ""}`}
                  className="btn btn--primary btn--lg"
                >
                  Iniciar sesion con Discord
                </a>
              }
            />
          ) : view.code === 403 ? (
            <EmptyState
              title="No tienes acceso a esta transcripcion"
              description="Solo quienes tengan el rol de admin configurado en el panel de Tickets pueden verla."
            />
          ) : view.code === 404 ? (
            <EmptyState
              title="Transcripcion no encontrada"
              description="El link es invalido o el ticket ya no existe."
            />
          ) : (
            <EmptyState
              title="No se pudo cargar la transcripcion"
              description="Intenta de nuevo en unos segundos."
            />
          )}
        </div>
      </div>
    );
  }

  const ticket = view.data;
  return (
    <div
      className="lg-shell"
      style={{
        position: "relative",
        minHeight: "100vh",
        padding: "32px 16px 64px",
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        className="app-stack"
        style={{ width: "100%", maxWidth: 820 }}
      >
        <header className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Transcripcion publica</p>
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
            {ticket.closedById ? (
              <>
                {" "}
                · Cerrado por <DiscordUser userId={ticket.closedById} size="sm" />
                {ticket.closedAt
                  ? ` · ${new Date(ticket.closedAt).toLocaleString("es")}`
                  : null}
              </>
            ) : null}
          </p>
        </header>

        <div className="card liquid-glass liquid-glass--before">
          <div className="card-title">Mensajes</div>
          {ticket.messages.length === 0 ? (
            <EmptyState
              title="Sin mensajes registrados"
              description="Este ticket no tiene mensajes almacenados."
            />
          ) : (
            <TranscriptTimeline messages={ticket.messages} />
          )}
        </div>
      </div>
    </div>
  );
}
