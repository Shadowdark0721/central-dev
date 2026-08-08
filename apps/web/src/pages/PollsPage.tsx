import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";

interface PollRow {
  id: string;
  question: string;
  options: string[];
  endsAt: string;
  status: "ACTIVE" | "CLOSED" | "CANCELLED";
  createdById: string;
  createdAt: string;
  voteCount: number;
}

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Activa",
  CLOSED: "Cerrada",
  CANCELLED: "Cancelada",
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PollsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const [items, setItems] = useState<PollRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: PollRow[] }>(`/api/guilds/${guildId}/polls`);
      setItems(data.items);
    } catch {
      setItems([]);
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (items === null) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 320 }}>
        <Spinner />
      </div>
    );
  }

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Card
        title="Encuestas"
        subtitle="Las encuestas se crean en Discord con /encuesta (admin). Al vencer, el bot publica los resultados con porcentajes. Aca ves el historial."
      >
        {items.length === 0 ? (
          <EmptyState
            title="Sin encuestas aun"
            description="Usa /encuesta en Discord para crear la primera."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((poll) => (
              <div key={poll.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {poll.question}
                    </span>
                    <span
                      className={`chip ${
                        poll.status === "ACTIVE"
                          ? "chip--success"
                          : poll.status === "CLOSED"
                            ? "chip--warn"
                            : "chip--danger"
                      }`}
                    >
                      {STATUS_LABEL[poll.status] ?? poll.status}
                    </span>
                  </div>
                  <div className="text-meta">
                    {poll.options.map((option, index) => `${index + 1}. ${option}`).join(" · ")}
                  </div>
                  <div className="text-meta">
                    {poll.voteCount} votos · Cierra {formatDate(poll.endsAt)} · Creada por{" "}
                    <code>{poll.createdById}</code>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
