import { MESSAGE_STYLE_VALUES, type MessageStyle } from "@central-dev/shared";

const STYLE_LABELS: Record<MessageStyle, string> = {
  TEXT: "Texto Simple",
  EMBED: "Embed Enriquecido",
  CARD: "Tarjeta con Imagen",
};

interface MessageStylePickerProps {
  value: MessageStyle;
  onChange: (value: MessageStyle) => void;
}

export function MessageStylePicker({
  value,
  onChange,
}: MessageStylePickerProps) {
  return (
    <div className="tabs" role="radiogroup" aria-label="Estilo del mensaje">
      {MESSAGE_STYLE_VALUES.map((style) => (
        <button
          key={style}
          type="button"
          role="radio"
          aria-checked={value === style}
          className={`tabs__item ${value === style ? "tabs__item--active" : ""}`}
          onClick={() => onChange(style)}
        >
          {STYLE_LABELS[style]}
        </button>
      ))}
    </div>
  );
}