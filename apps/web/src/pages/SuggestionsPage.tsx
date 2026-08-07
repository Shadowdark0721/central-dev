import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  GuildConfigDTO,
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
  { id: "APPROVED", label: "Aprobadas" },
  { id: "REJECTED", label: "Rechazadas" },
];

const STATUS_CHIP: Record<SuggestionStatusValue, string> = {
  PENDING: "chip chip--warn",
  APPROVED: "chip chip--success",
  REJECTED: "chip chip--danger",
};

function statusLabel(status: SuggestionStatusValue): string {
  if (status === "APPROVED") return "Aprobada";
  if (status === "REJECTED") return "Rechazada";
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
          La comunidad propone ideas, vota con botones y el staff las aprueba o
          rechaza desde Discord.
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

  return (
    <Card
      title="Canal y roles de sugerencias"
      subtitle="El canal restringe donde se puede crear con /sugerencia. Los roles de review ven y usan aprobar/rechazar (slash y botones)."
      actions={
        <Button variant="primary" onClick={save} loading={busy}>
          Guardar configuracion
        </Button>
      }
    >
      <div className="app-grid app-grid--2">
        <Field label="Canal de sugerencias" hint="Solo aqui se puede publicar con /sugerencia crear.">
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
        <Field label="Roles que revisan" hint="Unicos que pueden aprobar o rechazar sugerencias (slash y botones del embed).">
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
      </div>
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
    suggestionId: string,
    decision: "approve" | "reject",
  ) => {
    setBusy(true);
    try {
      await api.post(
        `/api/guilds/${guildId}/suggestions/${suggestionId}/decide`,
        { decision },
      );
      await reload();
      toast.success(
        decision === "approve" ? "Sugerencia aprobada" : "Sugerencia rechazada",
      );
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
                {suggestion.status === "PENDING" && (
                  <div className="app-row">
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void decide(suggestion.id, "reject")}
                      disabled={busy}
                    >
                      Rechazar
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void decide(suggestion.id, "approve")}
                      disabled={busy}
                    >
                      Aprobar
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
