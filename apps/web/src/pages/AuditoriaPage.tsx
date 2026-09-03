import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { AuditEntryDTO, AuditListDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Input } from "../components/Field";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { ExportButtons } from "../components/ExportButtons";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

const CATEGORIES = [
  { value: "", label: "Todas las acciones" },
  { value: "SUGGESTION", label: "Sugerencias" },
  { value: "MOD", label: "Moderacion" },
  { value: "ROLE", label: "Autoroles" },
  { value: "ACTIVITY", label: "Actividad" },
  { value: "MESSAGE", label: "Logs de mensajes" },
  { value: "CONFIG", label: "Configuracion" },
  { value: "TICKET", label: "Tickets" },
] as const;

const ACTION_LABELS: Record<string, string> = {
  CONFIG_UPDATED: "Configuracion actualizada",
  SUGGESTION_APPROVED: "Sugerencia aprobada",
  SUGGESTION_REJECTED: "Sugerencia rechazada",
  SUGGESTION_PUBLISHED: "Sugerencia publicada",
  SUGGESTIONS_SETUP: "Setup de sugerencias",
  MOD_BAN: "Ban",
  MOD_KICK: "Kick",
  MOD_MUTE: "Mute",
  MOD_UNMUTE: "Unmute",
  MOD_WARN: "Advertencia",
  MOD_WARN_REMOVED: "Advertencia removida",
  MOD_AUTO_MUTE: "Auto-mute por advertencias",
  MOD_AUTO_BAN: "Auto-ban por advertencias",
  MOD_PURGE: "Limpieza de chat",
  ROLE_AUTO_ASSIGNED: "Autorol asignado a miembro",
  ROLE_AUTO_ASSIGNED_BOT: "Autorol asignado a bot",
  ROLE_AUTO_ASSIGN_ALL: "Autorol aplicado a todos",
  ACTIVITY_ROLE_ASSIGNED: "Rol de actividad asignado",
  ACTIVITY_ROLE_REMOVED: "Rol de actividad quitado",
  ACTIVITY_WEEKLY_ANNOUNCED: "Anuncio semanal de actividad",
  TICKET_OPENED: "Ticket abierto",
  TICKET_CLAIMED: "Ticket reclamado",
  TICKET_REOPENED: "Ticket reabierto",
  TICKET_CLOSED: "Ticket cerrado",
  TICKET_CLOSED_CHANNEL_DELETED: "Ticket cerrado (canal borrado)",
  TICKET_MEMBER_ADDED: "Miembro agregado al ticket",
  TICKET_MEMBER_REMOVED: "Miembro quitado del ticket",
  REVIEW_SUBMITTED: "Resena enviada",
  MESSAGE_EDITED: "Mensaje editado",
  MESSAGE_DELETED: "Mensaje borrado",
  MESSAGE_BULK_DELETED: "Borrado masivo de mensajes",
};

