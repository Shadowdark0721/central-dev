import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  ActivityLeaderboardDTO,
  ActivityProfileDTO,
  ActivityRoleDTO,
  ActivitySetupResultDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { useGuildResources } from "../lib/useGuildResources";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

type PageTab = "leaderboard" | "roles";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "leaderboard", label: "Leaderboard" },
  { id: "roles", label: "Roles de actividad" },
];

function typeLabel(type: "MESSAGES" | "STREAK"): string {
  return type === "MESSAGES" ? "Mensajes" : "Racha";
}

export function ActividadPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<PageTab>("leaderboard");

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Comunidad</p>
        <h1 className="text-h1">Actividad</h1>
        <p className="text-body">
          Mensajes y rachas por dia, roles automaticos y leaderboard del
          servidor.
        </p>
      </header>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Secciones de actividad"
      />
      <div>
        {tab === "leaderboard" && <LeaderboardTab guildId={guildId ?? ""} />}
        {tab === "roles" && <RolesTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function LeaderboardTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [data, setData] = useState<ActivityLeaderboardDTO | null>(null);
  const [profile, setProfile] = useState<ActivityProfileDTO | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const result = await api.get<ActivityLeaderboardDTO>(
        `/api/guilds/${guildId}/activity`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudo cargar el leaderboard",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openProfile = async (userId: string) => {
    setProfileBusy(true);
    try {
      const result = await api.get<ActivityProfileDTO>(
        `/api/guilds/${guildId}/activity/${userId}`,
      );
      setProfile(result);
    } catch (err) {
      toast.error("No se pudo cargar el perfil", String((err as Error).message));
    } finally {
      setProfileBusy(false);
    }
  };

  return (
    <div className="app-stack">
      {profile && (
        <Card title="Perfil de actividad">
          <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
            <DiscordUser
              userId={profile.userId}
              name={null}
              avatarUrl={null}
              size="md"
              monoId={false}
            />
            <Button variant="ghost" size="sm" onClick={() => setProfile(null)}>
              Cerrar
            </Button>
          </div>
          <div className="app-grid app-grid--3" style={{ marginTop: 12 }}>
            <Field label="Mensajes totales">
              <Input value={String(profile.totalMessages)} readOnly />
            </Field>
            <Field label="Racha actual">
              <Input value={`${profile.currentStreak} dias`} readOnly />
            </Field>
            <Field label="Mejor racha">
              <Input value={`${profile.longestStreak} dias`} readOnly />
            </Field>
          </div>
          <div className="app-row" style={{ gap: 12, marginTop: 12 }}>
            <span className="chip">
              Siguiente rol de mensajes:{" "}
              {profile.nextMessagesRole ?? "ninguno pendiente"}
            </span>
            <span className="chip">
              Siguiente rol de racha: {profile.nextStreakRole ?? "ninguno pendiente"}
            </span>
          </div>
        </Card>
      )}
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin actividad"
          description="Cuando el sistema este activo y la gente mande mensajes, aparecera el leaderboard."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((entry) => (
            <Card key={entry.userId} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <span className="text-meta" style={{ width: 28, textAlign: "center", fontWeight: 600 }}>
                    #{entry.rank}
                  </span>
                  <DiscordUser
                    userId={entry.userId}
                    name={null}
                    avatarUrl={null}
                    size="md"
                    monoId={false}
                  />
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="chip">{entry.totalMessages} mensajes</span>
                    <span className="chip">
                      Racha {entry.currentStreak} (max {entry.longestStreak})
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void openProfile(entry.userId)}
                  loading={profileBusy}
                >
                  Perfil
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function RolesTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [roles, setRoles] = useState<ActivityRoleDTO[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { resources } = useGuildResources(guildId);

  const roleName = (roleId: string): string => {
    const role = resources?.roles.find((candidate) => candidate.id === roleId);
    if (!role) return roleId;
    return `#${role.name}${role.color ? ` (${role.color.toString(16)})` : ""}`;
  };

  const reload = useCallback(async () => {
    try {
      const result = await api.get<ActivityRoleDTO[]>(
        `/api/guilds/${guildId}/activity/roles`,
      );
      setRoles(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar los roles",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const runSetup = async () => {
    setBusy(true);
    try {
      const result = await api.post<ActivitySetupResultDTO>(
        `/api/guilds/${guildId}/activity/setup`,
      );
      if (!result.ok) {
        toast.error("No se pudo ejecutar el setup", String(result.reason ?? "desconocido"));
        return;
      }
      await reload();
      toast.success(
        "Setup listo",
        `Creados: ${(result.created ?? []).length} (${(result.created ?? []).join(", ") || "ninguno"}). Registrados: ${result.registered ?? 0}. Asignados: ${result.assigned ?? 0}.`,
      );
    } catch (err) {
      toast.error("No se pudo ejecutar el setup", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const patchRole = async (id: string, body: { threshold?: number; type?: "MESSAGES" | "STREAK" }) => {
    setBusy(true);
    try {
      await api.put(`/api/guilds/${guildId}/activity/roles/${id}`, body);
      await reload();
      toast.success("Rol actualizado");
    } catch (err) {
      toast.error("No se pudo actualizar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const removeRole = async (id: string) => {
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/activity/roles/${id}`);
      await reload();
      toast.success("Rol eliminado de la config");
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Setup de roles"
        subtitle="Crea en Discord los roles de actividad por defecto (Nivel Junior/Mid/Senior/Legend por mensajes y Racha 3/7/14/30 dias), los registra en la config y asigna los ya alcanzados."
        actions={
          <Button variant="primary" onClick={runSetup} loading={busy}>
            Setup roles de actividad
          </Button>
        }
      />
      {!roles ? (
        <Spinner />
      ) : roles.length === 0 ? (
        <EmptyState
          title="Sin roles configurados"
          description="Ejecuta el setup para crear los roles por defecto, o registra roles existentes editando desde Discord."
        />
      ) : (
        <div className="app-stack">
          {roles.map((role) => (
            <Card key={role.id} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <span className="card-title" style={{ fontSize: 14 }}>
                    {roleName(role.roleId)}
                  </span>
                  <span className="chip">{typeLabel(role.type)}</span>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void patchRole(role.id, {
                        type: role.type === "MESSAGES" ? "STREAK" : "MESSAGES",
                      })
                    }
                    disabled={busy}
                  >
                    Cambiar tipo
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void removeRole(role.id)}
                    disabled={busy}
                  >
                    Quitar
                  </Button>
                </div>
              </div>
              <div className="app-row" style={{ gap: 12, marginTop: 12 }}>
                <Field label="Umbral" hint={role.type === "MESSAGES" ? "Mensajes" : "Dias de racha"}>
                  <Input
                    key={`${role.id}-${role.threshold}`}
                    type="number"
                    min={1}
                    defaultValue={role.threshold}
                    onBlur={(event) => {
                      const next = Number(event.target.value);
                      if (
                        Number.isFinite(next) &&
                        next > 0 &&
                        next !== role.threshold
                      ) {
                        void patchRole(role.id, { threshold: next });
                      }
                    }}
                  />
                </Field>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
