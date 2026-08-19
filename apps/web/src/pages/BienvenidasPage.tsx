import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { GuildConfigDTO } from "@central-dev/shared";
import { DEFAULT_GOODBYE_CARD, DEFAULT_WELCOME_CARD } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Tabs, type TabItem } from "../components/Tabs";
import { MessageEventEditor } from "../components/MessageEventEditor";
import { MessageTestPanel } from "../components/MessageTestPanel";
import { useToast } from "../lib/toast";

type Tab = "welcome" | "goodbye";

const TABS: TabItem<Tab>[] = [
  { id: "welcome", label: "Bienvenida" },
  { id: "goodbye", label: "Despedida" },
];

export function BienvenidasPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<Tab>("welcome");
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!guildId) return;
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

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <h1 className="text-h1">Bienvenidas</h1>
        <p className="text-body">
          Mensajes de bienvenida y despedida para tu servidor. Cada uno puede ser
          texto simple, embed enriquecido o tarjeta de imagen generada.
        </p>
      </header>
      <Tabs items={TABS} value={tab} onChange={setTab} ariaLabel="Bienvenida o despedida" />
      {tab === "welcome" ? (
        <WelcomeTab guildId={guildId ?? ""} config={config} onChange={setConfig} />
      ) : (
        <GoodbyeTab guildId={guildId ?? ""} config={config} onChange={setConfig} />
      )}
    </div>
  );
}

function WelcomeTab({
  guildId,
  config,
  onChange,
}: {
  guildId: string;
  config: GuildConfigDTO;
  onChange: (value: GuildConfigDTO) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      onChange(updated);
      toast.success("Bienvenida guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack" style={{ gap: 16 }}>
      <Card
        title="Mensaje de bienvenida"
        subtitle="Lo recibe cada miembro nuevo (o el bot, si no se ignoran)."
      >
        <MessageEventEditor
          guildId={guildId}
          enabled={config.welcomeEnabled}
          onEnabled={(value) => onChange({ ...config, welcomeEnabled: value })}
          channelId={config.welcomeChannelId}
          onChannelId={(value) => onChange({ ...config, welcomeChannelId: value })}
          message={config.welcomeServerMessage}
          onMessage={(value) => onChange({ ...config, welcomeServerMessage: value })}
          ignoreBots={config.welcomeIgnoreBots}
          onIgnoreBots={(value) => onChange({ ...config, welcomeIgnoreBots: value })}
          style={config.welcomeStyle}
          onStyle={(value) => onChange({ ...config, welcomeStyle: value })}
          embed={config.welcomeEmbed}
          onEmbed={(value) => onChange({ ...config, welcomeEmbed: value })}
          card={config.welcomeCard}
          onCard={(value) => onChange({ ...config, welcomeCard: value })}
          cardDefaults={DEFAULT_WELCOME_CARD}
          busy={busy}
          onSave={save}
        />
      </Card>
      <Card title="Enviar prueba" subtitle="Comprueba el resultado en un canal real.">
        <MessageTestPanel
          guildId={guildId}
          kind="welcome"
          title="Bienvenida"
          defaultChannelId={config.welcomeChannelId}
        />
      </Card>
    </div>
  );
}

function GoodbyeTab({
  guildId,
  config,
  onChange,
}: {
  guildId: string;
  config: GuildConfigDTO;
  onChange: (value: GuildConfigDTO) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      onChange(updated);
      toast.success("Despedida guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack" style={{ gap: 16 }}>
      <Card
        title="Mensaje de despedida"
        subtitle="Lo recibe cada miembro que abandona el servidor (si no se ignoran los bots)."
      >
        <MessageEventEditor
          guildId={guildId}
          enabled={config.goodbyeEnabled}
          onEnabled={(value) => onChange({ ...config, goodbyeEnabled: value })}
          channelId={config.goodbyeChannelId}
          onChannelId={(value) => onChange({ ...config, goodbyeChannelId: value })}
          message={config.goodbyeMessage}
          onMessage={(value) => onChange({ ...config, goodbyeMessage: value })}
          ignoreBots={config.goodbyeIgnoreBots}
          onIgnoreBots={(value) => onChange({ ...config, goodbyeIgnoreBots: value })}
          style={config.goodbyeStyle}
          onStyle={(value) => onChange({ ...config, goodbyeStyle: value })}
          embed={config.goodbyeEmbed}
          onEmbed={(value) => onChange({ ...config, goodbyeEmbed: value })}
          card={config.goodbyeCard}
          onCard={(value) => onChange({ ...config, goodbyeCard: value })}
          cardDefaults={DEFAULT_GOODBYE_CARD}
          busy={busy}
          onSave={save}
        />
      </Card>
      <Card title="Enviar prueba" subtitle="Comprueba el resultado en un canal real.">
        <MessageTestPanel
          guildId={guildId}
          kind="goodbye"
          title="Despedida"
          defaultChannelId={config.goodbyeChannelId}
        />
      </Card>
    </div>
  );
}