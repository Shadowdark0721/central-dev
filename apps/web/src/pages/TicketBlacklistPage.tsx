import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { TicketBlacklistListDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

export function TicketBlacklistPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [reason, setReason] = useState("");
  const [data, setData] = useState<TicketBlacklistListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    try {
      const result = await api.get<TicketBlacklistListDTO>(
        `/api/guilds/${guildId}/ticket-blacklist`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudo cargar la blacklist",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addUser = async () => {
    if (!guildId) return;
    if (!userId.trim()) {
      toast.error("Elige un usuario");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/ticket-blacklist`, {
        userId: userId.trim(),
        reason: reason.trim() || null,
      });
      setUserId("");
      setReason("");
      await reload();
      toast.success("Usuario bloqueado");
    } catch (err) {
      toast.error("No se pudo bloquear", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const removeUser = async (targetId: string) => {
    if (!guildId) return;
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/ticket-blacklist/${targetId}`);
      await reload();
      toast.success("Usuario desbloqueado");
    } catch (err) {
      toast.error("No se pudo desbloquear", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Tickets</p>
        <h1 className="text-h1">Blacklist</h1>
        <p className="text-body">
          Usuarios en esta lista no pueden crear tickets. Maximo 1 ticket abierto
          por usuario para el resto.
        </p>
      </header>

      <Card
        title="Bloquear usuario"
        subtitle="No podra abrir tickets desde el panel ni por flujo de apelacion."
      >
        <div className="app-grid app-grid--2">
          <Field label="Usuario">
            <DiscordPicker
              guildId={guildId ?? ""}
              kind="member"
              value={userId}
              onChange={setUserId}
              placeholder="Elegir miembro del servidor"
              excludeBots
            />
          </Field>
          <Field label="Motivo" hint="Opcional. Solo visible en el panel.">
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Abuso del sistema de tickets"
              maxLength={500}
            />
          </Field>
        </div>
        <div className="app-row" style={{ marginTop: 12 }}>
          <Button
            variant="primary"
            onClick={() => void addUser()}
            loading={busy}
          >
            Anadir a blacklist
          </Button>
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Blacklist vacia"
          description="Nadie esta bloqueado para crear tickets."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((row) => (
            <Card key={row.id} tight>
              <div
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12 }}
              >
                <div
                  className="app-row"
                  style={{ gap: 12, minWidth: 0, flex: 1 }}
                >
                  <DiscordUser
                    userId={row.userId}
                    name={row.user?.username}
                    avatarHash={row.user?.avatar}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {row.reason?.trim() || "Sin motivo"}
                    </p>
                    <p
                      className="text-body"
                      style={{ color: "var(--text-faint)", fontSize: 12 }}
                    >
                      Actualizado{" "}
                      {new Date(row.updatedAt).toLocaleString("es")}
                    </p>
                  </div>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void removeUser(row.userId)}
                  disabled={busy}
                >
                  Quitar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
