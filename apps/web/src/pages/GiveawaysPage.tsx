import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { GIVEAWAY_DURATION_PRESETS_MS } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { EmptyState } from "../components/EmptyState";
import { DiscordPicker } from "../components/DiscordPicker";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

interface GiveawayEntryRow {
  id: string;
  userId: string;
  createdAt: string;
}

interface GiveawayRow {
  id: string;
  guildId: string;
  channelId: string;
  messageId: string | null;
  prizeType: "COINS" | "GEMS" | "ROLE";
  prizeValue: number | null;
  prizeRoleId: string | null;
  requiredRoleId: string | null;
  minLevel: number | null;
  winners: number;
  endsAt: string;
  status: "ACTIVE" | "DRAWN" | "CANCELLED";
  createdAt: string;
  entries: GiveawayEntryRow[];
}

type PrizeType = "COINS" | "GEMS" | "ROLE";

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Activo",
  DRAWN: "Sorteado",
  CANCELLED: "Cancelado",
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

function prizeSummary(row: GiveawayRow): string {
  if (row.prizeType === "COINS") return `${row.prizeValue} monedas`;
  if (row.prizeType === "GEMS") return `${row.prizeValue} gemas`;
  return `Rol <@&${row.prizeRoleId ?? "?"}>`;
}

export function GiveawaysPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [items, setItems] = useState<GiveawayRow[] | null>(null);
  const [channelId, setChannelId] = useState("");
  const [prizeType, setPrizeType] = useState<PrizeType>("COINS");
  const [prizeValue, setPrizeValue] = useState("100");
  const [prizeRoleId, setPrizeRoleId] = useState("");
  const [durationMs, setDurationMs] = useState(3_600_000);
  const [winners, setWinners] = useState("1");
  const [requiredRoleId, setRequiredRoleId] = useState("");
  const [minLevel, setMinLevel] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: GiveawayRow[] }>(
        `/api/guilds/${guildId}/giveaways`,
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
      await api.post(`/api/guilds/${guildId}/giveaways`, {
        channelId,
        prizeType,
        prizeValue:
          prizeType === "ROLE" ? undefined : Number(prizeValue),
        prizeRoleId: prizeType === "ROLE" ? prizeRoleId : undefined,
        winners: Number(winners) || 1,
        durationMs,
        requiredRoleId: requiredRoleId || undefined,
        minLevel: minLevel ? Number(minLevel) : undefined,
      });
      toast.success("Sorteo creado y publicado.");
      setChannelId("");
      setPrizeRoleId("");
      setRequiredRoleId("");
      setMinLevel("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear el sorteo.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    setActionId(id);
    try {
      await api.post(`/api/guilds/${guildId}/giveaways/${id}/cancel`);
      toast.success("Sorteo cancelado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cancelar.");
    } finally {
      setActionId(null);
    }
  };

  const reroll = async (id: string) => {
    setActionId(id);
    try {
      await api.post(`/api/guilds/${guildId}/giveaways/${id}/reroll`);
      toast.success("Reroll hecho, nuevos ganadores anunciados.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo hacer el reroll.");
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
        title="Crear sorteo"
        subtitle="El bot publica el embed con el boton de participar en el canal elegido."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          <Field label="Canal" required>
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news", "forum"]}
              value={channelId}
              onChange={setChannelId}
            />
          </Field>
          <Field label="Premio" required>
            <Select
              className="input"
              value={prizeType}
              onChange={(event) => setPrizeType(event.target.value as PrizeType)}
            >
              <option value="COINS">Monedas</option>
              <option value="GEMS">Gemas</option>
              <option value="ROLE">Rol</option>
            </Select>
          </Field>
          {prizeType === "ROLE" ? (
            <Field label="Rol de premio" required>
              <DiscordPicker
                guildId={guildId}
                kind="role"
                value={prizeRoleId}
                onChange={setPrizeRoleId}
              />
            </Field>
          ) : (
            <Field
              label={prizeType === "COINS" ? "Monedas" : "Gemas"}
              required
            >
              <Input
                type="number"
                min={1}
                value={prizeValue}
                onChange={(event) => setPrizeValue(event.target.value)}
              />
            </Field>
          )}
          <Field label="Duracion" required>
            <Select
              className="input"
              value={durationMs}
              onChange={(event) => setDurationMs(Number(event.target.value))}
            >
              {GIVEAWAY_DURATION_PRESETS_MS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ganadores">
            <Input
              type="number"
              min={1}
              max={25}
              value={winners}
              onChange={(event) => setWinners(event.target.value)}
            />
          </Field>
          <Field label="Rol requerido" hint="Opcional: solo con ese rol pueden participar.">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={requiredRoleId}
              onChange={setRequiredRoleId}
            />
          </Field>
          <Field label="Nivel minimo" hint="Opcional: nivel minimo de XP.">
            <Input
              type="number"
              min={1}
              value={minLevel}
              placeholder="Sin requisito"
              onChange={(event) => setMinLevel(event.target.value)}
            />
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Button variant="primary" onClick={() => void create()} loading={busy}>
            Crear sorteo
          </Button>
        </div>
      </Card>

      <Card
        title="Sorteos"
        subtitle={`${items.length} registrados. Al vencer, el sweep paga desde el ledger y anuncia ganadores.`}
      >
        {items.length === 0 ? (
          <EmptyState
            title="Todavia no hay sorteos"
            description="Crea el primero con el formulario de arriba."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((row) => (
              <div key={row.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {prizeSummary(row)}
                    </span>
                    <span
                      className={`chip ${
                        row.status === "ACTIVE"
                          ? "chip--success"
                          : row.status === "DRAWN"
                            ? "chip--warn"
                            : "chip--danger"
                      }`}
                    >
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </div>
                  <div className="text-meta">
                    {row.entries.length} participantes · {row.winners} ganador(es) · Termina{" "}
                    {formatDate(row.endsAt)} · Creado {formatDate(row.createdAt)}
                    {row.requiredRoleId || row.minLevel
                      ? ` · Requisitos: ${[
                          row.requiredRoleId ? `rol <@&${row.requiredRoleId}>` : null,
                          row.minLevel ? `nivel ${row.minLevel}+` : null,
                        ]
                          .filter(Boolean)
                          .join(" y ")}`
                      : ""}
                  </div>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  {row.status === "ACTIVE" && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={actionId === row.id}
                      onClick={() => void cancel(row.id)}
                    >
                      Cancelar
                    </Button>
                  )}
                  {row.status === "DRAWN" && (
                    <Button
                      size="sm"
                      loading={actionId === row.id}
                      onClick={() => void reroll(row.id)}
                    >
                      Reroll
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
