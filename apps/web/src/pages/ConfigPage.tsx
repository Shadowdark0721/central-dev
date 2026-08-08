import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  ReasonDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input, TextArea } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordPicker } from "../components/DiscordPicker";
import { useToast } from "../lib/toast";

type Tab = "general" | "reasons" | "comunidad";

const TABS: TabItem<Tab>[] = [
  { id: "general", label: "General" },
  { id: "reasons", label: "Razones de tickets" },
  { id: "comunidad", label: "Comunidad" },
];

export function ConfigPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<Tab>("general");
  const [loaded, setLoaded] = useState(false);

  if (!loaded) {
    return <LoadedGate guildId={guildId ?? ""} onReady={() => setLoaded(true)} />;
  }

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Configuracion</p>
        <h1 className="text-h1">Ajustes del servidor</h1>
        <p className="text-body">
          Ajustes generales y razones del panel de tickets.
        </p>
      </header>
      <Tabs items={TABS} value={tab} onChange={setTab} ariaLabel="Secciones de configuracion" />
      <div>
        {tab === "general" && <GeneralTab guildId={guildId ?? ""} />}
        {tab === "reasons" && <ReasonsTab guildId={guildId ?? ""} />}
        {tab === "comunidad" && <ComunidadTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function LoadedGate({
  guildId,
  onReady,
}: {
  guildId: string;
  onReady: () => void;
}) {
  useEffect(() => {
    if (!guildId) return;
    void api
      .get<GuildConfigDTO>(`/api/guilds/${guildId}/config`)
      .catch(() => undefined)
      .finally(onReady);
  }, [guildId, onReady]);
  return <Spinner />;
}

function GeneralTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api
      .get<GuildConfigDTO>(`/api/guilds/${guildId}/config`)
      .then(setConfig)
      .catch((err) =>
        toast.error("No se pudo cargar la configuracion", String((err as Error).message)),
      );
  }, [guildId, toast]);

  if (!config) {
    return <Spinner />;
  }

  const save = async () => {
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

  const syncPanel = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonCount?: number;
        action?: string;
      }>(`/api/guilds/${guildId}/panel/sync`);
      if (result.ok) {
        toast.success(
          "Panel actualizado",
          `Servidor ${guildId}. Razones en el mensaje: ${result.reasonCount ?? "?"}.`,
        );
      } else {
        toast.error(
          "No se pudo actualizar el panel",
          String(result.reason ?? "desconocido"),
        );
      }
    } catch (err) {
      toast.error(
        "No se pudo actualizar el panel",
        String((err as Error).message),
      );
    } finally {
      setBusy(false);
    }
  };

  const republishPanel = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonCount?: number;
        messageId?: string;
      }>(`/api/guilds/${guildId}/panel/republish`);
      if (result.ok) {
        toast.success(
          "Mensaje del panel republicado",
          `Servidor ${guildId}. Nuevo mensaje con ${result.reasonCount ?? "?"} razones. No se tocaron canales ni categorias.`,
        );
      } else {
        toast.error(
          "No se pudo republicar",
          String(result.reason ?? "desconocido"),
        );
      }
    } catch (err) {
      toast.error("No se pudo republicar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const applyPermissions = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        panelUpdated?: boolean;
        transcriptUpdated?: boolean;
        logsUpdated?: boolean;
        ticketsFixed?: number;
      }>(`/api/guilds/${guildId}/permissions/apply`);
      if (!result.ok) {
        toast.error("No se pudieron aplicar permisos", String(result.reason ?? "desconocido"));
        return;
      }
      toast.success(
        "Permisos aplicados",
        `Panel: ${result.panelUpdated ? "ok" : "sin canal"}, transcripciones: ${result.transcriptUpdated ? "ok" : "sin canal"}, logs: ${result.logsUpdated ? "ok" : "sin canal"}, tickets: ${result.ticketsFixed ?? 0}.`,
      );
    } catch (err) {
      toast.error("No se pudieron aplicar permisos", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const captureChannelStyle = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        style?: {
          categoryName: string;
          panelName: string;
          transcriptName: string;
          ticketNameTemplate: string | null;
          suggestionPanelName?: string;
          suggestionName?: string;
          logsName?: string;
          activityAnnounceName?: string;
          capturedAt: string;
        };
      }>(`/api/guilds/${guildId}/channels/capture-style`);
      if (!result.ok) {
        toast.error("No se pudo guardar el estilo", String(result.reason ?? "desconocido"));
        return;
      }
      const updated = await api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`);
      setConfig(updated);
      toast.success(
        "Estilo de canales guardado",
        `Panel: #${result.style?.panelName ?? "?"}, transcripciones: #${result.style?.transcriptName ?? "?"}${result.style?.ticketNameTemplate ? `, tickets: ${result.style.ticketNameTemplate}` : " (abre un ticket y vuelve a capturar para el template)"}${result.style?.suggestionPanelName ? `, sugerencias: #${result.style.suggestionPanelName}` : ""}${result.style?.suggestionName ? ` / #${result.style.suggestionName}` : ""}${result.style?.logsName ? `, logs: #${result.style.logsName}` : ""}${result.style?.activityAnnounceName ? `, actividad: #${result.style.activityAnnounceName}` : ""}.`,
      );
    } catch (err) {
      toast.error("No se pudo guardar el estilo", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const describeChannelAction = (action?: string) => {
    if (action === "created") return "creado";
    if (action === "moved") return "movido a TICKETS";
    if (action === "kept") return "ya en TICKETS";
    return "listo";
  };

  const runSetup = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonsSeeded?: number;
        panelChannelId?: string;
        transcriptChannelId?: string;
        logsChannelId?: string;
        categoryAction?: string;
        panelAction?: string;
        transcriptAction?: string;
        logsAction?: string;
      }>(`/api/guilds/${guildId}/setup`);
      if (!result.ok) {
        toast.error("No se pudo configurar", String(result.reason ?? "desconocido"));
        return;
      }
      const updated = await api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`);
      setConfig(updated);
      toast.success(
        "Setup listo",
        `Categoria ${result.categoryAction === "created" ? "creada" : "reusada"}; panel ${describeChannelAction(result.panelAction)}; transcripciones ${describeChannelAction(result.transcriptAction)}; logs ${describeChannelAction(result.logsAction)}.`,
      );
    } catch (err) {
      toast.error("No se pudo configurar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="General"
      subtitle="Edita canales en Discord (nombres, emojis, permisos), luego Guarda estilo. Setup y tickets nuevos usan esa plantilla."
    >
      <div className="app-grid app-grid--2">
        <Field label="Canal del panel" hint="Todos pueden verlo; nadie escribe salvo el bot.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.panelChannelId ?? ""}
            onChange={(value) => setConfig({ ...config, panelChannelId: value || null })}
            placeholder="Elegir canal..."
          />
        </Field>
        <Field label="Categoria de tickets" hint="Debe ser una categoria existente. Si no existe, re-ejecuta el setup.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["category"]}
            value={config.ticketCategoryId ?? ""}
            onChange={(value) => setConfig({ ...config, ticketCategoryId: value || null })}
            placeholder="Elegir categoria..."
          />
        </Field>
        <Field label="Canal de transcripciones" hint="Solo roles staff/admin/cerrar pueden verlo.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.transcriptChannelId ?? ""}
            onChange={(value) => setConfig({ ...config, transcriptChannelId: value || null })}
            placeholder="Elegir canal..."
          />
        </Field>
        <Field label="Roles admin" hint="Control total: atender, cerrar y reabrir. Tambien ven tickets y transcripciones.">
          <DiscordPicker
            guildId={guildId}
            kind="role"
            multiple
            value={config.adminRoleIds}
            onChange={(value) => setConfig({ ...config, adminRoleIds: value })}
            placeholder="Elegir roles..."
          />
        </Field>
        <Field label="Roles que atienden" hint="Unicos que ven y escriben en tickets (ademas del opener). Se les notifica al abrir.">
          <DiscordPicker
            guildId={guildId}
            kind="role"
            multiple
            value={config.staffRoleIds ?? []}
            onChange={(value) => setConfig({ ...config, staffRoleIds: value })}
            placeholder="Elegir roles..."
          />
        </Field>
        <Field label="Roles que cierran" hint="Unicos que pueden cerrar tickets (ademas de admin). El opener ya no puede cerrar.">
          <DiscordPicker
            guildId={guildId}
            kind="role"
            multiple
            value={config.closeRoleIds ?? []}
            onChange={(value) => setConfig({ ...config, closeRoleIds: value })}
            placeholder="Elegir roles..."
          />
        </Field>
      </div>
      <Field label="Mensaje de bienvenida del ticket">
        <TextArea
          value={config.welcomeMessage ?? ""}
          onChange={(event) =>
            setConfig({ ...config, welcomeMessage: event.target.value || null })
          }
        />
      </Field>
      <Field label="Mensaje de cierre del ticket">
        <TextArea
          value={config.closeMessage ?? ""}
          onChange={(event) =>
            setConfig({ ...config, closeMessage: event.target.value || null })
          }
        />
      </Field>
      {config.channelStyle ? (
        <p className="text-meta">
          Estilo capturado: #{config.channelStyle.panelName} / #
          {config.channelStyle.transcriptName} / {config.channelStyle.categoryName}
          {config.channelStyle.ticketNameTemplate
            ? ` / tickets ${config.channelStyle.ticketNameTemplate}`
            : ""}
          {config.channelStyle.suggestionPanelName
            ? ` / sugerencias #${config.channelStyle.suggestionPanelName}`
            : ""}
          {config.channelStyle.logsName
            ? ` / logs #${config.channelStyle.logsName}`
            : ""}
          {config.channelStyle.activityAnnounceName
            ? ` / actividad #${config.channelStyle.activityAnnounceName}`
            : ""}{" "}
          ({new Date(config.channelStyle.capturedAt).toLocaleString()})
        </p>
      ) : (
        <p className="text-meta">
          Sin estilo guardado. Edita los canales en Discord y pulsa Guardar estilo de canales.
        </p>
      )}
      <div className="app-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={syncPanel} loading={busy}>
          Actualizar panel
        </Button>
        <Button variant="ghost" onClick={republishPanel} loading={busy}>
          Republicar mensaje
        </Button>
        <Button variant="ghost" onClick={applyPermissions} loading={busy}>
          Aplicar permisos
        </Button>
        <Button variant="ghost" onClick={captureChannelStyle} loading={busy}>
          Guardar estilo de canales
        </Button>
        <Button onClick={runSetup} loading={busy}>
          Ejecutar setup
        </Button>
        <Button variant="primary" onClick={save} loading={busy}>
          Guardar
        </Button>
      </div>
    </Card>
  );
}

function ReasonsTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [reasons, setReasons] = useState<ReasonDTO[] | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    try {
      const data = await api.get<ReasonDTO[]>(`/api/guilds/${guildId}/reasons`);
      setReasons(data);
    } catch (err) {
      toast.error("No se pudieron cargar las razones", String((err as Error).message));
    }
  };

  const pushPanelToDiscord = async (quiet = false) => {
    const result = await api.post<{
      ok: boolean;
      reason?: string;
      reasonCount?: number;
    }>(`/api/guilds/${guildId}/panel/sync`);
    if (!result.ok) {
      throw new Error(result.reason ?? "No se pudo actualizar el panel");
    }
    if (!quiet) {
      toast.success(
        "Panel actualizado en Discord",
        `Servidor actual: ${guildId}. Razones: ${result.reasonCount ?? "?"}.`,
      );
    }
    return result;
  };

  const syncPanelFromReasons = async () => {
    setBusy(true);
    try {
      await pushPanelToDiscord(false);
    } catch (err) {
      toast.error(
        "No se pudo actualizar Discord",
        String((err as Error).message),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [guildId]);

  if (!reasons) {
    return <Spinner />;
  }

  const patch = async (id: string, body: Partial<ReasonDTO>) => {
    setBusy(true);
    try {
      await api.put(`/api/guilds/${guildId}/reasons/${id}`, body);
      await reload();
      await pushPanelToDiscord(true);
      toast.success("Razon actualizada y panel sincronizado");
    } catch (err) {
      toast.error("No se pudo actualizar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/reasons`, {
        label: "Nueva razon",
        sortOrder: reasons.length,
      });
      await reload();
      await pushPanelToDiscord(true);
      toast.success("Razon creada y panel sincronizado");
    } catch (err) {
      toast.error("No se pudo crear", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/reasons/${id}`);
      await reload();
      await pushPanelToDiscord(true);
      toast.success("Razon eliminada y panel sincronizado");
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= reasons.length) return;
    setBusy(true);
    const next = [...reasons];
    const current = next[index]!;
    const swapped = next[target]!;
    next[index] = { ...swapped, sortOrder: current.sortOrder };
    next[target] = { ...current, sortOrder: swapped.sortOrder };
    try {
      await Promise.all([
        api.put(`/api/guilds/${guildId}/reasons/${next[index]!.id}`, {
          sortOrder: next[index]!.sortOrder,
        }),
        api.put(`/api/guilds/${guildId}/reasons/${next[target]!.id}`, {
          sortOrder: next[target]!.sortOrder,
        }),
      ]);
      await reload();
      await pushPanelToDiscord(true);
      toast.success("Orden actualizado y panel sincronizado");
    } catch (err) {
      toast.error("No se pudo reordenar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Razones del panel de tickets"
      subtitle={`Cambios se aplican al servidor seleccionado (${guildId}) y actualizan su panel en Discord.`}
      actions={
        <div className="app-row">
          <Button
            variant="ghost"
            onClick={() => void syncPanelFromReasons()}
            loading={busy}
          >
            Aplicar al Discord de este servidor
          </Button>
          <Button variant="primary" onClick={create} loading={busy}>
            Agregar razon
          </Button>
        </div>
      }
    >
      <div className="app-stack">
        {reasons.map((reason, index) => (
          <Card key={reason.id} tight glass={false}>
            <div className="app-row" style={{ justifyContent: "space-between" }}>
              <div className="app-row">
                <span style={{ fontSize: 18 }}>{reason.emoji ?? "•"}</span>
                <span className="card-title" style={{ fontSize: 14 }}>
                  {reason.label}
                </span>
                <span
                  className={reason.enabled ? "chip chip--success" : "chip"}
                >
                  {reason.enabled ? "Habilitada" : "Deshabilitada"}
                </span>
                {reason.isApplication ? (
                  <span className="chip chip--success">Postulacion</span>
                ) : null}
              </div>
              <div className="app-row">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void move(index, -1)}
                  disabled={busy || index === 0}
                >
                  Arriba
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void move(index, 1)}
                  disabled={busy || index === reasons.length - 1}
                >
                  Abajo
                </Button>
              </div>
            </div>
            <div className="app-grid app-grid--2">
              <Field label="Etiqueta">
                <Input
                  value={reason.label}
                  onChange={(event) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id ? { ...item, label: event.target.value } : item,
                      ),
                    )
                  }
                />
              </Field>
              <Field label="Emoji">
                <Input
                  value={reason.emoji ?? ""}
                  onChange={(event) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id
                          ? { ...item, emoji: event.target.value || null }
                          : item,
                      ),
                    )
                  }
                />
              </Field>
              <Field label="Rol a llamar">
                <DiscordPicker
                  guildId={guildId}
                  kind="role"
                  value={reason.roleId ?? ""}
                  onChange={(value) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id ? { ...item, roleId: value || null } : item,
                      ),
                    )
                  }
                  placeholder="Elegir rol..."
                />
              </Field>
              <Field label="Categoria de tickets">
                <DiscordPicker
                  guildId={guildId}
                  kind="channel"
                  channelTypes={["category"]}
                  value={reason.categoryId ?? ""}
                  onChange={(value) =>
                    setReasons(
                      reasons.map((item) =>
                        item.id === reason.id
                          ? { ...item, categoryId: value || null }
                          : item,
                      ),
                    )
                  }
                  placeholder="Elegir categoria..."
                />
              </Field>
            </div>
            <Field label="Descripcion">
              <TextArea
                value={reason.description ?? ""}
                onChange={(event) =>
                  setReasons(
                    reasons.map((item) =>
                      item.id === reason.id
                        ? { ...item, description: event.target.value || null }
                        : item,
                    ),
                  )
                }
              />
            </Field>
            <div className="app-row" style={{ justifyContent: "flex-end" }}>
              <Button
                variant="ghost"
                onClick={() =>
                  void patch(reason.id, { isApplication: !reason.isApplication })
                }
                disabled={busy}
              >
                {reason.isApplication
                  ? "Quitar postulacion"
                  : "Marcar como postulacion"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => void patch(reason.id, { enabled: !reason.enabled })}
                disabled={busy}
              >
                {reason.enabled ? "Deshabilitar" : "Habilitar"}
              </Button>
              <Button
                variant="danger"
                onClick={() => void remove(reason.id)}
                disabled={busy}
              >
                Eliminar
              </Button>
              <Button
                variant="primary"
                onClick={() => void patch(reason.id, reason)}
                loading={busy}
              >
                Guardar
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </Card>
  );
}

function ComunidadTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api
      .get<GuildConfigDTO>(`/api/guilds/${guildId}/config`)
      .then(setConfig)
      .catch((err) =>
        toast.error(
          "No se pudo cargar la configuracion",
          String((err as Error).message),
        ),
      );
  }, [guildId, toast]);

  if (!config) {
    return <Spinner />;
  }

  const save = async () => {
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

  const templatePlaceholders = ["{user}", "{userMention}", "{server}", "{memberCount}"];

  return (
    <div className="app-stack">
      <Card
        title="Bienvenida y despedida"
        subtitle={`Mensajes cuando alguien entra o sale del servidor. Placeholders: ${templatePlaceholders.join(" ")}.`}
        actions={
          <Button variant="primary" onClick={save} loading={busy}>
            Guardar configuracion
          </Button>
        }
      >
        <div className="app-grid app-grid--2">
          <Field label="Bienvenida activada">
            <Button
              variant={config.welcomeEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({ ...config, welcomeEnabled: !config.welcomeEnabled })
              }
              disabled={busy}
            >
              {config.welcomeEnabled ? "Activada" : "Desactivada"}
            </Button>
          </Field>
          <Field label="Canal de bienvenida">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.welcomeChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, welcomeChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
          <Field label="Mensaje de despedida activado">
            <Button
              variant={config.goodbyeEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({ ...config, goodbyeEnabled: !config.goodbyeEnabled })
              }
              disabled={busy}
            >
              {config.goodbyeEnabled ? "Activado" : "Desactivado"}
            </Button>
          </Field>
          <Field label="Canal de despedida">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.goodbyeChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, goodbyeChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
        </div>
        <Field label="Mensaje de bienvenida del servidor" hint="Solo se usa para quien entra al servidor. El del ticket se configura en General.">
          <TextArea
            value={config.welcomeServerMessage ?? ""}
            onChange={(event) =>
              setConfig({
                ...config,
                welcomeServerMessage: event.target.value || null,
              })
            }
          />
        </Field>
        <Field label="Mensaje de despedida">
          <TextArea
            value={config.goodbyeMessage ?? ""}
            onChange={(event) =>
              setConfig({ ...config, goodbyeMessage: event.target.value || null })
            }
          />
        </Field>
      </Card>

      <Card
        title="Logs de mensajes"
        subtitle="Registra mensajes editados y borrados en un canal de logs."
      >
        <div className="app-grid app-grid--2">
          <Field label="Logs activados">
            <Button
              variant={config.messageLogEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({
                  ...config,
                  messageLogEnabled: !config.messageLogEnabled,
                })
              }
              disabled={busy}
            >
              {config.messageLogEnabled ? "Activados" : "Desactivados"}
            </Button>
          </Field>
          <Field label="Canal de logs">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.messageLogChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, messageLogChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
          <Field label="Canales ignorados" hint="No se registran mensajes de estos canales.">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              multiple
              value={config.messageLogIgnoreChannels ?? []}
              onChange={(value) =>
                setConfig({
                  ...config,
                  messageLogIgnoreChannels: value.length > 0 ? value : null,
                })
              }
              placeholder="Elegir canales..."
            />
          </Field>
        </div>
      </Card>
    </div>
  );
}
