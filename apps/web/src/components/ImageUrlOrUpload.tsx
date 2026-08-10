import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api-client";
import { Button } from "./Button";
import { useToast } from "../lib/toast";

interface ImageUrlOrUploadProps {
  guildId: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function ImageUrlOrUpload({
  guildId,
  value,
  onChange,
  placeholder = "https://...",
}: ImageUrlOrUploadProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (value) return;
  }, [value]);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const result = await api.upload<{ url: string }>(
        `/api/guilds/${guildId}/assets`,
        file,
        file.name,
      );
      onChange(result.url);
      toast.success("Imagen subida", "URL guardada en el campo.");
    } catch (err) {
      toast.error(
        "No se pudo subir la imagen",
        String((err as Error).message),
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="app-stack" style={{ gap: 8 }}>
      <div className="app-row" style={{ gap: 8, alignItems: "center" }}>
        <input
          className="input"
          style={{ flex: 1 }}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
        {value ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label="Quitar imagen"
            onClick={() => onChange("")}
          >
            x
          </Button>
        ) : null}
      </div>
      <div className="app-row" style={{ gap: 12, alignItems: "center" }}>
        <Button
          size="sm"
          variant="ghost"
          loading={uploading}
          onClick={() => inputRef.current?.click()}
        >
          Subir archivo
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          style={{ display: "none" }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
            event.target.value = "";
          }}
        />
        {value ? (
          <a href={value} target="_blank" rel="noreferrer" className="text-meta">
            Abrir imagen
          </a>
        ) : (
          <span className="text-meta">URL o sube un archivo (max 5MB)</span>
        )}
      </div>
    </div>
  );
}