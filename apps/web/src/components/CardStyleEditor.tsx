import { useEffect, useState } from "react";
import { CARD_FONT_VALUES, type CardFont, type CardStyleDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Field, Input } from "./Field";
import { Button } from "./Button";
import { VariableToolbar } from "./VariableToolbar";
import { ImageUrlOrUpload } from "./ImageUrlOrUpload";
import { Toggle } from "./Toggle";
import { Select } from "./Select";

const FONT_LABELS: Record<CardFont, string> = {
  POPPINS: "Poppins (moderna)",
  MONTSERRAT: "Montserrat (limpia)",
  SPACE_GROTESK: "Space Grotesk (tecnica)",
  IMPACT: "Impact (condensada)",
};

interface CardStyleEditorProps {
  guildId: string;
  value: CardStyleDTO;
  onChange: (value: CardStyleDTO) => void;
}

function colorSwatchProps(value: string) {
  return {
    type: "color" as const,
    className: "color-input",
    value,
    style: {
      width: 48,
      height: 40,
      padding: 0,
      border: "1px solid var(--border-soft)",
      background: "none",
      cursor: "pointer" as const,
    },
  };
}

export function CardStyleEditor({
  guildId,
  value,
  onChange,
}: CardStyleEditorProps) {
  const set = <K extends keyof CardStyleDTO>(key: K, next: CardStyleDTO[K]) =>
    onChange({ ...value, [key]: next });

  const num = (key: "avatarBorderWidth" | "avatarSize" | "overlayOpacity" | "width" | "height") => (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => set(key, Number(event.target.value) || 0);

  const insertInto = (key: "title" | "subtitle") => (placeholder: string) =>
    set(key, value[key] + placeholder);

  return (
    <div className="app-stack" style={{ gap: 14 }}>
      <div className="app-grid app-grid--2">
        <Field label="Mostrar avatar">
          <Toggle
            checked={value.showAvatar}
            onChange={(next) => set("showAvatar", next)}
            label={value.showAvatar ? "Avatar visible" : "Avatar oculto"}
          />
        </Field>
        <Field label="Fuente">
          <Select
            className="select"
            value={value.font}
            onChange={(event) => set("font", event.target.value as CardFont)}
          >
            {CARD_FONT_VALUES.map((font) => (
              <option key={font} value={font}>
                {FONT_LABELS[font]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Avatar border color">
          <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <input {...colorSwatchProps(value.avatarBorderColor)} onChange={(event) => set("avatarBorderColor", event.target.value)} />
            <Input value={value.avatarBorderColor} onChange={(event) => set("avatarBorderColor", event.target.value)} style={{ flex: 1 }} />
          </div>
        </Field>
        <Field label="Avatar border width (px)">
          <Input type="number" min={0} max={20} value={value.avatarBorderWidth} onChange={num("avatarBorderWidth")} />
        </Field>
        <Field label="Avatar size (px)">
          <Input type="number" min={16} max={512} value={value.avatarSize} onChange={num("avatarSize")} />
        </Field>
      </div>

      <div className="app-grid app-grid--2">
        <Field label="Color del texto">
          <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <input {...colorSwatchProps(value.textColor)} onChange={(event) => set("textColor", event.target.value)} />
            <Input value={value.textColor} onChange={(event) => set("textColor", event.target.value)} style={{ flex: 1 }} />
          </div>
        </Field>
        <Field label="Color de fondo solido">
          <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <input {...colorSwatchProps(value.backgroundColor)} onChange={(event) => set("backgroundColor", event.target.value)} />
            <Input value={value.backgroundColor} onChange={(event) => set("backgroundColor", event.target.value)} style={{ flex: 1 }} />
          </div>
        </Field>
      </div>

      <Field label="Imagen de fondo">
        <ImageUrlOrUpload
          guildId={guildId}
          value={value.backgroundImageUrl}
          onChange={(next) => set("backgroundImageUrl", next)}
        />
      </Field>

      <div className="app-grid app-grid--2">
        <Field label="Color de superposicion">
          <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <input {...colorSwatchProps(value.overlayColor)} onChange={(event) => set("overlayColor", event.target.value)} />
            <Input value={value.overlayColor} onChange={(event) => set("overlayColor", event.target.value)} style={{ flex: 1 }} />
          </div>
        </Field>
        <Field label={`Intensidad de superposicion (${value.overlayOpacity}%)`}>
          <Input type="number" min={0} max={100} value={value.overlayOpacity} onChange={num("overlayOpacity")} />
        </Field>
        <Field label="Titulo de la tarjeta" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("title")} />
          <Input value={value.title} onChange={(event) => set("title", event.target.value)} placeholder="WELCOME" />
        </Field>
        <Field label="Subtitulo" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("subtitle")} />
          <Input value={value.subtitle} onChange={(event) => set("subtitle", event.target.value)} placeholder="Gracias por unirte a {{server}}" />
        </Field>
        <Field label="Mostrar linea de username">
          <Toggle
            checked={value.showUsernameLine}
            onChange={(next) => set("showUsernameLine", next)}
            label={value.showUsernameLine ? "Username visible" : "Username oculto"}
          />
        </Field>
        <Field label="Ancho / alto canvas (px)">
          <div className="app-row" style={{ gap: 8 }}>
            <Input type="number" min={320} max={1024} value={value.width} onChange={num("width")} />
            <Input type="number" min={160} max={768} value={value.height} onChange={num("height")} />
          </div>
        </Field>
      </div>

      <div className="app-stack" style={{ gap: 8 }}>
        <div className="app-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <span className="text-body" style={{ fontWeight: 600 }}>
            Preview PNG (mismo motor que Discord)
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              onChange({
                showAvatar: true,
                avatarBorderColor: "#5865F2",
                avatarBorderWidth: 3,
                avatarSize: 128,
                font: "POPPINS",
                textColor: "#ffffff",
                backgroundColor: "#000000",
                backgroundImageUrl: "",
                overlayColor: "#000000",
                overlayOpacity: 40,
                title: "WELCOME",
                subtitle: "",
                showUsernameLine: true,
                width: 800,
                height: 450,
              })
            }
          >
            Restaurar defaults
          </Button>
        </div>
        <CardPngPreview guildId={guildId} value={value} />
      </div>
    </div>
  );
}

function CardPngPreview({
  guildId,
  value,
}: {
  guildId: string;
  value: CardStyleDTO;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { width, height } = value;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      api
        .post<{ dataUrl?: string | null; error?: string }>(
          `/api/guilds/${guildId}/messages/card-preview`,
          {
            card: value,
            username: "tu-usuario",
            server: "Servidor",
            memberCount: 100,
            boost: 1,
          },
        )
        .then((result) => {
          if (cancelled) return;
          if (!result.dataUrl) {
            setDataUrl(null);
            setError(result.error ?? "Sin imagen");
            return;
          }
          setDataUrl(result.dataUrl);
          setError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setDataUrl(null);
          setError(String((err as Error).message));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [guildId, value]);

  return (
    <div
      className="card liquid-glass"
      style={{
        width: "100%",
        overflow: "hidden",
        position: "relative",
        aspectRatio: `${width} / ${height}`,
        maxHeight: 320,
        display: "grid",
        placeItems: "center",
        background: "#0b0b0f",
      }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt="Preview de tarjeta"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
          }}
        />
      ) : (
        <p className="text-body" style={{ fontSize: 13, opacity: 0.75, padding: 16, textAlign: "center" }}>
          {loading ? "Renderizando PNG..." : error ?? "Sin preview"}
        </p>
      )}
    </div>
  );
}