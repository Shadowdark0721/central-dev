import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { EmptyState } from "../components/EmptyState";
import { DiscordPicker } from "../components/DiscordPicker";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

interface VoiceCounterRow {
  id: string;
  channelId: string;
  label: string;
  counterType: "MEMBERS" | "ONLINE" | "ROLE";
  roleId: string | null;
  enabled: boolean;
  createdAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  MEMBERS: "Miembros",
  ONLINE: "En linea",
  ROLE: "Con rol",
};

export function VoiceCountersPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [items, setItems] = useState<VoiceCounterRow[] | null>(null);
  const [label, setLabel] = useState("Miembros");
  const [counterType, setCounterType] = useState<VoiceCounterRow["counterType"]>("MEMBERS");
  const [roleId, setRoleId] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: VoiceCounterRow[] }>(
        `/api/guilds/${guildId}/voice-counters`,
      );
      setItems(data.items);
    } catch {
      setItems([]);
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/voice-counters/setup`, {
        counters: [{ label, counterType, roleId: counterType === "ROLE" ? roleId : undefined }],
      });
      toast.success("Contador creado. El bot sincroniza el nombre cada minuto.");
      setRoleId("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (row: VoiceCounterRow) => {
    try {
      await api.put(`/api/guilds/${guildId}/voice-counters/${row.channelId}/toggle`, {
        enabled: !row.enabled,
      });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar.");
    }
  };

  const remove = async (channelId: string) => {
    try {
      await api.del(`/api/guilds/${guildId}/voice-counters/${channelId}`);
      toast.success("Contador eliminado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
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
        title="Contadores de voz"
        subtitle="Canales de voz que muestran numeros en vivo (miembros, online, rol). El bot actualiza el nombre cada minuto."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          <Field label="Etiqueta" required hint="ej: Miembros, Online, Staff">
            <Input value={label} onChange={(event) => setLabel(event.target.value)} />
          </Field>
          <Field label="Que contar" required>
            <Select
              className="input"
              value={counterType}
              onChange={(event) =>
                setCounterType(event.target.value as VoiceCounterRow["counterType"])
              }
            >
              <option value="MEMBERS">Miembros (sin bots)</option>
              <option value="ONLINE">Miembros en linea</option>
              <option value="ROLE">Miembros con un rol</option>
            </Select>
          </Field>
          {counterType === "ROLE" && (
            <Field label="Rol a contar" required>
              <DiscordPicker
                guildId={guildId}
                kind="role"
                value={roleId}
                onChange={setRoleId}
              />
            </Field>
          )}
        </div>
        <div style={{ marginTop: 16 }}>
          <Button variant="primary" onClick={() => void create()} loading={busy}>
            Crear contador
          </Button>
        </div>
      </Card>

      <Card title="Contadores" subtitle={`${items.length} configurados.`}>
        {items.length === 0 ? (
          <EmptyState
            title="Sin contadores"
            description="Crea el primero arriba."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((row) => (
              <div key={row.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {row.label}
                    </span>
                    <span className="chip chip--info">
                      {TYPE_LABEL[row.counterType] ?? row.counterType}
                    </span>
                    {!row.enabled && <span className="chip chip--danger">Pausado</span>}
                  </div>
                  <div className="text-meta">
                    Canal <code>{row.channelId}</code>
                    {row.roleId ? ` · Rol <@&${row.roleId}>` : ""}
                  </div>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button size="sm" onClick={() => void toggle(row)}>
                    {row.enabled ? "Pausar" : "Reanudar"}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void remove(row.channelId)}>
                    Borrar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