const CONFIG_FIELD_LABELS: Record<string, string> = {
  panelChannelId: "canal del panel",
  panelMessageId: "mensaje del panel",
  ticketCategoryId: "categoria de tickets",
  transcriptChannelId: "canal de transcripciones",
  welcomeMessage: "mensaje de bienvenida del ticket",
  closeMessage: "mensaje de cierre",
  ticketNumber: "numeracion de tickets",
  adminRoleIds: "roles de administracion",
  staffRoleIds: "roles de staff",
  closeRoleIds: "roles de cierre",
  announcementChannelId: "canal de anuncios",
  applicationRoleId: "rol de postulaciones",
  applicationQuestions: "preguntas de postulacion",
  applicationAcceptImageUrl: "imagen de postulacion aceptada",
  applicationRejectImageUrl: "imagen de postulacion rechazada",
  applicationReceivedImageUrl: "imagen de postulacion recibida",
  applicationWelcomeImageUrl: "imagen de bienvenida de postulacion",
  applicationReviewRoleIds: "roles de revision de postulaciones",
  applicationAnnounceRoleIds: "roles de anuncio de postulaciones",
  applicationsOpen: "postulaciones abiertas",
  middlemanApplicationsOpen: "postulaciones middleman abiertas",
  middlemanApplicationRoleId: "rol de postulaciones middleman",
  middlemanApplicationReviewRoleIds: "roles de revision de postulaciones middleman",
  middlemanApplicationAnnounceRoleIds: "roles de anuncio de postulaciones middleman",
  channelStyle: "estilo de canales",
  suggestionChannelId: "canal de sugerencias",
  suggestionPanelChannelId: "canal del boton de sugerencias",
  suggestionPanelMessageId: "mensaje del panel de sugerencias",
  suggestionDmEnabled: "avisos por DM de sugerencias",
  suggestionReviewEnabled: "revision de sugerencias",
  suggestionReviewRoleIds: "roles de revision de sugerencias",
  moderationEnabled: "moderacion",
  moderationLogChannelId: "canal de logs de moderacion",
  moderationDmEnabled: "avisos por DM de moderacion",
  warnAutoMuteAt: "auto-mute por advertencias",
  warnAutoBanAt: "auto-ban por advertencias",
  moderationRateLimits: "limites de moderacion",
  banRoleIds: "roles de ban",
  kickRoleIds: "roles de kick",
  muteRoleIds: "roles de mute",
  warnRoleIds: "roles de warn",
  reviewEnabled: "resenas del staff",
  welcomeEnabled: "bienvenida del servidor",
  welcomeChannelId: "canal de bienvenidas",
  welcomeServerMessage: "mensaje de bienvenida del servidor",
  goodbyeEnabled: "despedida",
  goodbyeChannelId: "canal de despedidas",
  goodbyeMessage: "mensaje de despedida",
  messageLogEnabled: "logs de mensajes",
  messageLogChannelId: "canal de logs de mensajes",
  messageLogIgnoreChannels: "canales ignorados en logs",
  activityEnabled: "sistema de actividad",
  activityAnnounceChannelId: "canal de anuncios de actividad",
  activityMinDailyMessages: "mensajes minimos por dia",
  activityStreakTolerance: "tolerancia de racha",
  activityIgnoreChannels: "canales ignorados en actividad",
  activityWeeklyEnabled: "anuncio semanal de actividad",
};

const TARGET_TYPE_LABELS: Record<string, string> = {
  GUILD: "Servidor",
  USER: "Usuario",
  ROLE: "Rol",
  CHANNEL: "Canal",
  MESSAGE: "Mensaje",
  SUGGESTION: "Sugerencia",
  TICKET: "Ticket",
  APPLICATION: "Postulacion",
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action.replace(/_/g, " ").toLowerCase();
}

function configFieldsLabel(fields: unknown): string {
  if (!Array.isArray(fields)) {
    return "detalles sin especificar";
  }
  const names = fields.map((field) => {
    const key = String(field);
    return CONFIG_FIELD_LABELS[key] ?? key;
  });
  if (names.length === 0) {
    return "detalles sin especificar";
  }
  return names.join(", ");
}

