import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

interface AppealRow {
  id: string;
  userId: string;
  sanctionType: "WARN" | "BAN" | "MUTE" | "KICK";
  sanctionId: string | null;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  WARN: "Advertencia",
  BAN: "Ban",
  MUTE: "Silencio",
  KICK: "Expulsion",
};

function formatDate(value: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AppealsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [items, setItems] = useState<AppealRow[] | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: AppealRow[] }>(
        `/api/guilds/${guildId}/appeals`,
      );
      setItems(data.items);
    } catch {
      setItems([]);
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (id: string, decision: "APPROVED" | "REJECTED") => {
    setActionId(id);
    try {
      await api.post(`/api/guilds/${guildId}/appeals/${id}/decide`, { decision });
      toast.success(decision === "APPROVED" ? "Apelacion aprobada." : "Apelacion rechazada.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo decidir.");
    } finally {
      setActionId(null);
    }
  };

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
        title="Apelaciones"
        subtitle="Cuando un miembro usa /apelar se abre un ticket interno con el contexto de su sancion. Aca resolves cada caso."
      >
        {items.length === 0 ? (
          <EmptyState
            title="Sin apelaciones"
            description="Cuando alguien apele una sancion, aparece aca."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((appeal) => (
              <div key={appeal.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      <code>{appeal.userId}</code> · {TYPE_LABEL[appeal.sanctionType] ?? appeal.sanctionType}
                    </span>
                    <span
                      className={`chip ${
                        appeal.status === "PENDING"
                          ? "chip--warn"
                          : appeal.status === "APPROVED"
                            ? "chip--success"
                            : "chip--danger"
                      }`}
                    >
                      {appeal.status}
                    </span>
                  </div>
                  <div className="text-meta">{appeal.reason}</div>
                  <div className="text-meta">
                    Abierta {formatDate(appeal.createdAt)} · Decidida {formatDate(appeal.decidedAt)} por{" "}
                    {appeal.decidedById ? <code>{appeal.decidedById}</code> : "-"}
                  </div>
                </div>
                {appeal.status === "PENDING" && (
                  <div className="app-row" style={{ gap: 8 }}>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={actionId === appeal.id}
                      onClick={() => void decide(appeal.id, "APPROVED")}
                    >
                      Aprobar
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={actionId === appeal.id}
                      onClick={() => void decide(appeal.id, "REJECTED")}
                    >
                      Rechazar
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
