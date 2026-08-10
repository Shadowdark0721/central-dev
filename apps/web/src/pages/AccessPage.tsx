import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  DashboardAccessLevelValue,
  GuildAccessEntryDTO,
  GuildAccessListDTO,
} from "@central-dev/shared";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Input } from "../components/Field";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

const LEVEL_LABELS: Record<DashboardAccessLevelValue, string> = {
  VIEW: "Ver",
  FULL: "Usar",
};

export function AccessPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [data, setData] = useState<GuildAccessListDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [newUserId, setNewUserId] = useState("");
  const [newLevel, setNewLevel] = useState<DashboardAccessLevelValue>("VIEW");

  const reload = useCallback(async () => {
    if (!guildId) return;
    setBusy(true);
    try {
      const next = await api.get<GuildAccessListDTO>(
        `/api/guilds/${guildId}/access`,
      );
      setData(next);
    } catch (error) {
      toast.error("No se pudo cargar el acceso",
        error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function upsertUser(userId: string, level: DashboardAccessLevelValue) {
    try {
      await api.put<{ ok: boolean }>(`/api/guilds/${guildId}/access`, {
        userId,
        level,
      });
      await reload();
      toast.success("Acceso actualizado");
    } catch (error) {
      toast.error("No se pudo actualizar el acceso",
        error instanceof Error ? error.message : undefined);
    }
  }

  async function removeUser(userId: string) {
    try {
      await api.del<{ ok: boolean }>(`/api/guilds/${guildId}/access/${userId}`);
      await reload();
      toast.success("Acceso revocado");
    } catch (error) {
      toast.error("No se pudo revocar el acceso",
        error instanceof Error ? error.message : undefined);
    }
  }

  async function addUser() {
    const userId = newUserId.trim();
    if (!/^\d{17,20}$/.test(userId)) {
      toast.error("ID de usuario invalido");
      return;
    }
    if (OWNER_DISCORD_USER_IDS.includes(userId)) {
      toast.error("El dueno siempre tiene acceso total");
      return;
    }
    await upsertUser(userId, newLevel);
    setNewUserId("");
  }

  return (
    <div className="app-stack">
      <header
        className="app-row"
        style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
      >
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Control</p>
          <h1 className="text-h1">Acceso al dashboard</h1>
          <p className="text-body">
            Decide que usuarios pueden entrar a este panel. Ver solo deja mirar
            la configuracion; Usar permite modificar todo el servidor.
          </p>
        </div>
      </header>

      <Card
        title="Agregar acceso"
        subtitle="Pegalo el ID del usuario de Discord y elige su nivel."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Input
            value={newUserId}
            onChange={(event) => setNewUserId(event.target.value)}
            placeholder="ID de usuario de Discord"
            style={{ maxWidth: 260 }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void addUser();
              }
            }}
          />
          <Select
            className="select"
            style={{ maxWidth: 160 }}
            value={newLevel}
            onChange={(event) =>
              setNewLevel(event.target.value as DashboardAccessLevelValue)
            }
            aria-label="Nivel de acceso"
          >
            <option value="VIEW">Ver</option>
            <option value="FULL">Usar</option>
          </Select>
          <Button variant="ghost" onClick={() => void addUser()} disabled={busy}>
            Agregar
          </Button>
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin accesos concedidos"
          description="Agrega un usuario arriba para darle entrada al dashboard."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((item) => (
            <AccessRow
              key={item.userId}
              item={item}
              onLevelChange={(level) => void upsertUser(item.userId, level)}
              onRemove={() => void removeUser(item.userId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AccessRow({
  item,
  onLevelChange,
  onRemove,
}: {
  item: GuildAccessEntryDTO;
  onLevelChange: (level: DashboardAccessLevelValue) => void;
  onRemove: () => void;
}) {
  return (
    <Card tight>
      <div
        className="app-row"
        style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
      >
        <DiscordUser
          userId={item.userId}
          name={item.username ?? "Usuario desconocido"}
          avatarHash={item.avatar}
        />
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <span className="text-meta">Nivel</span>
            <Select
              className="select"
              value={item.level}
              onChange={(event) =>
                onLevelChange(event.target.value as DashboardAccessLevelValue)
              }
              aria-label="Nivel de acceso"
            >
              <option value="VIEW">Ver</option>
              <option value="FULL">Usar</option>
            </Select>
          </label>
          <Button variant="danger" size="sm" onClick={onRemove}>
            Quitar
          </Button>
        </div>
      </div>
    </Card>
  );
}