import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  ActivityLeaderboardDTO,
  ActivityProfileDTO,
  ActivityRoleDTO,
  ActivitySetupResultDTO,
  GuildConfigDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { useGuildResources } from "../lib/useGuildResources";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

type PageTab = "leaderboard" | "roles";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "leaderboard", label: "Leaderboard" },
  { id: "roles", label: "Roles de actividad" },
];

type SortTab = "messages" | "streaks";

const SORT_TABS: TabItem<SortTab>[] = [
  { id: "messages", label: "Por mensajes" },
  { id: "streaks", label: "Por rachas" },
];

function typeLabel(type: "MESSAGES" | "STREAK"): string {
  return type === "MESSAGES" ? "Mensajes" : "Racha";
}

const PODIUM_COLORS: Record<number, string> = {
  1: "#f1c40f",
  2: "#bdc3c7",
  3: "#cd7f32",
};

function rankBadge(rank: number): { label: string; color: string } | null {
  if (rank === 1) return { label: "Top 1", color: PODIUM_COLORS[1] };
  if (rank === 2) return { label: "Top 2", color: PODIUM_COLORS[2] };
  if (rank === 3) return { label: "Top 3", color: PODIUM_COLORS[3] };
  return null;
}

function downloadCsv(
  guildId: string,
  sort: SortTab,
  entries: ActivityLeaderboardDTO["items"],
): void {
  const header = ["Posicion", "Usuario ID", "Mensajes", "Racha actual", "Mejor racha"];
  const rows = entries.map((entry) => [
    String(entry.rank),
    entry.userId,
    String(entry.totalMessages),
    String(entry.currentStreak),
    String(entry.longestStreak),
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `actividad-${sort}-${guildId}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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

function ProgressChips({
  label,
  reachedLabel,
  total,
  roles,
  unit,
}: {
  label: string;
  reachedLabel: string;
  total: number;
  roles: Array<{ roleId: string; threshold: number; reached: boolean }>;
  unit: string;
}) {
  return (
    <div className="app-stack" style={{ gap: 6 }}>
      <p className="text-meta">{label}</p>
      {roles.length === 0 ? (
        <span className="chip">Sin roles configurados</span>
      ) : (
        <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
          {roles.map((role) => (
            <span
              key={role.roleId}
              className={role.reached ? "chip chip--success" : "chip"}
            >
              {role.reached
                ? reachedLabel
                : `Faltan ${Math.max(0, role.threshold - total)} ${unit}`}{" "}
              (umbral {role.threshold})
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function LeaderboardTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [sort, setSort] = useState<SortTab>("messages");
  const [data, setData] = useState<ActivityLeaderboardDTO | null>(null);
  const [profile, setProfile] = useState<ActivityProfileDTO | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [searchId, setSearchId] = useState("");

  const reload = useCallback(async () => {
    try {
      const path = sort === "streaks" ? "/activity/streaks" : "/activity";
      const result = await api.get<ActivityLeaderboardDTO>(
        `/api/guilds/${guildId}${path}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudo cargar el leaderboard",
        String((err as Error).message),
      );
    }
  }, [guildId, sort, toast]);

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

  const searchProfile = async () => {
    const userId = searchId.trim();
    if (!userId) return;
    await openProfile(userId);
  };

  return (
    <div className="app-stack">
      <Card title="Buscar usuario" subtitle="Pega un ID de Discord para ver su actividad y su progreso hacia cada rol, aunque no este en el top.">
        <div className="app-row" style={{ gap: 12 }}>
          <Input
            value={searchId}
            onChange={(event) => setSearchId(event.target.value)}
            placeholder="ID de usuario de Discord"
            style={{ maxWidth: 320 }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void searchProfile();
              }
            }}
          />
          <Button variant="ghost" onClick={() => void searchProfile()} loading={profileBusy}>
            Buscar
          </Button>
        </div>
      </Card>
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
          <div className="app-stack" style={{ marginTop: 12, gap: 8 }}>
            <ProgressChips
              label={`Roles por mensajes (${profile.totalMessages} totales)`}
              reachedLabel="Desbloqueado"
              total={profile.totalMessages}
              roles={profile.messagesRoles}
              unit="mensajes"
            />
            <ProgressChips
              label={`Roles por racha (${profile.currentStreak} dias actuales)`}
              reachedLabel="Racha activa"
              total={profile.currentStreak}
              roles={profile.streakRoles}
              unit="dias"
            />
          </div>
        </Card>
      )}
      <div className="app-row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span className="text-meta">{data?.total ?? 0} miembro(s)</span>
        <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Button
            variant="ghost"
            size="sm"
            disabled={!data || data.items.length === 0}
            onClick={() => {
              if (data) downloadCsv(guildId, sort, data.items);
            }}
          >
            Exportar CSV
          </Button>
          <Tabs
            items={SORT_TABS}
            value={sort}
            onChange={setSort}
            ariaLabel="Orden del leaderboard"
          />
        </div>
      </div>
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin actividad"
          description="Cuando el sistema este activo y la gente mande mensajes, aparecera el leaderboard."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((entry) => {
            const podium = rankBadge(entry.rank);
            return (
              <Card
                key={entry.userId}
                tight
                style={
                  podium
                    ? { borderColor: podium.color, boxShadow: `0 0 0 1px ${podium.color}` }
                    : undefined
                }
              >
                <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                  <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                    {podium ? (
                      <span
                        className="chip chip--success"
                        style={{ background: podium.color, color: "#101014", border: "none", fontWeight: 700 }}
                      >
                        {podium.label}
                      </span>
                    ) : (
                      <span className="text-meta" style={{ width: 28, textAlign: "center", fontWeight: 600 }}>
                        #{entry.rank}
                      </span>
                    )}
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
            );
          })}
        </div>
      )}
    </div>
  );
}

function RolesTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [roles, setRoles] = useState<ActivityRoleDTO[] | null>(null);
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [newRoleId, setNewRoleId] = useState("");
  const [newType, setNewType] = useState<"MESSAGES" | "STREAK">("MESSAGES");
  const [newThreshold, setNewThreshold] = useState("250");
  const { resources } = useGuildResources(guildId);

  const roleName = (roleId: string): string => {
    const role = resources?.roles.find((candidate) => candidate.id === roleId);
    if (!role) return roleId;
    return `#${role.name}${role.color ? ` (${role.color.toString(16)})` : ""}`;
  };

  const reload = useCallback(async () => {
    try {
      const [rolesResult, configResult] = await Promise.all([
        api.get<ActivityRoleDTO[]>(`/api/guilds/${guildId}/activity/roles`),
        api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`),
      ]);
      setRoles(rolesResult);
      setConfig(configResult);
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

  const saveConfig = async () => {
    if (!config) return;
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      setConfig(updated);
      toast.success("Configuracion guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const recalc = async () => {
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; reason?: string }>(
        `/api/guilds/${guildId}/activity/recalc`,
      );
      if (!result.ok) {
        toast.error("No se pudo recalcular", String(result.reason ?? "desconocido"));
        return;
      }
      toast.success("Rachas recalculadas", "Se asignaron o quitaron roles de racha segun el estado actual.");
    } catch (err) {
      toast.error("No se pudo recalcular", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const sendWeekly = async () => {
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; reason?: string; announced?: number }>(
        `/api/guilds/${guildId}/activity/weekly`,
      );
      if (!result.ok) {
        toast.error("No se pudo enviar el anuncio", String(result.reason ?? "desconocido"));
        return;
      }
      toast.success(
        "Anuncio enviado",
        result.announced && result.announced > 0
          ? `Top semanal publicado en el canal de anuncios.`
          : "El anuncio semanal esta desactivado o falta el canal de anuncios.",
      );
    } catch (err) {
      toast.error("No se pudo enviar el anuncio", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const createRole = async () => {
    const threshold = Number(newThreshold);
    if (!newRoleId) {
      toast.error("Elige un rol", "Falta seleccionar el rol de Discord.");
      return;
    }
    if (!Number.isFinite(threshold) || threshold < 1) {
      toast.error("Umbral invalido", "El umbral debe ser un numero mayor a 0.");
      return;
    }
    setBusy(true);
    try {
      await api.post<ActivityRoleDTO>(`/api/guilds/${guildId}/activity/roles`, {
        roleId: newRoleId,
        type: newType,
        threshold,
      });
      setNewRoleId("");
      setNewThreshold("250");
      await reload();
      toast.success("Rol registrado", `Ahora se asigna automaticamente al superar el umbral.`);
    } catch (err) {
      toast.error("No se pudo registrar", String((err as Error).message));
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
        title="Configuracion de actividad"
        subtitle="Activa el conteo, elige donde se anuncian los roles, cuantos mensajes cuenta como dia activo, cuantos dias de hueco tolera la racha y que canales se ignoran."
        actions={
          <div className="app-row">
            <Button variant="ghost" onClick={() => void recalc()} loading={busy}>
              Recalcular rachas
            </Button>
            <Button variant="ghost" onClick={() => void sendWeekly()} loading={busy}>
              Enviar anuncio semanal
            </Button>
            <Button variant="primary" onClick={saveConfig} loading={busy}>
              Guardar configuracion
            </Button>
          </div>
        }
      >
        {!config ? (
          <Spinner />
        ) : (
          <div className="app-grid app-grid--2">
            <Field label="Sistema activado">
              <Button
                variant={config.activityEnabled ? "primary" : "ghost"}
                onClick={() =>
                  setConfig({ ...config, activityEnabled: !config.activityEnabled })
                }
                disabled={busy}
              >
                {config.activityEnabled ? "Activado" : "Desactivado"}
              </Button>
            </Field>
            <Field
              label="Canal de anuncios de la comunidad"
              hint="Aqui caen los avisos publicos: subidas de nivel, logros, rachas, dias perfectos y roles de actividad. Elige un canal que la gente mire."
            >
              <DiscordPicker
                guildId={guildId}
                kind="channel"
                channelTypes={["text", "news"]}
                value={config.activityAnnounceChannelId ?? ""}
                onChange={(value) =>
                  setConfig({ ...config, activityAnnounceChannelId: value || null })
                }
                placeholder="Elegir canal..."
              />
            </Field>
            <Field label="Mensajes minimos por dia" hint="Minimo para que un dia cuente como activo para la racha.">
              <Input
                type="number"
                min={1}
                value={config.activityMinDailyMessages}
                onChange={(event) =>
                  setConfig({
                    ...config,
                    activityMinDailyMessages: Math.max(
                      1,
                      Number(event.target.value) || 1,
                    ),
                  })
                }
              />
            </Field>
            <Field label="Tolerancia de racha (dias)" hint="Dias de hueco permitidos sin romper la racha.">
              <Input
                type="number"
                min={0}
                value={config.activityStreakTolerance}
                onChange={(event) =>
                  setConfig({
                    ...config,
                    activityStreakTolerance: Math.max(
                      0,
                      Number(event.target.value) || 0,
                    ),
                  })
                }
              />
            </Field>
            <Field label="Canales ignorados" hint="Los mensajes de estos canales no cuentan para actividad.">
              <DiscordPicker
                guildId={guildId}
                kind="channel"
                channelTypes={["text", "news"]}
                multiple
                value={config.activityIgnoreChannels ?? []}
                onChange={(value) =>
                  setConfig({
                    ...config,
                    activityIgnoreChannels: value.length > 0 ? value : null,
                  })
                }
                placeholder="Elegir canales..."
              />
            </Field>
            <Field label="Anuncio semanal del top" hint="Cada lunes el bot publica el top 5 de mensajes y de rachas en el canal de anuncios. Puedes apagarlo cuando quieras.">
              <Button
                variant={config.activityWeeklyEnabled ? "primary" : "ghost"}
                onClick={() =>
                  setConfig({
                    ...config,
                    activityWeeklyEnabled: !config.activityWeeklyEnabled,
                  })
                }
                disabled={busy}
              >
                {config.activityWeeklyEnabled ? "Activado" : "Desactivado"}
              </Button>
            </Field>
          </div>
        )}
      </Card>

      <Card
        title="Agregar rol propio"
        subtitle="Registra un rol que ya exista en tu servidor para que se asigne por mensajes totales o por dias de racha. El setup crea los roles por defecto, pero aqui usas los tuyos."
        actions={
          <Button variant="primary" onClick={() => void createRole()} loading={busy}>
            Agregar rol
          </Button>
        }
      >
        <div className="app-grid app-grid--3">
          <Field label="Rol de Discord">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={newRoleId}
              onChange={setNewRoleId}
              placeholder="Elegir rol..."
            />
          </Field>
          <Field label="Tipo">
            <div className="app-row">
              <Button
                variant={newType === "MESSAGES" ? "primary" : "ghost"}
                onClick={() => setNewType("MESSAGES")}
                disabled={busy}
              >
                Mensajes
              </Button>
              <Button
                variant={newType === "STREAK" ? "primary" : "ghost"}
                onClick={() => setNewType("STREAK")}
                disabled={busy}
              >
                Racha
              </Button>
            </div>
          </Field>
          <Field label="Umbral" hint={newType === "MESSAGES" ? "Total de mensajes" : "Dias de racha"}>
            <Input
              type="number"
              min={1}
              value={newThreshold}
              onChange={(event) => setNewThreshold(event.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Setup de roles por defecto"
        subtitle="Crea en Discord los roles Nivel Junior/Mid/Senior/Legend por mensajes y Racha 3/7/14/30 dias, los registra en la config y asigna los ya alcanzados."
        actions={
          <Button variant="ghost" onClick={runSetup} loading={busy}>
            Setup roles de actividad
          </Button>
        }
      />
      {!roles ? (
        <Spinner />
      ) : roles.length === 0 ? (
        <EmptyState
          title="Sin roles configurados"
          description="Ejecuta el setup para crear los roles por defecto o agrega tus propios roles con el formulario de arriba."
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
