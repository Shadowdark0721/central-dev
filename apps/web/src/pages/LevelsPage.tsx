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

interface XpConfig {
  enabled: boolean;
  cooldownSec: number;
  announceChannelId: string | null;
  roles: Array<{ id: string; roleId: string; level: number }>;
}

interface TopRow {
  userId: string;
  level: number;
  xp: number;
  position: number;
}

export function LevelsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [config, setConfig] = useState<XpConfig | null>(null);
  const [top, setTop] = useState<TopRow[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [cooldownSec, setCooldownSec] = useState("60");
  const [announceChannelId, setAnnounceChannelId] = useState("");
  const [level, setLevel] = useState("5");
  const [roleId, setRoleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [topBusy, setTopBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.get<XpConfig>(`/api/guilds/${guildId}/xp`);
      setConfig(data);
      setEnabled(data.enabled);
      setCooldownSec(String(data.cooldownSec));
      setAnnounceChannelId(data.announceChannelId ?? "");
    } catch {
      setConfig({ enabled: false, cooldownSec: 60, announceChannelId: null, roles: [] });
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadTop = async () => {
    setTopBusy(true);
    try {
      const data = await api.get<{ items: TopRow[] }>(
        `/api/guilds/${guildId}/xp/top?limit=10`,
      );
      setTop(data.items);
    } catch {
      setTop([]);
    } finally {
      setTopBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/api/guilds/${guildId}/xp`, {
        enabled,
        cooldownSec: Number(cooldownSec) || 60,
        announceChannelId: announceChannelId || null,
      });
      toast.success("Configuracion de niveles guardada.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  };

  const addRole = async () => {
    setBusy(true);
    try {
      await api.put(`/api/guilds/${guildId}/xp/roles/${Number(level)}`, {
        roleId,
      });
      toast.success("Rol de nivel guardado.");
      setLevel("");
      setRoleId("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el rol.");
    } finally {
      setBusy(false);
    }
  };

  const removeRole = async (roleLevel: number) => {
    try {
      await api.del(`/api/guilds/${guildId}/xp/roles/${roleLevel}`);
      toast.success("Rol de nivel eliminado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
    }
  };

  if (config === null) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 320 }}>
        <Spinner />
      </div>
    );
  }

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Card
        title="Niveles y XP"
        subtitle="Los miembros ganan XP por mensajes (con cooldown) y suben de nivel. Al llegar a un nivel con rol asignado, el bot lo otorga."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          <Field label="Sistema activo">
            <label className="switch">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
              />
              <span className="switch__slider" />
            </label>
          </Field>
          <Field label="Cooldown entre XP (segundos)" hint="Evita el spam de mensajes para farmear XP.">
            <Input
              type="number"
              min={1}
              max={3600}
              value={cooldownSec}
              onChange={(event) => setCooldownSec(event.target.value)}
            />
          </Field>
          <Field label="Canal de subida de nivel" hint="Opcional: se anuncia cuando alguien sube.">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={announceChannelId}
              onChange={setAnnounceChannelId}
            />
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Button variant="primary" onClick={() => void save()} loading={busy}>
            Guardar configuracion
          </Button>
        </div>
      </Card>

      <Card
        title="Roles por nivel"
        subtitle="El rol se asigna cuando el miembro alcanza ese nivel."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          <Field label="Nivel" required>
            <Input
              type="number"
              min={1}
              value={level}
              onChange={(event) => setLevel(event.target.value)}
            />
          </Field>
          <Field label="Rol" required>
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={roleId}
              onChange={setRoleId}
            />
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Button variant="primary" onClick={() => void addRole()} loading={busy}>
            Agregar rol de nivel
          </Button>
        </div>
        {config.roles.length > 0 && (
          <div className="app-stack" style={{ gap: 10, marginTop: 20 }}>
            {config.roles.map((row) => (
              <div key={row.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1 }}>
                  <span className="card-title" style={{ fontSize: 14 }}>
                    Nivel {row.level}
                  </span>
                  <span className="text-meta">Rol <code>{row.roleId}</code></span>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => void removeRole(row.level)}
                >
                  Quitar
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Top de niveles"
        subtitle="Los 10 miembros con mas nivel y XP."
      >
        <div style={{ marginBottom: 14 }}>
          <Button variant="ghost" size="sm" onClick={() => void loadTop()} loading={topBusy}>
            Cargar top
          </Button>
        </div>
        {top.length === 0 ? (
          <EmptyState
            title="Sin datos aun"
            description="Cargá el top para ver los miembros con mas nivel."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {top.map((row) => (
              <div key={row.userId} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1 }}>
                  <span className="card-title" style={{ fontSize: 14 }}>
                    #{row.position} <code>{row.userId}</code>
                  </span>
                  <span className="text-meta">
                    Nivel {row.level} · {row.xp} XP
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
