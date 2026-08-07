import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  JoinRoleDTO,
  ReactionRoleMessageDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { useGuildResources } from "../lib/useGuildResources";
import { useToast } from "../lib/toast";

export function HomePage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [reactionMessages, setReactionMessages] = useState<ReactionRoleMessageDTO[]>([]);
  const [joinRole, setJoinRole] = useState<JoinRoleDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const { resources: botResources, error: botResourcesError } =
    useGuildResources(guildId ?? "");

  const botOnline = botResources ? true : botResourcesError ? false : null;
  const channelCount = botResources?.channels.length ?? 0;
  const roleCount = botResources?.roles.length ?? 0;

  const load = useCallback(() => {
    if (!guildId) return;
    Promise.all([
      api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`),
      api
        .get<ReactionRoleMessageDTO[]>(`/api/guilds/${guildId}/reaction-messages`)
        .catch(() => [] as ReactionRoleMessageDTO[]),
      api
        .get<JoinRoleDTO>(`/api/guilds/${guildId}/autorole`)
        .catch(() => null as JoinRoleDTO | null),
    ])
      .then(([configData, messagesData, joinData]) => {
        setConfig(configData);
        setReactionMessages(messagesData);
        setJoinRole(joinData);
      })
      .catch((err) => {
        toast.error("No se pudo cargar el resumen", String((err as Error).message));
      });
  }, [guildId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const runSetup = async () => {
    if (!guildId) return;
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        reasonsSeeded?: number;
        panelChannelId?: string;
        transcriptChannelId?: string;
        categoryAction?: string;
        panelAction?: string;
        transcriptAction?: string;
      }>(`/api/guilds/${guildId}/setup`);
      if (!result.ok) {
        toast.error("No se pudo configurar", String(result.reason ?? "desconocido"));
        return;
      }
      const label = (action?: string) => {
        if (action === "created") return "creado";
        if (action === "moved") return "movido a TICKETS";
        if (action === "kept") return "ya en TICKETS";
        return "listo";
      };
      toast.success(
        "Setup listo",
        `Categoria ${result.categoryAction === "created" ? "creada" : "reusada"}; panel ${label(result.panelAction)}; transcripciones ${label(result.transcriptAction)}.`,
      );
      load();
    } catch (err) {
      toast.error("No se pudo configurar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (!config) {
    return <Spinner />;
  }

  const panelReady = Boolean(config.panelChannelId && config.panelMessageId);
  const configReady = Boolean(
    config.panelChannelId && config.ticketCategoryId && config.transcriptChannelId,
  );

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Inicio</p>
          <h1 className="text-h1">Panel de control</h1>
        </div>
        <Button variant="primary" onClick={runSetup} loading={busy}>
          Ejecutar setup
        </Button>
      </header>

      <div className="app-grid app-grid--2">
        <Card
          title="Estado del bot"
          subtitle={
            botOnline === null
              ? "Cargando..."
              : botOnline
                ? "En linea y respondiendo a la API"
                : "No se puede leer el servidor"
          }
          actions={
            botOnline === null ? null : (
              <span className={botOnline ? "chip chip--success" : "chip chip--danger"}>
                <span
                  className={`glow-dot ${
                    botOnline ? "" : "glow-dot--danger"
                  }`}
                />
                {botOnline ? "En linea" : "Offline"}
              </span>
            )
          }
        >
          <div className="app-grid app-grid--3">
            <div className="app-stack" style={{ gap: 2 }}>
              <span className="stat-card__label">Canales</span>
              <span className="stat-card__value" style={{ fontSize: 22 }}>
                {channelCount}
              </span>
            </div>
            <div className="app-stack" style={{ gap: 2 }}>
              <span className="stat-card__label">Roles</span>
              <span className="stat-card__value" style={{ fontSize: 22 }}>
                {roleCount}
              </span>
            </div>
            <div className="app-stack" style={{ gap: 2 }}>
              <span className="stat-card__label">Panel</span>
              <span className="stat-card__value" style={{ fontSize: 22 }}>
                {panelReady ? "ok" : "—"}
              </span>
            </div>
          </div>
        </Card>

        <Card
          title="Configuracion"
          subtitle={
            configReady
              ? "Panel, categoria de tickets y transcripciones listas"
              : "Faltan piezas por configurar"
          }
        >
          {configReady ? (
            <p className="text-body">Todo listo para usar tickets.</p>
          ) : (
            <EmptyState
              title="Faltan piezas de configuracion"
              description="Abrí Configuracion para fijar canal del panel, categoria y canal de transcripciones."
              action={
                <Link to="config" className="btn btn--primary btn--sm">
                  Ir a configuracion
                </Link>
              }
            />
          )}
        </Card>
      </div>

      <div className="app-grid app-grid--2">
        <Card
          title="Modulos"
          subtitle="Tickets, autoroles y transcripciones"
        >
          <ul className="app-stack" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
            <li className="app-row" style={{ justifyContent: "space-between" }}>
              <span className="card-title" style={{ fontSize: 14 }}>Tickets</span>
              <Link to="tickets" className="btn btn--ghost btn--sm">Abrir →</Link>
            </li>
            <li className="app-row" style={{ justifyContent: "space-between" }}>
              <span className="card-title" style={{ fontSize: 14 }}>Autoroles</span>
              <Link to="autoroles" className="btn btn--ghost btn--sm">Abrir →</Link>
            </li>
            <li className="app-row" style={{ justifyContent: "space-between" }}>
              <span className="card-title" style={{ fontSize: 14 }}>Transcripciones</span>
              <Link to="transcripts" className="btn btn--ghost btn--sm">Abrir →</Link>
            </li>
            <li className="app-row" style={{ justifyContent: "space-between" }}>
              <span className="card-title" style={{ fontSize: 14 }}>Configuracion</span>
              <Link to="config" className="btn btn--ghost btn--sm">Abrir →</Link>
            </li>
            <li className="app-row" style={{ justifyContent: "space-between" }}>
              <span className="card-title" style={{ fontSize: 14 }}>Economia</span>
              <Link to="economia" className="btn btn--ghost btn--sm">Abrir →</Link>
            </li>
          </ul>
        </Card>

        <Card
          title="Reaction roles"
          subtitle={`${reactionMessages.length} mensaje(s)`}
        >
          {reactionMessages.length === 0 ? (
            <EmptyState
              title="Aun no hay mensajes"
              description="Crea un embed desde Discord y aparecera aqui."
            />
          ) : (
            <ul className="app-stack" style={{ gap: 8 }}>
              {reactionMessages.slice(0, 5).map((message) => (
                <li key={message.id} className="app-row" style={{ justifyContent: "space-between" }}>
                  <span className="card-title" style={{ fontSize: 14 }}>
                    {message.embedTitle ?? "Sin titulo"}
                  </span>
                  <span className="text-mono" style={{ color: "var(--text-faint)" }}>
                    {message.channelId}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="app-row" style={{ justifyContent: "flex-end" }}>
            <Link to="autoroles" className="btn btn--ghost btn--sm">
              Administrar
            </Link>
          </div>
        </Card>
      </div>

      <Card
        title="Join role"
        subtitle={joinRole?.enabled ? "Habilitado" : "Deshabilitado"}
      >
        {joinRole ? (
          <p className="text-body">
            Rol a asignar:{" "}
            <span className="text-mono">{joinRole.roleId ?? "—"}</span>
          </p>
        ) : (
          <EmptyState
            title="Sin join role configurado"
            description="Configura un rol para que se asigne automaticamente."
          />
        )}
        <div className="app-row" style={{ justifyContent: "flex-end" }}>
          <Link to="autoroles" className="btn btn--ghost btn--sm">
            Configurar
          </Link>
        </div>
      </Card>
    </div>
  );
}
