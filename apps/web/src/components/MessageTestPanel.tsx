import { useState } from "react";
import type { MessageStyle } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Button } from "./Button";
import { Field, Input } from "./Field";
import { DiscordPicker } from "./DiscordPicker";
import { useToast } from "../lib/toast";

type MessageKind = "welcome" | "goodbye" | "boost";

interface MessageTestPanelProps {
  guildId: string;
  kind: MessageKind;
  title: string;
  defaultChannelId: string | null;
}

export function MessageTestPanel({
  guildId,
  kind,
  title,
  defaultChannelId,
}: MessageTestPanelProps) {
  const toast = useToast();
  const [channelId, setChannelId] = useState(defaultChannelId ?? "");
  const [userId, setUserId] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const target = channelId || defaultChannelId;
    if (!target) {
      toast.error("No hay canal", "Configura un canal de destino o elige uno para la prueba.");
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; error?: string }>(
        `/api/guilds/${guildId}/messages/preview`,
        {
          kind,
          channelId: target,
          userId: userId.trim() || undefined,
        },
      );
      if (!result.ok) {
        toast.error(
          "No se pudo enviar la prueba",
          result.error ?? "El bot rechazo el envio.",
        );
        return;
      }
      toast.success(
        "Prueba enviada",
        `Mensaje de prueba de ${title} enviado al canal. Busca el prefijo [PRUEBA].`,
      );
    } catch (err) {
      toast.error("No se pudo enviar la prueba", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack" style={{ gap: 10 }}>
      <p className="text-body" style={{ fontSize: 13 }}>
        {title} se envia con la config actual a un canal real para que veas el resultado
        exacto (incluye la tarjeta PNG si el estilo es de tarjeta).
      </p>
      <div className="app-grid app-grid--2">
        <Field
          label="Canal para la prueba"
          hint={defaultChannelId ? "Por defecto usa el canal configurado." : "Sin canal configurado, elige uno."}
        >
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={channelId}
            onChange={setChannelId}
            placeholder={defaultChannelId ? "Usar canal configurado" : "Elegir canal para la prueba..."}
          />
        </Field>
        <Field label="ID de usuario Discord (opcional)" hint="Si se deja vacio, usa el usuario del admin logueado.">
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="Snowflake (18-20 digitos)"
            inputMode="numeric"
          />
        </Field>
      </div>
      <div>
        <Button variant="primary" onClick={send} loading={busy}>
          Enviar prueba
        </Button>
      </div>
    </div>
  );
}