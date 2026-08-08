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

function componentLabels(components: string[] | null): string {
  if (!components || components.length === 0) return "Vacio";
  return components.map((id) => COMPONENT_LABEL.get(id) ?? id).join(", ");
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
  const [cron, setCron] = useState("0 6 * * *");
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
        cron: cron.trim(),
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
          <div
            className="grid"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 8 }}
          >
            {BACKUP_COMPONENTS.map((item) => (
              <label key={item.id} className="check-row">
                <input
                  type="checkbox"
                  checked={selected.includes(item.id)}
                  onChange={() => toggle(item.id, selected, setSelected)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </Field>
        <div className="grid" style={{ gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          <Field label="Etiqueta">
            <Input
              placeholder="Ej: Antes del evento"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </Field>
          <Field label="Historial de mensajes">
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeMessages}
                onChange={(event) => setIncludeMessages(event.target.checked)}
              />
              <span>Incluir mensajes de canales y posts de foros (webhooks)</span>
            </label>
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
                  <div className="text-meta">
                    {formatDate(row.createdAt)} · {formatBytes(row.sizeBytes)} ·{" "}
                    {componentLabels(row.components)}
                    {row.assets.length > 0
                      ? ` · ${row.assets.length} assets`
                      : ""}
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
        subtitle="Un cron define cada cuanto se hace una copia. La rotacion decide cuantas copias se conservan antes de borrar las viejas."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          <Field label="Cron" required hint="Ej: 0 6 * * * = todos los dias a las 06:00">
            <Input
              value={cron}
              onChange={(event) => setCron(event.target.value)}
              className="text-mono"
            />
          </Field>
          <Field
            label="Conservar ultimas copias"
            hint="Cada ejecucion crea una copia nueva. Con 5, las copias mas viejas se borran solas hasta quedar solo las ultimas 5."
          >
            <Input
              type="number"
              min={1}
              max={30}
              value={keepLast}
              onChange={(event) => setKeepLast(event.target.value)}
            />
          </Field>
          <Field label="Componentes">
            <div className="app-stack" style={{ gap: 4 }}>
              {BACKUP_COMPONENTS.map((item) => (
                <label key={item.id} className="check-row">
                  <input
                    type="checkbox"
                    checked={scheduleComponents.includes(item.id)}
                    onChange={() =>
                      toggle(item.id, scheduleComponents, setScheduleComponents)
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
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
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8 }}>
                    <span className="card-title text-mono" style={{ fontSize: 14 }}>
                      {schedule.cron}
                    </span>
                    <span
                      className={`chip ${schedule.enabled ? "chip--success" : "chip--danger"}`}
                    >
                      {schedule.enabled ? "Activo" : "Apagado"}
                    </span>
                  </div>
                  <div className="text-meta">
                    {componentLabels(schedule.components)} · conserva las ultimas {schedule.keepLast} · Ultima
                    ejecucion: {formatDate(schedule.lastRunAt)}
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
