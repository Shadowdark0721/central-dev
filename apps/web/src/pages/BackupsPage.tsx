import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { BACKUP_COMPONENTS } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { Modal } from "../components/Modal";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

interface BackupAssetRow {
  kind: string;
  name: string;
  sizeBytes: number;
}

interface BackupRow {
  id: string;
  guildId: string;
  label: string | null;
  components: string[];
  includeMessages: boolean;
  iconContentType: string | null;
  sizeBytes: number;
  createdAt: string;
  assets: BackupAssetRow[];
}

interface BackupScheduleRow {
  id: string;
  guildId: string;
  cron: string;
  components: string[] | null;
  keepLast: number;
  lastRunAt: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

const COMPONENT_LABEL = new Map(
  BACKUP_COMPONENTS.map((item) => [item.id, item.label]),
);

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDate(value: string | null): string {
  if (!value) return "Nunca";
  return new Date(value).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function pad2(value: number | string): string {
  return String(value).padStart(2, "0");
}

type ScheduleFreq = "daily" | "weekdays" | "weekly";

const WEEKDAY_OPTIONS = [
  { value: "0", label: "Domingo" },
  { value: "1", label: "Lunes" },
  { value: "2", label: "Martes" },
  { value: "3", label: "Miercoles" },
  { value: "4", label: "Jueves" },
  { value: "5", label: "Viernes" },
  { value: "6", label: "Sabado" },
] as const;

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${pad2(hour)}:00`,
}));

function buildCron(freq: ScheduleFreq, hour: string, weekday: string): string {
  const h = Number(hour);
  const safeHour = Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 6;
  if (freq === "weekdays") return `0 ${safeHour} * * 1-5`;
  if (freq === "weekly") return `0 ${safeHour} * * ${weekday}`;
  return `0 ${safeHour} * * *`;
}

function describeCron(cron: string): string {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return "Horario personalizado";
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  if (
    dayOfMonth === "*" &&
    month === "*" &&
    dayOfWeek === "*" &&
    /^\d+$/.test(minute) &&
    /^\d+$/.test(hour)
  ) {
    return `Todos los dias a las ${pad2(hour)}:${pad2(minute)}`;
  }
  if (
    dayOfMonth === "*" &&
    month === "*" &&
    dayOfWeek === "1-5" &&
    /^\d+$/.test(minute) &&
    /^\d+$/.test(hour)
  ) {
    return `Lunes a viernes a las ${pad2(hour)}:${pad2(minute)}`;
  }
  if (
    dayOfMonth === "*" &&
    month === "*" &&
    /^\d+$/.test(dayOfWeek) &&
    /^\d+$/.test(minute) &&
    /^\d+$/.test(hour)
  ) {
    const day =
      WEEKDAY_OPTIONS.find((item) => item.value === dayOfWeek)?.label.toLowerCase() ??
      `dia ${dayOfWeek}`;
    return `Cada ${day} a las ${pad2(hour)}:${pad2(minute)}`;
  }
  return "Horario personalizado";
}

function ComponentToggles({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="check-toggle-grid">
      {BACKUP_COMPONENTS.map((item) => {
        const active = selected.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            className={`check-toggle${active ? " check-toggle--on" : ""}`}
            aria-pressed={active}
            onClick={() => onToggle(item.id)}
          >
            <span className="check-toggle__mark" aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ComponentChips({ components }: { components: string[] | null }) {
  if (!components || components.length === 0) {
    return <span className="text-body" style={{ fontSize: 12 }}>Sin componentes</span>;
  }
  return (
    <div className="app-row" style={{ gap: 6, flexWrap: "wrap" }}>
      {components.map((id) => (
        <span key={id} className="chip">
          {COMPONENT_LABEL.get(id) ?? id}
        </span>
      ))}
    </div>
  );
}

export function BackupsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [items, setItems] = useState<BackupRow[] | null>(null);
  const [schedules, setSchedules] = useState<BackupScheduleRow[] | null>(null);
  const [selected, setSelected] = useState<string[]>([
    "roles",
    "channels",
    "perms",
    "config",
  ]);
  const [label, setLabel] = useState("");
  const [includeMessages, setIncludeMessages] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [cloneTarget, setCloneTarget] = useState<BackupRow | null>(null);
  const [cloneGuildId, setCloneGuildId] = useState("");
  const [cloning, setCloning] = useState(false);
  const [scheduleFreq, setScheduleFreq] = useState<ScheduleFreq>("daily");
  const [scheduleHour, setScheduleHour] = useState("6");
  const [scheduleWeekday, setScheduleWeekday] = useState("1");
  const [keepLast, setKeepLast] = useState("5");
  const [scheduleComponents, setScheduleComponents] = useState<string[]>([
    "roles",
    "channels",
    "perms",
    "config",
  ]);
  const [creatingSchedule, setCreatingSchedule] = useState(false);

  const load = useCallback(async () => {
    try {
      const [backupData, scheduleData] = await Promise.all([
        api.get<{ items: BackupRow[] }>(`/api/guilds/${guildId}/backups`),
        api.get<{ items: BackupScheduleRow[] }>(
          `/api/guilds/${guildId}/backups/schedules`,
        ),
      ]);
      setItems(backupData.items);
      setSchedules(scheduleData.items);
    } catch {
      setItems([]);
      setSchedules([]);
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (id: string, list: string[], setList: (next: string[]) => void) => {
    setList(
      list.includes(id) ? list.filter((value) => value !== id) : [...list, id],
    );
  };

  const create = async () => {
    setCreating(true);
    try {
      await api.post(`/api/guilds/${guildId}/backups`, {
        components: selected,
        label: label.trim() || undefined,
        includeMessages,
      });
      toast.success("Backup creado.");
      setLabel("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear el backup.");
    } finally {
      setCreating(false);
    }
  };

  const restore = async (id: string) => {
    setActionId(id);
    try {
      await api.post(`/api/guilds/${guildId}/backups/${id}/restore`);
      toast.success("Restauracion iniciada: roles, canales y assets recreados.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo restaurar.");
    } finally {
      setActionId(null);
    }
  };

  const remove = async (id: string) => {
    setActionId(id);
    try {
      await api.del(`/api/guilds/${guildId}/backups/${id}`);
      toast.success("Backup eliminado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
    } finally {
      setActionId(null);
    }
  };

  const clone = async () => {
    if (!cloneTarget) return;
    setCloning(true);
    try {
      await api.post(`/api/guilds/${guildId}/backups/${cloneTarget.id}/clone`, {
        targetGuildId: cloneGuildId,
      });
      toast.success("Clonado aplicado en el servidor destino.");
      setCloneTarget(null);
      setCloneGuildId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo clonar.");
    } finally {
      setCloning(false);
    }
  };

  const createSchedule = async () => {
    setCreatingSchedule(true);
    try {
      await api.post(`/api/guilds/${guildId}/backups/schedules`, {
        cron: buildCron(scheduleFreq, scheduleHour, scheduleWeekday),
        components: scheduleComponents,
        keepLast: Number(keepLast) || 5,
      });
      toast.success("Schedule creado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear el schedule.");
    } finally {
      setCreatingSchedule(false);
    }
  };

  const runSchedule = async (id: string) => {
    setActionId(id);
    try {
      await api.post(`/api/guilds/${guildId}/backups/schedules/${id}/run`);
      toast.success("Backup automatico ejecutado ahora.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo ejecutar.");
    } finally {
      setActionId(null);
    }
  };

  const removeSchedule = async (id: string) => {
    setActionId(id);
    try {
      await api.del(`/api/guilds/${guildId}/backups/schedules/${id}`);
      toast.success("Schedule eliminado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
    } finally {
      setActionId(null);
    }
  };

  if (items === null || schedules === null) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 320 }}>
        <Spinner />
      </div>
    );
  }

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Card
        title="Crear backup"
        subtitle="Snapshot completo del servidor: estructura, assets y opcionalmente el historial de mensajes."
      >
        <Field label="Componentes" hint="Los mensajes se capturan solo si incluis canales o foros.">
          <ComponentToggles
            selected={selected}
            onToggle={(id) => toggle(id, selected, setSelected)}
          />
        </Field>
        <div className="app-stack" style={{ gap: 14 }}>
          <Field label="Etiqueta">
            <Input
              placeholder="Ej: Antes del evento"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </Field>
          <Field label="Historial de mensajes">
            <button
              type="button"
              className={`check-toggle check-toggle--block${includeMessages ? " check-toggle--on" : ""}`}
              aria-pressed={includeMessages}
              onClick={() => setIncludeMessages((current) => !current)}
            >
              <span className="check-toggle__mark" aria-hidden="true" />
              <span>Incluir mensajes de canales y posts de foros (webhooks)</span>
            </button>
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Button
            variant="primary"
            loading={creating}
            disabled={selected.length === 0}
            onClick={() => void create()}
          >
            Crear backup
          </Button>
        </div>
      </Card>

      <Card
        title="Historial"
        subtitle="Restaurar recrea roles, canales y assets; los mensajes se reponen via webhooks."
      >
        {items.length === 0 ? (
          <EmptyState
            title="Sin backups todavia"
            description="Crea el primero con el formulario de arriba."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((row) => (
              <div key={row.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {row.label ?? "Sin etiqueta"}
                    </span>
                    {row.includeMessages && (
                      <span className="chip chip--accent">Con mensajes</span>
                    )}
                  </div>
                  <div className="app-stack" style={{ gap: 6 }}>
                    <div className="text-body" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {formatDate(row.createdAt)} · {formatBytes(row.sizeBytes)}
                      {row.assets.length > 0 ? ` · ${row.assets.length} assets` : ""}
                    </div>
                    <ComponentChips components={row.components} />
                  </div>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button
                    size="sm"
                    loading={actionId === row.id}
                    onClick={() => void restore(row.id)}
                  >
                    Restaurar
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setCloneTarget(row);
                      setCloneGuildId("");
                    }}
                  >
                    Clonar
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={actionId === row.id}
                    onClick={() => void remove(row.id)}
                  >
                    Borrar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Backups automaticos"
        subtitle="Elegi cada cuanto se hace una copia y cuantas se conservan antes de borrar las viejas."
      >
        <div className="app-stack" style={{ gap: 14 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 16,
              alignItems: "start",
            }}
          >
            <Field label="Frecuencia" required>
              <Select
                className="select"
                value={scheduleFreq}
                onChange={(event) =>
                  setScheduleFreq(event.target.value as ScheduleFreq)
                }
                aria-label="Frecuencia del backup"
              >
                <option value="daily">Todos los dias</option>
                <option value="weekdays">Lunes a viernes</option>
                <option value="weekly">Un dia de la semana</option>
              </Select>
            </Field>
            {scheduleFreq === "weekly" && (
              <Field label="Dia">
                <Select
                  className="select"
                  value={scheduleWeekday}
                  onChange={(event) => setScheduleWeekday(event.target.value)}
                  aria-label="Dia de la semana"
                >
                  {WEEKDAY_OPTIONS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Hora" required hint="Hora del servidor (UTC del bot).">
              <Select
                className="select"
                value={scheduleHour}
                onChange={(event) => setScheduleHour(event.target.value)}
                aria-label="Hora del backup"
              >
                {HOUR_OPTIONS.map((hour) => (
                  <option key={hour.value} value={hour.value}>
                    {hour.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Conservar ultimas copias"
              hint="Al superar este numero se borran las mas viejas."
            >
              <Input
                type="number"
                min={1}
                max={30}
                value={keepLast}
                onChange={(event) => setKeepLast(event.target.value)}
              />
            </Field>
          </div>
          <p className="text-body" style={{ margin: 0, fontSize: 13 }}>
            Se ejecutara:{" "}
            <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
              {describeCron(
                buildCron(scheduleFreq, scheduleHour, scheduleWeekday),
              )}
            </strong>
          </p>
          <Field label="Componentes">
            <ComponentToggles
              selected={scheduleComponents}
              onToggle={(id) =>
                toggle(id, scheduleComponents, setScheduleComponents)
              }
            />
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Button
            variant="primary"
            loading={creatingSchedule}
            disabled={scheduleComponents.length === 0}
            onClick={() => void createSchedule()}
          >
            Crear schedule
          </Button>
        </div>
        {schedules.length > 0 && (
          <div className="app-stack" style={{ gap: 10, marginTop: 16 }}>
            {schedules.map((schedule) => (
              <div key={schedule.id} className="card-row">
                <div className="app-stack" style={{ gap: 8, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {describeCron(schedule.cron)}
                    </span>
                    <span
                      className={`chip ${schedule.enabled ? "chip--success" : "chip--danger"}`}
                    >
                      {schedule.enabled ? "Activo" : "Apagado"}
                    </span>
                  </div>
                  <ComponentChips components={schedule.components} />
                  <div className="text-body" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Conserva las ultimas {schedule.keepLast} · Ultima ejecucion:{" "}
                    {formatDate(schedule.lastRunAt)}
                  </div>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button
                    size="sm"
                    loading={actionId === schedule.id}
                    onClick={() => void runSchedule(schedule.id)}
                  >
                    Ejecutar
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={actionId === schedule.id}
                    onClick={() => void removeSchedule(schedule.id)}
                  >
                    Borrar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={cloneTarget !== null}
        onClose={() => setCloneTarget(null)}
        title={`Clonar ${cloneTarget?.label ?? "backup"} a otro servidor`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloneTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={cloning}
              disabled={!/^\d{17,20}$/.test(cloneGuildId)}
              onClick={() => void clone()}
            >
              Clonar
            </Button>
          </>
        }
      >
        <div className="app-stack" style={{ gap: 12 }}>
          <p className="text-body">
            Aplica roles, canales, foros, emojis, stickers, config y mensajes en el
            servidor destino. El bot debe estar en ese servidor con permisos de
            administracion.
          </p>
          <Field label="ID del servidor destino" required>
            <Input
              placeholder="123456789012345678"
              value={cloneGuildId}
              onChange={(event) => setCloneGuildId(event.target.value)}
              className="text-mono"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
