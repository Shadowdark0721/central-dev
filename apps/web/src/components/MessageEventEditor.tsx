import type {
  CardStyleDTO,
  EmbedStyleDTO,
  MessageStyle,
} from "@central-dev/shared";
import { Field, Input, TextArea } from "./Field";
import { DiscordPicker } from "./DiscordPicker";
import { Toggle } from "./Toggle";
import { MessageStylePicker } from "./MessageStylePicker";
import { VariableToolbar } from "./VariableToolbar";
import { EmbedBuilderFields } from "./EmbedBuilderFields";
import { CardStyleEditor } from "./CardStyleEditor";
import { Button } from "./Button";

export interface MessageEventEditorProps {
  guildId: string;
  enabled: boolean;
  onEnabled: (value: boolean) => void;
  channelId: string | null;
  onChannelId: (value: string | null) => void;
  message: string | null;
  onMessage: (value: string | null) => void;
  ignoreBots: boolean;
  onIgnoreBots: (value: boolean) => void;
  style: MessageStyle;
  onStyle: (value: MessageStyle) => void;
  embed: EmbedStyleDTO;
  onEmbed: (value: EmbedStyleDTO) => void;
  card: CardStyleDTO;
  onCard: (value: CardStyleDTO) => void;
  cardDefaults?: CardStyleDTO;
  busy: boolean;
  onSave: () => void;
}

export function MessageEventEditor({
  guildId,
  enabled,
  onEnabled,
  channelId,
  onChannelId,
  message,
  onMessage,
  ignoreBots,
  onIgnoreBots,
  style,
  onStyle,
  embed,
  onEmbed,
  card,
  onCard,
  cardDefaults,
  busy,
  onSave,
}: MessageEventEditorProps) {
  const insertInto = (placeholder: string) =>
    onMessage((message ?? "") + placeholder);
  const disabled = !enabled;

  return (
    <div className="app-stack" style={{ gap: 16 }}>
      <div className="app-grid app-grid--2">
        <Field label="Estado">
          <Toggle
            checked={enabled}
            onChange={onEnabled}
            label={enabled ? "Activado" : "Desactivado"}
          />
        </Field>
        <Field label="Canal del mensaje" hint="El bot envia el mensaje aqui.">
          <DiscordPicker
            guildId={guildId}
            kind="channel"
            channelTypes={["text", "news"]}
            value={channelId ?? ""}
            onChange={(value) => onChannelId(value || null)}
            placeholder="Elegir canal..."
            emptyLabel="Sin canal"
          />
        </Field>
      </div>

      <Field label="Mensaje de texto" hint="Se usa como texto simple o {content} del embed. Soporta placeholders.">
        <VariableToolbar onInsert={insertInto} />
        <TextArea
          rows={2}
          value={message ?? ""}
          onChange={(event) => onMessage(event.target.value)}
          placeholder="Ej: Bienvenido {{userMention}} a {{server}}!"
        />
      </Field>

      <div className="app-grid app-grid--2">
        <Field label="Ignorar bots">
          <Toggle
            checked={ignoreBots}
            onChange={onIgnoreBots}
            label={ignoreBots ? "Se ignora a los bots" : "Tambien se envia a bots"}
          />
        </Field>
      </div>

      <Field label="Estilo del mensaje" hint="Texto simple, embed enriquecido o tarjeta de imagen generada.">
        <MessageStylePicker value={style} onChange={onStyle} />
      </Field>

      {style === "EMBED" && (
        <EmbedBuilderFields guildId={guildId} value={embed} onChange={onEmbed} />
      )}
      {style === "CARD" && (
        <CardStyleEditor
          guildId={guildId}
          value={card}
          onChange={onCard}
          defaults={cardDefaults}
        />
      )}

      <div className="app-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="primary" onClick={onSave} loading={busy}>
          Guardar
        </Button>
      </div>
    </div>
  );
}