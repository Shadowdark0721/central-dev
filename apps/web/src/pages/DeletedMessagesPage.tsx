import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  DeletedMessageDTO,
  DeletedMessageListDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { useToast } from "../lib/toast";
import { Card } from "../components/Card";
import { Input } from "../components/Field";
import { Button } from "../components/Button";
import { Select } from "../components/Select";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";
import { DiscordUser } from "../components/DiscordUser";

const PAGE_SIZE = 20;

interface Filters {
  authorId: string;
  channelId: string;
  from: string;
  to: string;
  saved: string;
  kind: string;
}

const EMPTY_FILTERS: Filters = {
  authorId: "",
  channelId: "",
  from: "",
  to: "",
  saved: "all",
  kind: "all",
};

function AttachmentList({ attachments }: { attachments: unknown[] }) {
  const items = attachments as {
    name?: string;
    url?: string;
    contentType?: string | null;
  }[];
  if (items.length === 0) {
    return null;
  }
  const isImage = (item: { contentType?: string | null; url?: string }) =>
    (item.contentType?.startsWith("image/") ?? false) || /\.(png|jpe?g|gif|webp)$/i.test(item.url ?? "");
  return (
    <div className="app-stack" style={{ gap: 6 }}>
      {items.map((item) =>
        isImage(item) && item.url ? (
          <a key={item.url} href={item.url} target="_blank" rel="noreferrer">
            <img
              src={item.url}
              alt={item.name ?? "adjunto"}
              style={{
                maxWidth: 320,
                maxHeight: 240,
                borderRadius: 8,
                display: "block",
              }}
            />
          </a>
        ) : (
          <a
            key={item.url ?? item.name ?? "adjunto"}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="text-body"
            style={{ fontSize: 13, overflowWrap: "anywhere", wordBreak: "break-word" }}
          >
            {item.name ?? item.url}
          </a>
        ),
      )}
    </div>
  );
}

function StickerList({ stickers }: { stickers: unknown[] }) {
  const items = stickers as { name?: string; url?: string }[];
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
      {items.map((sticker) =>
        sticker.url ? (
          <img
            key={sticker.url}
            src={sticker.url}
            alt={sticker.name ?? "sticker"}
            style={{ width: 64, height: 64, borderRadius: 8 }}
          />
        ) : (
          <span key={sticker.name} className="text-meta" style={{ fontSize: 12 }}>
            {sticker.name}
          </span>
        ),
      )}
    </div>
  );
}

