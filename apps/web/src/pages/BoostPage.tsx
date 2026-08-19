import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { GuildConfigDTO } from "@central-dev/shared";
import { DEFAULT_BOOST_CARD } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { MessageEventEditor } from "../components/MessageEventEditor";
import { MessageTestPanel } from "../components/MessageTestPanel";
import { useToast } from "../lib/toast";

export function BoostPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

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

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      setConfig(updated);
      toast.success("Boosts guardado");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <h1 className="text-h1">Boosts</h1>
        <p className="text-body">
          Agradece a quien hace boost al servidor con un mensaje automatico en
          texto, embed o tarjeta de imagen.
        </p>
      </header>
      <Card
        title="Mensaje de boost"
        subtitle="Se envia cuando alguien boostea el servidor (primer boost o renovaciones de nivel 1/2/3 a nivel superior)."
      >
        <MessageEventEditor
          guildId={guildId ?? ""}
          enabled={config.boostEnabled}
          onEnabled={(value) => setConfig({ ...config, boostEnabled: value })}
          channelId={config.boostChannelId}
          onChannelId={(value) => setConfig({ ...config, boostChannelId: value })}
          message={config.boostMessage}
          onMessage={(value) => setConfig({ ...config, boostMessage: value })}
          ignoreBots={config.boostIgnoreBots}
          onIgnoreBots={(value) => setConfig({ ...config, boostIgnoreBots: value })}
          style={config.boostStyle}
          onStyle={(value) => setConfig({ ...config, boostStyle: value })}
          embed={config.boostEmbed}
          onEmbed={(value) => setConfig({ ...config, boostEmbed: value })}
          card={config.boostCard}
          onCard={(value) => setConfig({ ...config, boostCard: value })}
          cardDefaults={DEFAULT_BOOST_CARD}
          busy={busy}
          onSave={save}
        />
      </Card>
      <Card title="Enviar prueba" subtitle="Comprueba el resultado en un canal real.">
        <MessageTestPanel
          guildId={guildId ?? ""}
          kind="boost"
          title="Boost"
          defaultChannelId={config.boostChannelId}
        />
      </Card>
    </div>
  );
}