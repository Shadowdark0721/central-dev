import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  JoinRoleDTO,
  ReactionRoleMessageDTO,
  TicketSummaryDTO,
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
  const [summary, setSummary] = useState<TicketSummaryDTO | null>(null);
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
      api.get<TicketSummaryDTO>(`/api/guilds/${guildId}/tickets/summary`),
      api.get<GuildConfigDTO>(`/api/guilds/${guildId}/config`),
      api
        .get<ReactionRoleMessageDTO[]>(`/api/guilds/${guildId}/reaction-messages`)
        .catch(() => [] as ReactionRoleMessageDTO[]),
      api
        .get<JoinRoleDTO>(`/api/guilds/${guildId}/autorole`)
        .catch(() => null as JoinRoleDTO | null),
    ])
      .then(([summaryData, configData, messagesData, joinData]) => {
        setSummary(summaryData);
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
      }>(`/api/guilds/${guildId}/setup`);
      if (!result.ok) {
        toast.error("No se pudo configurar", String(result.reason ?? "desconocido"));
        return;
      }
      toast.success(
        "Setup listo",
        `Panel en #${result.panelChannelId ?? ""}, ${result.reasonsSeeded ?? 0} razones sembradas.`,
      );
      load();
    } catch (err) {
      toast.error("No se pudo configurar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (!summary || !config) {
    return <Spinner />;
  }

  const stats = [
    { label: "Abiertos", value: summary.open, to: "tickets?status=OPEN" },
    { label: "Reclamados", value: summary.claimed, to: "tickets?status=CLAIMED" },
    { label: "Cerrados", value: summary.closed, to: "tickets?status=CLOSED" },
    { label: "Total", value: summary.total, to: "tickets" },
  ];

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

      <div className="app-grid app-grid--stats">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="stat-card liquid-glass liquid-glass--before liquid-glass--hover"
            style={{ textDecoration: "none" }}
          >
            <span className="stat-card__label">{stat.label}</span>
            <span className="stat-card__value">{stat.value}</span>
            <span className="stat-card__delta">Ver tickets →</span>
          </Link>
        ))}
      </div>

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
    </div>
  );
}