function EmbedCard({ embed }: { embed: Record<string, unknown> }) {
  const title =
    typeof embed.title === "string" ? embed.title : undefined;
  const description =
    typeof embed.description === "string" ? embed.description : undefined;
  const url = typeof embed.url === "string" ? embed.url : undefined;
  const imageUrl =
    typeof embed.imageUrl === "string" ? embed.imageUrl : undefined;
  const videoUrl =
    typeof embed.videoUrl === "string" ? embed.videoUrl : undefined;
  const thumbnailUrl =
    typeof embed.thumbnailUrl === "string" ? embed.thumbnailUrl : undefined;
  const authorName =
    typeof embed.authorName === "string" ? embed.authorName : undefined;
  const providerName =
    typeof embed.providerName === "string" ? embed.providerName : undefined;
  const fields = Array.isArray(embed.fields)
    ? (embed.fields as { name?: unknown; value?: unknown; inline?: unknown }[])
        .filter(
          (field) =>
            typeof field.name === "string" && typeof field.value === "string",
        )
        .map((field) => ({
          name: field.name as string,
          value: field.value as string,
          inline: field.inline === true,
        }))
    : [];

  return (
    <div
      style={{
        borderLeft: "3px solid var(--text-faint)",
        padding: "6px 10px",
        borderRadius: 4,
        background: "var(--bg-elevated)",
      }}
    >
      <div className="app-stack" style={{ gap: 4 }}>
        {(authorName || providerName) && (
          <span className="text-meta" style={{ fontSize: 12 }}>
            {authorName ?? providerName}
          </span>
        )}
        {title &&
          (url ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-body"
              style={{ fontWeight: 600, overflowWrap: "anywhere", wordBreak: "break-word" }}
            >
              {title}
            </a>
          ) : (
            <span className="text-body" style={{ fontWeight: 600 }}>
              {title}
            </span>
          ))}
        {description && (
          <span
            className="text-body"
            style={{ fontSize: 13, overflowWrap: "anywhere", wordBreak: "break-word" }}
          >
            {description}
          </span>
        )}
        {fields.map((field) => (
          <div key={field.name} className="app-stack" style={{ gap: 2 }}>
            <span className="text-meta" style={{ fontSize: 12 }}>
              {field.name}
            </span>
            <span
              className="text-body"
              style={{ fontSize: 13, overflowWrap: "anywhere", wordBreak: "break-word" }}
            >
              {field.value}
            </span>
          </div>
        ))}
        {(imageUrl || videoUrl || thumbnailUrl) && (
          <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
            {videoUrl && (
              <video
                src={videoUrl}
                controls
                style={{ maxWidth: 320, maxHeight: 240, borderRadius: 8 }}
              />
            )}
            {imageUrl && (
              <img
                src={imageUrl}
                alt="embed"
                style={{ maxWidth: 320, maxHeight: 240, borderRadius: 8 }}
              />
            )}
            {thumbnailUrl && (
              <img
                src={thumbnailUrl}
                alt="thumbnail"
                style={{ width: 64, height: 64, borderRadius: 8 }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmbedList({ embeds }: { embeds: unknown[] }) {
  const items = embeds as Record<string, unknown>[];
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="app-stack" style={{ gap: 6 }}>
      {items.map((embed, index) => (
        <EmbedCard key={index} embed={embed} />
      ))}
    </div>
  );
}

function DeletedMessageRow({
  entry,
  busy,
  onDelete,
  onToggleSave,
}: {
  entry: DeletedMessageDTO;
  busy: boolean;
  onDelete: (id: string) => void;
  onToggleSave: (id: string, saved: boolean) => void;
}) {
  const isBulk = entry.kind === "BULK";
  return (
    <Card tight>
      <div className="app-stack" style={{ gap: 10, minWidth: 0 }}>
        <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
          <span className={entry.saved ? "chip chip--success" : "chip"}>
            {isBulk && entry.bulkCount
              ? `Borrado masivo (${entry.bulkCount})`
              : "Borrado simple"}
          </span>
          {entry.saved && <span className="chip chip--success">Guardado</span>}
          <span className="text-meta" style={{ fontSize: 12 }}>
            {new Date(entry.createdAt).toLocaleString("es")}
          </span>
          <span className="text-meta" style={{ fontSize: 12 }}>
            Expira: {new Date(entry.expiresAt).toLocaleString("es")}
          </span>
        </div>

        <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
          {entry.authorId ? (
            <DiscordUser
              userId={entry.authorId}
              name={entry.authorName}
              avatarUrl={entry.authorAvatarUrl}
              size="sm"
              monoId={false}
            />
          ) : (
            <span className="text-meta" style={{ fontSize: 12 }}>
              Autor desconocido
            </span>
          )}
          <span className="text-meta" style={{ fontSize: 12 }}>
            en #{entry.channelName ?? entry.channelId}
          </span>
        </div>

        {entry.deletedById && (
          <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className="text-meta" style={{ fontSize: 12 }}>
              Lo borro:
            </span>
            <DiscordUser
              userId={entry.deletedById}
              name={entry.deletedByName}
              avatarUrl={entry.deletedByAvatarUrl}
              size="sm"
              monoId={false}
            />
          </div>
        )}

        {entry.content ? (
          <p
            className="text-body"
            style={{
              margin: 0,
              fontSize: 13,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              wordBreak: "break-word",
            }}
          >
            {entry.content}
          </p>
        ) : (
          <span className="text-meta" style={{ fontSize: 12 }}>
            (sin texto)
          </span>
        )}

        <StickerList stickers={entry.stickers ?? []} />
        <AttachmentList attachments={entry.attachments ?? []} />
        <EmbedList embeds={entry.embeds ?? []} />

        <div className="app-row" style={{ gap: 8 }}>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onToggleSave(entry.id, !entry.saved)}
          >
            {entry.saved ? "Quitar guardado" : "Guardar siempre"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            style={{ color: "var(--danger, #ed4245)" }}
            onClick={() => onDelete(entry.id)}
          >
            Eliminar registro
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function DeletedMessagesPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [data, setData] = useState<DeletedMessageListDTO | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [purgeArmed, setPurgeArmed] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (applied.authorId) params.set("authorId", applied.authorId.trim());
    if (applied.channelId) params.set("channelId", applied.channelId.trim());
    if (applied.from) params.set("from", applied.from);
    if (applied.to) params.set("to", applied.to);
    if (applied.saved !== "all") params.set("saved", applied.saved);
    if (applied.kind !== "all") params.set("kind", applied.kind);
    setBusy(true);
    try {
      const result = await api.get<DeletedMessageListDTO>(
        `/api/guilds/${guildId}/deleted-messages?${params.toString()}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar los mensajes borrados",
        String((err as Error).message),
      );
    } finally {
      setBusy(false);
    }
  }, [guildId, applied, page, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const applyFilters = () => {
    setApplied(filters);
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };

  const handleDelete = async (id: string) => {
    if (!guildId) return;
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/deleted-messages/${id}`);
      toast.success("Registro eliminado");
      void reload();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSave = async (id: string, saved: boolean) => {
    if (!guildId) return;
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/deleted-messages/${id}/save`, {
        saved,
      });
      toast.success(saved ? "Mensaje guardado para siempre" : "Guardado removido");
      void reload();
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handlePurge = async () => {
    if (!guildId) return;
    if (!purgeArmed) {
      setPurgeArmed(true);
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ removed: number }>(
        `/api/guilds/${guildId}/deleted-messages/purge`,
        {},
      );
      toast.success(`Se eliminaron ${result.removed} registros`);
      setPurgeArmed(false);
      void reload();
    } catch (err) {
      toast.error("No se pudo vaciar", String((err as Error).message));
      setPurgeArmed(false);
    } finally {
      setBusy(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="app-stack">
      <header
        className="app-row"
        style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
      >
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Modulos</p>
          <h1 className="text-h1">Mensajes borrados</h1>
          <p className="text-body">
            Registro completo de los mensajes eliminados en el servidor: texto,
            imagenes, audio, video, GIFs y stickers. Se purgan solos a los 3 dias
            salvo que los guardes para siempre.
          </p>
        </div>
        <div className="app-row" style={{ gap: 8 }}>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void handlePurge()}
            style={{ color: "var(--danger, #ed4245)" }}
          >
            {purgeArmed ? "Confirmar vaciado" : "Vaciar no guardados"}
          </Button>
        </div>
      </header>

      <Card
        title="Filtros"
        subtitle="Filtra por autor, canal o fecha del borrado. Los guardados nunca se purgan."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Input
            value={filters.authorId}
            onChange={(event) =>
              setFilters({ ...filters, authorId: event.target.value })
            }
            placeholder="ID del autor"
            style={{ maxWidth: 220 }}
          />
          <Input
            value={filters.channelId}
            onChange={(event) =>
              setFilters({ ...filters, channelId: event.target.value })
            }
            placeholder="ID del canal"
            style={{ maxWidth: 220 }}
          />
          <Input
            type="date"
            value={filters.from}
            onChange={(event) =>
              setFilters({ ...filters, from: event.target.value })
            }
            aria-label="Desde"
          />
          <Input
            type="date"
            value={filters.to}
            onChange={(event) =>
              setFilters({ ...filters, to: event.target.value })
            }
            aria-label="Hasta"
          />
          <Select
            className="select"
            style={{ maxWidth: 180 }}
            value={filters.saved}
            onChange={(event) =>
              setFilters({ ...filters, saved: event.target.value })
            }
            aria-label="Estado"
          >
            <option value="all">Todos los estados</option>
            <option value="false">Sin guardar</option>
            <option value="true">Guardados</option>
          </Select>
          <Select
            className="select"
            style={{ maxWidth: 180 }}
            value={filters.kind}
            onChange={(event) =>
              setFilters({ ...filters, kind: event.target.value })
            }
            aria-label="Tipo de borrado"
          >
            <option value="all">Todos los tipos</option>
            <option value="SINGLE">Simple</option>
            <option value="BULK">Masivo</option>
          </Select>
          <Button variant="ghost" onClick={applyFilters} disabled={busy}>
            Buscar
          </Button>
          {(filters.authorId ||
            filters.channelId ||
            filters.from ||
            filters.to ||
            filters.saved !== "all" ||
            filters.kind !== "all") && (
            <Button variant="ghost" onClick={clearFilters} disabled={busy}>
              Limpiar
            </Button>
          )}
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin mensajes borrados"
          description="No hay registros de mensajes eliminados con ese filtro."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((entry) => (
            <DeletedMessageRow
              key={entry.id}
              entry={entry}
              busy={busy}
              onDelete={(id) => void handleDelete(id)}
              onToggleSave={(id, saved) => void handleToggleSave(id, saved)}
            />
          ))}
          {totalPages > 1 && (
            <div
              className="app-row"
              style={{ gap: 12, justifyContent: "flex-end" }}
            >
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1 || busy}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </Button>
              <span className="text-meta">
                Pagina {page} de {totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages || busy}
                onClick={() => setPage((current) => current + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
