import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
  SuggestionDTO,
  SuggestionListDTO,
  SuggestionStatusValue,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

type PageTab = "config" | "list";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "config", label: "Configuracion" },
  { id: "list", label: "Sugerencias" },
];

const STATUS_TABS: TabItem<SuggestionStatusValue | "">[] = [
  { id: "", label: "Todas" },
  { id: "PENDING", label: "Pendientes" },
  { id: "IN_REVIEW", label: "En revision" },
  { id: "APPROVED", label: "Aprobadas" },
  { id: "REJECTED", label: "Rechazadas" },
];

const STATUS_CHIP: Record<SuggestionStatusValue, string> = {
  PENDING: "chip chip--warn",
  IN_REVIEW: "chip",
  APPROVED: "chip chip--success",
  REJECTED: "chip chip--danger",
};

function statusLabel(status: SuggestionStatusValue): string {
  if (status === "APPROVED") return "Aprobada";
  if (status === "REJECTED") return "Rechazada";
  if (status === "IN_REVIEW") return "En revision";
  return "Pendiente";
}

export function SuggestionsPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<PageTab>("config");

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Comunidad</p>
        <h1 className="text-h1">Sugerencias</h1>
        <p className="text-body">
          La comunidad propone ideas desde un boton, vota con botones y el staff
          las publica, aprueba o rechaza.
        </p>
      </header>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Secciones de sugerencias"
      />
      <div>
        {tab === "config" && <ConfigTab guildId={guildId ?? ""} />}
        {tab === "list" && <ListTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function describeAction(action?: string): string {
  if (action === "created") return "creado";
  if (action === "moved") return "movido a SUGERENCIAS";
  if (action === "kept") return "ya en SUGERENCIAS";
  return "listo";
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

  const captureStyle = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        style?: {
          suggestionPanelName?: string;
          suggestionName?: string;
          suggestionReviewName?: string;
          capturedAt?: string;
        };
      }>(`/api/guilds/${guildId}/channels/capture-style`);
      if (!result.ok) {
        toast.error(
          "No se pudo guardar el estilo",
          String(result.reason ?? "desconocido"),
        );
        return;
      }
      await reload();
      const names = [
        result.style?.suggestionPanelName &&
          `panel #${result.style.suggestionPanelName}`,
        result.style?.suggestionName &&
          `publico #${result.style.suggestionName}`,
        result.style?.suggestionReviewName &&
          `revision #${result.style.suggestionReviewName}`,
      ].filter(Boolean);
      toast.success(
        "Estilo de canales guardado",
        names.length > 0
          ? `Sugerencias: ${names.join(", ")}. El setup los respeta.`
          : "El setup de sugerencias los crea y los respeta al re-ejecutar.",
      );
    } catch (err) {
      toast.error(
        "No se pudo guardar el estilo",
        String((err as Error).message),
      );
    } finally {
      setBusy(false);
    }
  };

  const runSetup = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        reason?: string;
        categoryAction?: string;
        panelAction?: string;
        channelAction?: string;
        reviewChannelAction?: string;
        messageAction?: string;
      }>(`/api/guilds/${guildId}/suggestions/setup`);
      if (!result.ok) {
        toast.error(
          "No se pudo configurar",
          String(result.reason ?? "desconocido"),
        );
        return;
      }
      await reload();
      toast.success(
        "Setup de sugerencias listo",
        `Categoria ${result.categoryAction === "created" ? "creada" : "reusada"}; canal del boton ${describeAction(result.panelAction)}; canal publico ${describeAction(result.channelAction)}; canal de revision ${describeAction(result.reviewChannelAction)}; embed ${result.messageAction === "created" ? "publicado" : "actualizado"}.`,
      );
    } catch (err) {
      toast.error("No se pudo configurar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Canales, setup y revision"
      subtitle="El setup crea la categoria SUGERENCIAS con el boton 'Hacer una sugerencia', el canal publico con votos y un canal de revision solo para el staff con botones Publicar/Rechazar. Nadie escribe salvo el bot."
      actions={
        <div className="app-row">
          <Button variant="ghost" onClick={() => void captureStyle()} loading={busy}>
            Guardar estilo de canales
          </Button>
          <Button variant="ghost" onClick={() => void runSetup()} loading={busy}>
            Configurar sugerencias
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Guardar configuracion
          </Button>
        </div>
      }
    >
      <div className="app-grid app-grid--2">
        <Field label="Canal con el boton" hint="Aqui vive el embed 'Hacer una sugerencia'. Solo lectura.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.suggestionPanelChannelId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, suggestionPanelChannelId: value || null })
            }
            placeholder="Elegir canal..."
          />
        </Field>
        <Field label="Canal de sugerencias publicadas" hint="Aqui el bot publica cada sugerencia con sus votos. Solo lectura.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.suggestionChannelId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, suggestionChannelId: value || null })
            }
            placeholder="Elegir canal..."
          />
        </Field>
        <Field label="Canal de revision del staff" hint="Solo el staff lo ve. Con la revision activada, cada sugerencia nueva llega aqui con botones Publicar/Rechazar.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={config.suggestionReviewChannelId ?? ""}
            onChange={(value) =>
              setConfig({ ...config, suggestionReviewChannelId: value || null })
            }
            placeholder="Elegir canal..."
          />
        </Field>
        <Field label="Roles que revisan" hint="Unicos que ven las apps 'Aprobar/Rechazar sugerencia' en el menu de Apps (sobre el autor).">
          <DiscordPicker
            guildId={guildId}
            kind="role"
            multiple
            value={config.suggestionReviewRoleIds ?? []}
            onChange={(value) =>
              setConfig({ ...config, suggestionReviewRoleIds: value })
            }
            placeholder="Elegir roles..."
          />
        </Field>
        <Field label="Requiere revision del staff" hint="Activado: las sugerencias nuevas entran en cola 'En revision' y solo se publican cuando un revisor las aprueba.">
          <Button
            variant={config.suggestionReviewEnabled ? "primary" : "ghost"}
            onClick={() =>
              setConfig({
                ...config,
                suggestionReviewEnabled: !config.suggestionReviewEnabled,
              })
            }
            disabled={busy}
          >
            {config.suggestionReviewEnabled ? "Activada" : "Desactivada"}
          </Button>
        </Field>
        <Field label="Avisos por DM" hint="El bot avisa por DM cuando una sugerencia se publica o se decide. Apagado por defecto para evitar reportes de spam.">
          <Button
            variant={config.suggestionDmEnabled ? "primary" : "ghost"}
            onClick={() =>
              setConfig({
                ...config,
                suggestionDmEnabled: !config.suggestionDmEnabled,
              })
            }
            disabled={busy}
          >
            {config.suggestionDmEnabled ? "Activados" : "Apagados"}
          </Button>
        </Field>
      </div>
      <p className="text-meta">
        {config.suggestionPanelChannelId &&
        config.suggestionChannelId &&
        config.suggestionPanelMessageId
          ? "Setup listo: canal del boton, canal publico, canal de revision y embed configurados. Pulsa Configurar sugerencias para recrearlos si los borraste."
          : "Sin setup: pulsa Configurar sugerencias para crear la categoria, los canales y el boton."}
      </p>
    </Card>
  );
}

function ListTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [status, setStatus] = useState<SuggestionStatusValue | "">("");
  const [data, setData] = useState<SuggestionListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    const query = status ? `?status=${status}` : "";
    try {
      const result = await api.get<SuggestionListDTO>(
        `/api/guilds/${guildId}/suggestions${query}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar las sugerencias",
        String((err as Error).message),
      );
    }
  }, [guildId, status, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const decide = async (
    suggestion: SuggestionDTO,
    decision: "approve" | "reject",
  ) => {
    setBusy(true);
    try {
      await api.post(
        `/api/guilds/${guildId}/suggestions/${suggestion.id}/decide`,
        { decision },
      );
      await reload();
      if (decision === "reject") {
        toast.success("Sugerencia rechazada");
      } else if (suggestion.status === "IN_REVIEW") {
        toast.success("Sugerencia publicada");
      } else {
        toast.success("Sugerencia aprobada");
      }
    } catch (err) {
      toast.error("No se pudo decidir", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <div className="app-row" style={{ justifyContent: "space-between" }}>
        <span className="text-meta">{data?.total ?? 0} sugerencia(s)</span>
        <Tabs
          items={STATUS_TABS}
          value={status}
          onChange={setStatus}
          ariaLabel="Filtro de sugerencias"
        />
      </div>
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin sugerencias"
          description="Aun no hay sugerencias con ese filtro."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((suggestion) => (
            <Card key={suggestion.id} tight>
              <div
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12 }}
              >
                <div
                  className="app-row"
                  style={{ gap: 12, minWidth: 0, flex: 1 }}
                >
                  <DiscordUser
                    userId={suggestion.authorId}
                    name={suggestion.authorName}
                    avatarUrl={suggestion.authorAvatarUrl}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {suggestion.title}
                    </p>
                    <p className="text-body" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {suggestion.description || "(sin descripcion)"}
                    </p>
                  </div>
                </div>
                <span className={STATUS_CHIP[suggestion.status]}>
                  {statusLabel(suggestion.status)}
                </span>
              </div>
              <div className="app-row" style={{ justifyContent: "space-between", marginTop: 12 }}>
                <span className="text-meta">
                  {suggestion.upvotes} a favor / {suggestion.downvotes} en contra
                  {" · "}
                  {new Date(suggestion.createdAt).toLocaleString("es")}
                </span>
                {(suggestion.status === "PENDING" ||
                  suggestion.status === "IN_REVIEW") && (
                  <div className="app-row">
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void decide(suggestion, "reject")}
                      disabled={busy}
                    >
                      Rechazar
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void decide(suggestion, "approve")}
                      disabled={busy}
                    >
                      {suggestion.status === "IN_REVIEW" ? "Publicar" : "Aprobar"}
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
