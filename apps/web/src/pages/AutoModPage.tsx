import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";
import { DiscordPicker } from "../components/DiscordPicker";

interface AutomodRuleRow {
  id: string;
  kind: "WORD" | "INVITE" | "FLOOD" | "CAPS" | "RECRUIT";
  pattern: string | null;
  action: "DELETE" | "WARN" | "TIMEOUT";
  threshold: number;
  durationMinutes: number;
  redirectChannelId: string | null;
  exemptChannelIds: string | null;
  responseMessage: string | null;
  enabled: boolean;
}

interface AutomodData {
  enabled: boolean;
  rules: AutomodRuleRow[];
}

const KIND_LABEL: Record<string, string> = {
  WORD: "Palabras prohibidas",
  INVITE: "Invitaciones a otros servers",
  FLOOD: "Flood de mensajes",
  CAPS: "Exceso de mayusculas",
  RECRUIT: "Reclutamiento fuera de canal",
};

const ACTION_LABEL: Record<string, string> = {
  DELETE: "Eliminar",
  WARN: "Advertir",
  TIMEOUT: "Timeout",
};

export function AutoModPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [data, setData] = useState<AutomodData | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [kind, setKind] = useState<AutomodRuleRow["kind"]>("WORD");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<AutomodRuleRow["action"]>("DELETE");
  const [threshold, setThreshold] = useState("5");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [redirectChannelId, setRedirectChannelId] = useState("");
  const [exemptChannels, setExemptChannels] = useState<string[]>([]);
  const [responseMessage, setResponseMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const value = await api.get<AutomodData>(`/api/guilds/${guildId}/automod`);
      setData(value);
      setEnabled(value.enabled);
    } catch {
      setData({ enabled: false, rules: [] });
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async () => {
    setBusy(true);
    try {
      await api.put(`/api/guilds/${guildId}/automod`, { enabled: !enabled });
      toast.success(enabled ? "AutoMod desactivado." : "AutoMod activado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar.");
    } finally {
      setBusy(false);
    }
  };

  const addRule = async () => {
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/automod/rules`, {
        kind,
        pattern: kind === "WORD" || kind === "RECRUIT" ? pattern : undefined,
        action,
        threshold: kind === "FLOOD" || kind === "CAPS" ? Number(threshold) : undefined,
        durationMinutes: Number(durationMinutes) || 60,
        redirectChannelId: kind === "RECRUIT" ? redirectChannelId : undefined,
        exemptChannelIds: kind === "RECRUIT" ? exemptChannels.join(",") : undefined,
        responseMessage: kind === "RECRUIT" ? responseMessage : undefined,
      });
      toast.success("Regla agregada.");
      setPattern("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo agregar la regla.");
    } finally {
      setBusy(false);
    }
  };

  const removeRule = async (ruleId: string) => {
    try {
      await api.del(`/api/guilds/${guildId}/automod/rules/${ruleId}`);
      toast.success("Regla eliminada.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
    }
  };

  if (data === null) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 320 }}>
        <Spinner />
      </div>
    );
  }

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Card
        title="AutoMod"
        subtitle="Moderacion automatica por reglas. Staff y owner quedan exentos. Las sanciones se registran en auditoria."
      >
        <div className="app-row" style={{ gap: 14, alignItems: "center" }}>
          <label className="switch">
            <input
              type="checkbox"
              checked={enabled}
              onChange={() => void toggle()}
            />
            <span className="switch__slider" />
          </label>
          <span className="card-title" style={{ fontSize: 14 }}>
            {enabled ? "AutoMod activo" : "AutoMod apagado"}
          </span>
        </div>
      </Card>

      <Card
        title="Nueva regla"
        subtitle="Las reglas de palabra y de reclutamiento aceptan varias frases separadas por coma."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          <Field label="Tipo de regla" required>
            <Select
              className="input"
              value={kind}
              onChange={(event) => setKind(event.target.value as AutomodRuleRow["kind"])}
            >
              <option value="WORD">Palabras prohibidas</option>
              <option value="INVITE">Invitaciones</option>
              <option value="FLOOD">Flood</option>
              <option value="CAPS">Mayusculas</option>
              <option value="RECRUIT">Reclutamiento fuera de canal</option>
            </Select>
          </Field>
          {kind !== "RECRUIT" && (
            <Field label="Accion" required>
              <Select
                className="input"
                value={action}
                onChange={(event) => setAction(event.target.value as AutomodRuleRow["action"])}
              >
                <option value="DELETE">Eliminar mensaje</option>
                <option value="WARN">Eliminar + advertir</option>
                <option value="TIMEOUT">Eliminar + timeout</option>
              </Select>
            </Field>
          )}
          {(kind === "WORD" || kind === "RECRUIT") && (
            <Field
              label={
                kind === "RECRUIT"
                  ? "Frases que detecta (separadas por coma)"
                  : "Palabras (separadas por coma)"
              }
              required={kind === "WORD"}
            >
              <Input
                value={pattern}
                placeholder={
                  kind === "RECRUIT"
                    ? "ej: busco equipo, busco gente para un proyecto"
                    : "ej: palabra1, palabra2"
                }
                onChange={(event) => setPattern(event.target.value)}
              />
            </Field>
          )}
          {kind === "RECRUIT" && (
            <Field label="Canal correcto" required>
              <DiscordPicker
                guildId={guildId}
                kind="channel"
                channelTypes={["text", "news", "forum"]}
                value={redirectChannelId}
                onChange={setRedirectChannelId}
                placeholder="Canal de busqueda de equipo"
              />
            </Field>
          )}
          {kind === "RECRUIT" && (
            <Field label="Canales exentos (donde si se puede buscar equipo)">
              <DiscordPicker
                guildId={guildId}
                kind="channel"
                multiple
                channelTypes={["text", "news", "forum"]}
                value={exemptChannels}
                onChange={setExemptChannels}
                placeholder="Agregar canales exentos"
              />
            </Field>
          )}
          {kind === "RECRUIT" && (
            <Field label="Mensaje del aviso (usa {channel})">
              <Input
                value={responseMessage}
                placeholder="Para buscar equipo usa {channel}."
                onChange={(event) => setResponseMessage(event.target.value)}
              />
            </Field>
          )}
          {(kind === "FLOOD" || kind === "CAPS") && (
            <Field
              label={kind === "FLOOD" ? "Mensajes en 10 segundos" : "Porcentaje de mayusculas"}
              required
            >
              <Input
                type="number"
                min={2}
                max={50}
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
              />
            </Field>
          )}
          {action === "TIMEOUT" && (
            <Field label="Duracion del timeout (minutos)">
              <Input
                type="number"
                min={1}
                max={40320}
                value={durationMinutes}
                onChange={(event) => setDurationMinutes(event.target.value)}
              />
            </Field>
          )}
        </div>
        <div style={{ marginTop: 16 }}>
          <Button variant="primary" onClick={() => void addRule()} loading={busy}>
            Agregar regla
          </Button>
        </div>
      </Card>

      <Card title="Reglas activas" subtitle={`${data.rules.length} configuradas.`}>
        {data.rules.length === 0 ? (
          <EmptyState
            title="Sin reglas"
            description="Agrega la primera regla arriba para empezar a moderar."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {data.rules.map((rule) => (
              <div key={rule.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {KIND_LABEL[rule.kind] ?? rule.kind}
                    </span>
                    <span className="chip chip--info">{ACTION_LABEL[rule.action] ?? rule.action}</span>
                    {!rule.enabled && <span className="chip chip--danger">Desactivada</span>}
                  </div>
                  <div className="text-meta">
                    {rule.kind === "WORD" && `Patron: ${rule.pattern}`}
                    {rule.kind === "RECRUIT" &&
                      `Frases: ${rule.pattern ?? "predeterminadas"}`}
                    {rule.kind === "RECRUIT" &&
                      ` · Dirige a: ${rule.redirectChannelId ? `<#${rule.redirectChannelId}>` : "sin canal"}`}
                    {rule.kind === "RECRUIT" &&
                      ` · Exentos: ${(rule.exemptChannelIds ?? "").split(",").filter(Boolean).length}`}
                    {rule.kind === "FLOOD" && `Umbral: ${rule.threshold} mensajes / 10s`}
                    {rule.kind === "CAPS" && `Umbral: ${rule.threshold}% mayusculas`}
                    {rule.kind === "INVITE" && "Cualquier invitacion a otro servidor"}
                    {rule.action === "TIMEOUT" && ` · Timeout ${rule.durationMinutes} min`}
                  </div>
                </div>
                <Button size="sm" variant="danger" onClick={() => void removeRule(rule.id)}>
                  Quitar
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
