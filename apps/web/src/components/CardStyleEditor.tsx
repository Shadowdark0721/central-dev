import { CARD_FONT_VALUES, type CardFont, type CardStyleDTO } from "@central-dev/shared";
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
            Preview aproximado (CSS, no es el PNG real)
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
        <CardCssPreview value={value} />
      </div>
    </div>
  );
}

export function CardCssPreview({ value }: { value: CardStyleDTO }) {
  const { width, height } = value;
  const font = value.font.toLowerCase().replace("_", " ");
  return (
    <div
      className="card liquid-glass"
      style={{
        width: "100%",
        overflow: "hidden",
        position: "relative",
        aspectRatio: `${width} / ${height}`,
        maxHeight: 320,
        backgroundImage: value.backgroundImageUrl
          ? `url(${value.backgroundImageUrl})`
          : undefined,
        backgroundColor: value.backgroundColor,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: value.overlayColor,
          opacity: value.overlayOpacity / 100,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          textAlign: "center",
          padding: 24,
          color: value.textColor,
          fontFamily: `'${font.replace("_", " ")}', Inter, sans-serif`,
        }}
      >
        {value.showAvatar ? (
          <div
            style={{
              width: value.avatarSize,
              height: value.avatarSize,
              borderRadius: "50%",
              border: `${value.avatarBorderWidth}px solid ${value.avatarBorderColor}`,
              background:
                "linear-gradient(135deg, #5865F2 0%, #eb459e 100%)",
              display: "grid",
              placeItems: "center",
              fontSize: Math.round(value.avatarSize / 2),
              fontWeight: 800,
              lineHeight: 1,
            }}
          >
            ?
          </div>
        ) : null}
        <div style={{ fontSize: Math.max(18, Math.round(width / 14)), fontWeight: 800, lineHeight: 1.1 }}>
          {value.title || "TITULO"}
        </div>
        {value.showUsernameLine ? (
          <div
            style={{
              fontSize: Math.max(13, Math.round(width / 32)),
              opacity: 0.85,
              fontWeight: 600,
            }}
          >
            @tu-usuario
          </div>
        ) : null}
        {value.subtitle ? (
          <div style={{ fontSize: Math.max(13, Math.round(width / 36)), opacity: 0.7 }}>
            {value.subtitle}
          </div>
        ) : null}
      </div>
    </div>
  );
}