import type { EmbedStyleDTO } from "@central-dev/shared";
import { Field, Input, TextArea } from "./Field";
import { Button } from "./Button";
import { VariableToolbar } from "./VariableToolbar";
import { ImageUrlOrUpload } from "./ImageUrlOrUpload";

interface EmbedBuilderFieldsProps {
  guildId: string;
  value: EmbedStyleDTO;
  onChange: (value: EmbedStyleDTO) => void;
}

export function EmbedBuilderFields({
  guildId,
  value,
  onChange,
}: EmbedBuilderFieldsProps) {
  const set = <K extends keyof EmbedStyleDTO>(
    key: K,
    next: EmbedStyleDTO[K],
  ) => onChange({ ...value, [key]: next });

  const insertInto = (key: "authorName" | "title" | "description" | "footerText") => (
    placeholder: string,
  ) => set(key, value[key] + placeholder);

  const updateField = (index: number, patch: Partial<EmbedStyleDTO["fields"][number]>) => {
    const fields = value.fields.map((field, i) =>
      i === index ? { ...field, ...patch } : field,
    );
    set("fields", fields);
  };

  return (
    <div className="app-stack" style={{ gap: 14 }}>
      <div className="app-grid app-grid--2">
        <Field label="Color del borde">
          <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="color"
              className="color-input"
              value={value.color}
              onChange={(event) => set("color", event.target.value)}
              style={{ width: 48, height: 40, padding: 0, border: "1px solid var(--border-soft)", background: "none", cursor: "pointer" }}
            />
            <Input
              value={value.color}
              onChange={(event) => set("color", event.target.value)}
              style={{ flex: 1 }}
            />
          </div>
        </Field>
      </div>

      <div className="app-stack" style={{ gap: 6 }}>
        <Field label="Author name" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("authorName")} />
          <Input
            value={value.authorName}
            onChange={(event) => set("authorName", event.target.value)}
            placeholder="Central Dev"
          />
        </Field>
        <Field label="Author icon URL">
          <ImageUrlOrUpload
            guildId={guildId}
            value={value.authorIconUrl}
            onChange={(next) => set("authorIconUrl", next)}
          />
        </Field>
        <Field label="Author URL">
          <Input
            value={value.authorUrl}
            onChange={(event) => set("authorUrl", event.target.value)}
            placeholder="https://..."
          />
        </Field>
      </div>

      <div className="app-stack" style={{ gap: 6 }}>
        <Field label="Titulo" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("title")} />
          <Input
            value={value.title}
            onChange={(event) => set("title", event.target.value)}
            placeholder="Ej: WELCOME"
          />
        </Field>
        <Field label="Title URL">
          <Input
            value={value.titleUrl}
            onChange={(event) => set("titleUrl", event.target.value)}
            placeholder="https://..."
          />
        </Field>
        <Field label="Descripcion" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("description")} />
          <TextArea
            rows={3}
            value={value.description}
            onChange={(event) => set("description", event.target.value)}
            placeholder="Ej: Bienvenido {{userMention}} a {{server}}!"
          />
        </Field>
      </div>

      <div className="app-grid app-grid--2">
        <Field label="Thumbnail (esquina)">
          <ImageUrlOrUpload
            guildId={guildId}
            value={value.thumbnailUrl}
            onChange={(next) => set("thumbnailUrl", next)}
          />
        </Field>
        <Field label="Imagen grande">
          <ImageUrlOrUpload
            guildId={guildId}
            value={value.imageUrl}
            onChange={(next) => set("imageUrl", next)}
          />
        </Field>
      </div>

      <div className="app-stack" style={{ gap: 8 }}>
        <div className="app-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <span className="text-body" style={{ fontWeight: 600 }}>
            Campos (fields)
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              set("fields", [
                ...value.fields,
                { name: "", value: "", inline: false },
              ])
            }
          >
            + Agregar campo
          </Button>
        </div>
        {value.fields.length === 0 ? (
          <p className="text-meta">Sin campos. Agrega name/value/inline.</p>
        ) : (
          value.fields.map((field, index) => (
            <div
              key={`${field.name}-${index}`}
              className="card card--tight liquid-glass"
              style={{ padding: 12 }}
            >
              <div className="app-grid app-grid--2">
                <Field label={`Campo ${index + 1} name`}>
                  <Input
                    value={field.name}
                    onChange={(event) =>
                      updateField(index, { name: event.target.value })
                    }
                  />
                </Field>
                <Field label="Valor">
                  <Input
                    value={field.value}
                    onChange={(event) =>
                      updateField(index, { value: event.target.value })
                    }
                  />
                </Field>
              </div>
              <div className="app-row" style={{ gap: 12, justifyContent: "space-between", marginTop: 8 }}>
                <label className="app-row" style={{ gap: 6, alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={field.inline}
                    onChange={(event) =>
                      updateField(index, { inline: event.target.checked })
                    }
                  />
                  <span className="text-body" style={{ fontSize: 13 }}>Inline</span>
                </label>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    set(
                      "fields",
                      value.fields.filter((_, i) => i !== index),
                    )
                  }
                >
                  Quitar
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="app-stack" style={{ gap: 6 }}>
        <Field label="Footer texto" hint="Texto con placeholders">
          <VariableToolbar onInsert={insertInto("footerText")} />
          <Input
            value={value.footerText}
            onChange={(event) => set("footerText", event.target.value)}
          />
        </Field>
        <Field label="Footer icon URL">
          <ImageUrlOrUpload
            guildId={guildId}
            value={value.footerIconUrl}
            onChange={(next) => set("footerIconUrl", next)}
          />
        </Field>
        <label className="app-row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={value.timestamp}
            onChange={(event) => set("timestamp", event.target.checked)}
          />
          <span className="text-body">Mostrar timestamp (fecha actual)</span>
        </label>
      </div>
    </div>
  );
}