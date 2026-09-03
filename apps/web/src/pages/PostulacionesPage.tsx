import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  ApplicationBatchResultDTO,
  ApplicationListDTO,
  ApplicationQuestionDTO,
  ApplicationStatusValue,
  GuildConfigDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordPicker } from "../components/DiscordPicker";
import { EmptyState } from "../components/EmptyState";
import { DiscordUser } from "../components/DiscordUser";
import { useToast } from "../lib/toast";

type PageTab = "config" | "list" | "middlemanConfig" | "middlemanList";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "config", label: "Configuracion" },
  { id: "list", label: "Postulaciones" },
  { id: "middlemanConfig", label: "Config Middleman" },
  { id: "middlemanList", label: "Postulaciones Middleman" },
];

const STATUS_TABS: TabItem<ApplicationStatusValue | "">[] = [
  { id: "", label: "Todas" },
  { id: "PENDING", label: "Pendientes" },
  { id: "ACCEPTED", label: "Aceptadas" },
  { id: "REJECTED", label: "Rechazadas" },
];

const STATUS_CHIP: Record<ApplicationStatusValue, string> = {
  PENDING: "chip chip--warn",
  ACCEPTED: "chip chip--success",
  REJECTED: "chip chip--danger",
};

function statusLabel(status: ApplicationStatusValue): string {
  if (status === "PENDING") return "Pendiente";
  if (status === "ACCEPTED") return "Aceptada";
  return "Rechazada";
}

export function PostulacionesPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<PageTab>("config");

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Postulaciones</p>
        <h1 className="text-h1">Postulaciones</h1>
        <p className="text-body">
          Configura el formulario, aprueba o rechaza postulaciones y anuncia a
          los nuevos miembros del equipo (Staff y Middleman Department).
        </p>
      </header>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Secciones de postulaciones"
      />
      <div>
        {tab === "config" && <ConfigTab guildId={guildId ?? ""} />}
        {tab === "list" && <ListTab guildId={guildId ?? ""} kind="staff" />}
        {tab === "middlemanConfig" && (
          <MiddlemanConfigTab guildId={guildId ?? ""} />
        )}
        {tab === "middlemanList" && (
          <ListTab guildId={guildId ?? ""} kind="middleman" />
        )}
      </div>
    </div>
  );
}

function ConfigTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
      );
      setConfig(data);
    } catch (err) {
      toast.error(
        "No se pudo cargar la configuracion",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!config) {
    return <Spinner />;
  }

  const questions = config.applicationQuestions ?? [];

  const setQuestions = (next: ApplicationQuestionDTO[]) => {
    setConfig({
      ...config,
      applicationQuestions: next.length > 0 ? next : null,
    });
  };

  const addQuestion = () => {
        if (questions.length >= 30) {
        toast.error("Maximo 30 preguntas", "El formulario acepta hasta 30 preguntas.");
      return;
    }
    setQuestions([
      ...questions,
      {
        label: "Nueva pregunta",
        placeholder: null,
        required: true,
        maxLength: 1024,
      },
    ]);
  };

  const patchQuestion = (index: number, patch: Partial<ApplicationQuestionDTO>) => {
    setQuestions(
      questions.map((question, i) =>
        i === index ? { ...question, ...patch } : question,
      ),
    );
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    const current = next[index]!;
    next[index] = next[target]!;
    next[target] = current;
    setQuestions(next);
  };

  const removeQuestion = (index: number) => {
    setQuestions(questions.filter((_, i) => i !== index));
  };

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

  return (
    <div className="app-stack">
      <Card
        title="Estado de postulaciones"
        subtitle="Mientras esten abiertas, cualquiera puede abrir el ticket de postulacion y recibe el formulario. Al cerrarlas, quien elija la opcion en el panel vera un aviso y no podra abrir el ticket."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Button
            variant={config.applicationsOpen ? "primary" : "ghost"}
            onClick={() => setConfig({ ...config, applicationsOpen: true })}
            disabled={busy}
          >
            Postulaciones abiertas
          </Button>
          <Button
            variant={!config.applicationsOpen ? "danger" : "ghost"}
            onClick={() => setConfig({ ...config, applicationsOpen: false })}
            disabled={busy}
          >
            Postulaciones cerradas
          </Button>
        </div>
        <p
          className="text-meta"
          style={{ marginTop: 8, fontSize: 12 }}
        >
          {config.applicationsOpen
            ? "Activas: los postulantes pueden abrir su ticket y responder el formulario."
            : "Cerradas: la opcion del panel avisara que no hay postulaciones activas."}
        </p>
      </Card>

      <Card
        title="Canales y roles"
        subtitle="Donde se anuncia a los nuevos staff y quien puede revisar o anunciar."
      >
        <div className="app-grid app-grid--2">
          <Field label="Canal de anuncios">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.announcementChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, announcementChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
          <Field label="Rol asignado al aceptar">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={config.applicationRoleId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, applicationRoleId: value || null })
              }
              placeholder="Elegir rol..."
            />
          </Field>
          <Field label="Roles que revisan" hint="Unicos que ven y usan aprobar/rechazar/recibida (Apps y slash). Nadie mas.">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.applicationReviewRoleIds ?? []}
              onChange={(value) =>
                setConfig({ ...config, applicationReviewRoleIds: value })
              }
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Roles que anuncian" hint="Unicos que ven y usan anunciar/terminar. Al guardar se sincroniza quien ve los comandos en Discord.">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.applicationAnnounceRoleIds ?? []}
              onChange={(value) =>
                setConfig({ ...config, applicationAnnounceRoleIds: value })
              }
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Imagen de aceptacion" hint="Ticket + DM solo al anunciar postulaciones.">
            <Input
              value={config.applicationAcceptImageUrl ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  applicationAcceptImageUrl: event.target.value || null,
                })
              }
              placeholder="https://i.pinimg.com/..."
            />
          </Field>
          <Field
            label="Imagen de bienvenida"
            hint="Segundo mensaje al anunciar (a chambear)."
          >
            <Input
              value={config.applicationWelcomeImageUrl ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  applicationWelcomeImageUrl: event.target.value || null,
                })
              }
              placeholder="https://i.pinimg.com/..."
            />
          </Field>
          <Field label="Imagen de rechazo" hint="Ticket + DM solo al terminar postulaciones.">
            <Input
              value={config.applicationRejectImageUrl ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  applicationRejectImageUrl: event.target.value || null,
                })
              }
              placeholder="https://i.pinimg.com/..."
            />
          </Field>
          <Field
            label="Imagen de recibida"
            hint="Ticket + DM con /postulacion recibida."
          >
            <Input
              value={config.applicationReceivedImageUrl ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  applicationReceivedImageUrl: event.target.value || null,
                })
              }
              placeholder="https://i.pinimg.com/..."
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Formulario"
        subtitle="Hasta 30 preguntas. Discord las muestra de a 5. Las respuestas se publican tal cual en el ticket."
        actions={
          <Button variant="primary" onClick={addQuestion} disabled={busy}>
            Agregar pregunta
          </Button>
        }
      >
        {questions.length === 0 ? (
          <EmptyState
            title="Sin preguntas configuradas"
            description="Agrega preguntas para que los postulantes las respondan al abrir su ticket."
          />
        ) : (
          <div className="app-stack">
            {questions.map((question, index) => (
              <Card key={index} tight glass={false}>
                <div className="app-row" style={{ justifyContent: "space-between" }}>
                  <span className="card-title" style={{ fontSize: 14 }}>
                    Pregunta {index + 1}
                  </span>
                  <div className="app-row">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => moveQuestion(index, -1)}
                      disabled={busy || index === 0}
                    >
                      Arriba
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => moveQuestion(index, 1)}
                      disabled={busy || index === questions.length - 1}
                    >
                      Abajo
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => removeQuestion(index)}
                      disabled={busy}
                    >
                      Eliminar
                    </Button>
                  </div>
                </div>
                <div className="app-grid app-grid--2">
                  <Field label="Etiqueta">
                    <Input
                      value={question.label}
                      onChange={(event) =>
                        patchQuestion(index, { label: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Placeholder">
                    <Input
                      value={question.placeholder ?? ""}
                      onChange={(event) =>
                        patchQuestion(index, {
                          placeholder: event.target.value || null,
                        })
                      }
                      placeholder="Texto de ayuda en el formulario"
                    />
                  </Field>
                  <Field label="Maximo de caracteres">
                    <Input
                      type="number"
                      min={1}
                      max={4000}
                      value={question.maxLength ?? ""}
                      onChange={(event) =>
                        patchQuestion(index, {
                          maxLength: event.target.value
                            ? Number(event.target.value)
                            : null,
                        })
                      }
                    />
                  </Field>
                  <Field label="Obligatoria">
                    <Button
                      variant={question.required ? "primary" : "ghost"}
                      onClick={() =>
                        patchQuestion(index, { required: !question.required })
                      }
                      disabled={busy}
                    >
                      {question.required ? "Si" : "No"}
                    </Button>
                  </Field>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <div className="app-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="primary" onClick={save} loading={busy}>
          Guardar configuracion
        </Button>
      </div>
    </div>
  );
}

function MiddlemanConfigTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
      );
      setConfig(data);
    } catch (err) {
      toast.error(
        "No se pudo cargar la configuracion",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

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

  return (
    <div className="app-stack">
      <Card
        title="Estado de postulaciones middleman"
        subtitle="Mientras esten abiertas, quien elija Postulacion a middleman en el panel recibe el formulario automaticamente. Al cerrarlas, vera un aviso y no podra abrir el ticket."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Button
            variant={config.middlemanApplicationsOpen ? "primary" : "ghost"}
            onClick={() =>
              setConfig({ ...config, middlemanApplicationsOpen: true })
            }
            disabled={busy}
          >
            Postulaciones abiertas
          </Button>
          <Button
            variant={!config.middlemanApplicationsOpen ? "danger" : "ghost"}
            onClick={() =>
              setConfig({ ...config, middlemanApplicationsOpen: false })
            }
            disabled={busy}
          >
            Postulaciones cerradas
          </Button>
        </div>
        <p
          className="text-meta"
          style={{ marginTop: 8, fontSize: 12 }}
        >
          {config.middlemanApplicationsOpen
            ? "Activas: los postulantes pueden abrir su ticket y responder el formulario de middleman."
            : "Cerradas: la opcion del panel avisara que no hay postulaciones activas."}
        </p>
      </Card>

      <Card
        title="Roles de middleman"
        subtitle="Mismo flujo que staff: quien revisa, quien anuncia y el rol que se asigna al aceptar. El formulario se envia automaticamente al abrir el ticket."
      >
        <div className="app-grid app-grid--2">
          <Field label="Rol asignado al aceptar">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={config.middlemanApplicationRoleId ?? ""}
              onChange={(value) =>
                setConfig({
                  ...config,
                  middlemanApplicationRoleId: value || null,
                })
              }
              placeholder="Elegir rol..."
            />
          </Field>
          <Field label="Canal de anuncios" hint="Compartido con el anuncio de nuevos staff.">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.announcementChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, announcementChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
          <Field label="Roles que revisan" hint="Unicos que ven y usan aprobar/rechazar/recibida (Apps y slash) en tickets de middleman.">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.middlemanApplicationReviewRoleIds ?? []}
              onChange={(value) =>
                setConfig({
                  ...config,
                  middlemanApplicationReviewRoleIds: value,
                })
              }
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Roles que anuncian" hint="Unicos que ven y usan anunciar/terminar para middleman. Al guardar se sincroniza quien ve los comandos en Discord.">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.middlemanApplicationAnnounceRoleIds ?? []}
              onChange={(value) =>
                setConfig({
                  ...config,
                  middlemanApplicationAnnounceRoleIds: value,
                })
              }
              placeholder="Elegir roles..."
            />
          </Field>
        </div>
      </Card>

      <div className="app-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="primary" onClick={save} loading={busy}>
          Guardar configuracion
        </Button>
      </div>
    </div>
  );
}

function ListTab({
  guildId,
  kind,
}: {
  guildId: string;
  kind?: "staff" | "middleman";
}) {
  const toast = useToast();
  const [status, setStatus] = useState<ApplicationStatusValue | "">("");
  const [data, setData] = useState<ApplicationListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (kind) params.set("kind", kind);
    const query = params.toString();
    try {
      const result = await api.get<ApplicationListDTO>(
        `/api/guilds/${guildId}/applications${query ? `?${query}` : ""}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar las postulaciones",
        String((err as Error).message),
      );
    }
  }, [guildId, kind, status, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const decide = async (applicationId: string, decision: "approve" | "reject") => {
    setBusy(true);
    try {
      await api.post(
        `/api/guilds/${guildId}/applications/${applicationId}/decide`,
        { decision },
      );
      await reload();
      toast.success(decision === "approve" ? "Postulacion aprobada" : "Postulacion rechazada");
    } catch (err) {
      toast.error("No se pudo decidir", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const runBatch = async (action: "announce" | "terminate") => {
    setBusy(true);
    try {
      const result = await api.post<ApplicationBatchResultDTO>(
        `/api/guilds/${guildId}/applications/${action}${kind ? `?kind=${kind}` : ""}`,
      );
      if (!result.ok) {
        toast.error("No se pudo completar", String(result.reason ?? "desconocido"));
        return;
      }
      await reload();
      const parts = [`Total: ${result.total ?? 0}`];
      if (result.assigned !== undefined) parts.push(`Rol: ${result.assigned}`);
      if (result.dmSent !== undefined) parts.push(`DM: ${result.dmSent}`);
      if (result.announced !== undefined) parts.push(`Anunciados: ${result.announced}`);
      toast.success(
        action === "announce" ? "Aceptados anunciados" : "Rechazados notificados",
        parts.join(" · "),
      );
    } catch (err) {
      toast.error("No se pudo completar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Acciones globales"
        subtitle="Anunciar asigna rol, manda DM y publica @everyone. Terminar solo manda DM a los rechazados."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Button variant="primary" onClick={() => void runBatch("announce")} loading={busy}>
            Anunciar aceptados
          </Button>
          <Button variant="ghost" onClick={() => void runBatch("terminate")} loading={busy}>
            Terminar rechazados
          </Button>
        </div>
      </Card>

      <div className="app-row" style={{ justifyContent: "space-between" }}>
        <span className="text-meta">{data?.total ?? 0} postulacion(es)</span>
        <Tabs
          items={STATUS_TABS}
          value={status}
          onChange={setStatus}
          ariaLabel="Filtro de postulaciones"
        />
      </div>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin postulaciones"
          description="Aun no hay postulaciones con ese filtro."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((application) => (
            <Card key={application.id} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <DiscordUser
                    userId={application.userId}
                    name={application.userName}
                    avatarUrl={application.userAvatarUrl}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {application.reasonLabel}
                    </p>
                    <p className="text-body" style={{ color: "var(--text-faint)", fontSize: 12 }}>
                      {new Date(application.createdAt).toLocaleString("es")}
                    </p>
                  </div>
                </div>
                <span className={STATUS_CHIP[application.status]}>
                  {statusLabel(application.status)}
                </span>
              </div>

              <div className="app-stack" style={{ gap: 8, marginTop: 12 }}>
                {application.answers.map((answer, index) => (
                  <div key={index} className="app-stack" style={{ gap: 2 }}>
                    <span className="text-meta">{answer.label}</span>
                    <p className="text-body" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {answer.answer || "(sin respuesta)"}
                    </p>
                  </div>
                ))}
              </div>

              {application.status === "PENDING" && (
                <div className="app-row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void decide(application.id, "reject")}
                    disabled={busy}
                  >
                    Rechazar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void decide(application.id, "approve")}
                    disabled={busy}
                  >
                    Aprobar
                  </Button>
                </div>
              )}
              {application.status === "ACCEPTED" && (
                <p className="text-meta" style={{ marginTop: 12 }}>
                  {application.announced
                    ? "Anunciada"
                    : "Aceptada, falta anunciar"}{" "}
                  {application.decidedAt
                    ? `· decidida ${new Date(application.decidedAt).toLocaleString("es")}`
                    : ""}
                </p>
              )}
              {application.status === "REJECTED" && (
                <p className="text-meta" style={{ marginTop: 12 }}>
                  {application.notified
                    ? "Notificada"
                    : "Rechazada, falta terminar"}{" "}
                  {application.decidedAt
                    ? `· decidida ${new Date(application.decidedAt).toLocaleString("es")}`
                    : ""}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