function describeDetails(action: string, details: Record<string, unknown> | null): string | null {
  if (!details) {
    return null;
  }
  const value = (key: string): string | null => {
    const raw = details[key];
    if (raw === undefined || raw === null) return null;
    return String(raw);
  };
  switch (action) {
    case "CONFIG_UPDATED":
      return `Se actualizaron: ${configFieldsLabel(details.fields)}.`;
    case "MOD_WARN":
    case "MOD_BAN":
    case "MOD_KICK":
    case "MOD_MUTE":
    case "MOD_AUTO_MUTE":
    case "MOD_AUTO_BAN":
      return value("reason")
        ? `Razon: ${value("reason")}.`
        : "Sin razon registrada.";
    case "MOD_WARN_REMOVED":
      return "Se elimino la advertencia del historial del usuario.";
    case "MOD_PURGE":
      return value("count")
        ? `Se borraron ${value("count")} mensajes.`
        : "Se borraron mensajes en el canal.";
    case "ROLE_AUTO_ASSIGNED":
    case "ROLE_AUTO_ASSIGNED_BOT":
      return value("roleName")
        ? `Rol asignado: ${value("roleName")}.`
        : value("roleId")
          ? `Rol asignado (id ${value("roleId")}).`
          : null;
    case "ROLE_AUTO_ASSIGN_ALL":
      return `Miembros: ${value("assigned") ?? "0"}, bots: ${value("bots") ?? "0"}.`;
    case "ACTIVITY_ROLE_ASSIGNED":
      return value("roleName")
        ? `Rol de actividad "${value("roleName")}" (${value("type") ?? ""}, umbral ${value("threshold") ?? ""}) asignado.`
        : value("roleId")
          ? `Rol de actividad (${value("type") ?? ""}, umbral ${value("threshold") ?? ""}) asignado.`
          : null;
    case "ACTIVITY_ROLE_REMOVED":
      return value("roleName")
        ? `Rol de racha "${value("roleName")}" (umbral ${value("threshold") ?? ""}) quitado por racha caida.`
        : value("roleId")
          ? `Rol de racha (umbral ${value("threshold") ?? ""}) quitado por racha caida.`
          : null;
    case "MESSAGE_DELETED":
      return value("authorName")
        ? `Mensaje de ${value("authorName")} borrado.`
        : value("authorId")
          ? `Mensaje de un usuario borrado.`
          : "Mensaje borrado.";
    case "MESSAGE_BULK_DELETED":
      return "Se borraron varios mensajes de golpe en el canal.";
    case "MESSAGE_EDITED":
      return "El contenido de un mensaje cambio.";
    case "SUGGESTIONS_SETUP":
      return [
        details.categoryAction === "created" ? "Categoria creada." : "Categoria reutilizada.",
        details.panelAction === "created" ? "Canal del boton creado." : details.panelAction === "moved" ? "Canal del boton movido." : "Canal del boton en su lugar.",
        details.channelAction === "created" ? "Canal de publicaciones creado." : details.channelAction === "moved" ? "Canal de publicaciones movido." : "Canal de publicaciones en su lugar.",
        details.messageAction === "created" ? "Mensaje del panel creado." : "Mensaje del panel actualizado.",
      ].join(" ");
    case "SUGGESTION_APPROVED":
    case "SUGGESTION_REJECTED":
    case "SUGGESTION_PUBLISHED": {
      const title = value("title");
      if (!title) return null;
      const author = value("authorName");
      return author
        ? `Sugerencia \u201c${title}\u201d de ${author}.`
        : `Sugerencia \u201c${title}\u201d.`;
    }
    case "TICKET_MEMBER_ADDED":
      return "Se agrego un miembro al ticket.";
    case "TICKET_MEMBER_REMOVED":
      return "Se quito un miembro del ticket.";
    case "TICKET_REOPENED":
      return "El ticket se reabrio.";
    case "TICKET_CLAIMED":
      return "Un staff reclamo el ticket.";
    default:
      return null;
  }
}

function suggestionTarget(entry: AuditEntryDTO): string {
  if (entry.targetLabel) return entry.targetLabel;
  if (entry.targetType === "SUGGESTION" && entry.details?.title) {
    return String(entry.details.title);
  }
  return entry.targetId ?? "";
}

function actionTone(action: string): string {
  if (
    action.startsWith("MOD_") ||
    action.startsWith("MESSAGE") ||
    action === "SUGGESTION_REJECTED" ||
    action === "ACTIVITY_ROLE_REMOVED"
  ) {
    return "danger";
  }
  if (
    action.startsWith("SUGGESTION_APPROVED") ||
    action === "ROLE_AUTO_ASSIGN_ALL" ||
    action === "ACTIVITY_ROLE_ASSIGNED" ||
    action === "ACTIVITY_WEEKLY_ANNOUNCED"
  ) {
    return "success";
  }
  return "neutral";
}

export function AuditoriaPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [data, setData] = useState<AuditListDTO | null>(null);
  const [category, setCategory] = useState("");
  const [userId, setUserId] = useState("");
  const [searchUserId, setSearchUserId] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const pageSize = 20;

  const reload = useCallback(async () => {
    if (!guildId) return;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (category) params.set("category", category);
    if (searchUserId) params.set("userId", searchUserId);
    setBusy(true);
    try {
      const result = await api.get<AuditListDTO>(
        `/api/guilds/${guildId}/audit?${params.toString()}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudo cargar la auditoria",
        String((err as Error).message),
      );
    } finally {
      setBusy(false);
    }
  }, [guildId, category, searchUserId, page, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Control</p>
          <h1 className="text-h1">Auditoria</h1>
          <p className="text-body">
            Registro de todo lo que el bot hace en el servidor: configuracion,
            moderacion, sugerencias, autoroles, actividad y logs de mensajes.
          </p>
        </div>
        {guildId && <ExportButtons guildId={guildId} kind="audit" label="Auditoria" />}
      </header>

      <Card
        title="Filtros"
        subtitle="Busca por categoria de accion o por ID del usuario que la ejecuto."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Select
            className="select"
            style={{ maxWidth: 220 }}
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            aria-label="Categoria de accion"
          >
            {CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID de usuario (actor)"
            style={{ maxWidth: 240 }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setSearchUserId(userId.trim());
                setPage(1);
              }
            }}
          />
          <Button
            variant="ghost"
            onClick={() => {
              setSearchUserId(userId.trim());
              setPage(1);
            }}
            disabled={busy}
          >
            Buscar
          </Button>
          {(category || searchUserId) && (
            <Button
              variant="ghost"
              onClick={() => {
                setCategory("");
                setUserId("");
                setSearchUserId("");
                setPage(1);
              }}
            >
              Limpiar
            </Button>
          )}
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin registros"
          description="No hay acciones registradas con ese filtro."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((entry) => (
            <AuditRow key={entry.id} entry={entry} />
          ))}
          {totalPages > 1 && (
            <div className="app-row" style={{ gap: 12, justifyContent: "flex-end" }}>
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1 || busy}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </Button>
              <span className="text-meta">
                Pagina {page} de {totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages || busy}
                onClick={() => setPage((current) => current + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AuditRow({ entry }: { entry: AuditEntryDTO }) {
  const tone = actionTone(entry.action);
  const chipClass =
    tone === "danger"
      ? "chip chip--danger"
      : tone === "success"
        ? "chip chip--success"
        : "chip";
  const description = describeDetails(entry.action, entry.details);
  const targetLabel = entry.targetType
    ? (TARGET_TYPE_LABELS[entry.targetType] ?? entry.targetType.toLowerCase())
    : null;

  return (
    <Card tight>
      <div className="app-row" style={{ gap: 12, minWidth: 0 }}>
        <div className="app-stack" style={{ gap: 6, minWidth: 0, flex: 1 }}>
          <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className={chipClass}>{actionLabel(entry.action)}</span>
            <span className="text-meta" style={{ fontSize: 12 }}>
              {new Date(entry.createdAt).toLocaleString("es")}
            </span>
          </div>
          {description && (
            <p
              className="text-body"
              style={{ margin: 0, fontSize: 13, overflowWrap: "anywhere", wordBreak: "break-word" }}
            >
              {description}
            </p>
          )}
          <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
            {entry.actorId ? (
              <DiscordUser
                userId={entry.actorId}
                name={entry.actorName}
                avatarUrl={entry.actorAvatarUrl}
                size="sm"
                monoId={false}
              />
            ) : (
              <span className="text-meta" style={{ fontSize: 12 }}>
                El bot
              </span>
            )}
            {entry.targetType === "USER" && entry.targetId ? (
              <DiscordUser
                userId={entry.targetId}
                name={entry.targetName ?? entry.targetLabel}
                avatarUrl={entry.targetAvatarUrl}
                size="sm"
                monoId={false}
              />
            ) : (
              targetLabel &&
              entry.targetId &&
              !(entry.targetType === "SUGGESTION" && entry.details?.title) && (
                <span
                  className="text-body"
                  style={{
                    fontSize: 12,
                    overflowWrap: "anywhere",
                    wordBreak: "break-word",
                    color: "var(--text-muted)",
                  }}
                >
                  {targetLabel}: {suggestionTarget(entry)}
                </span>
              )
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
