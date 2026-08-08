import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input, TextArea } from "../components/Field";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

interface TagRow {
  id: string;
  name: string;
  content: string;
  usageCount: number;
  createdAt: string;
}

export function TagsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [items, setItems] = useState<TagRow[] | null>(null);
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [editing, setEditing] = useState<TagRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: TagRow[] }>(`/api/guilds/${guildId}/tags`);
      setItems(data.items);
    } catch {
      setItems([]);
    }
  }, [guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/tags`, {
        id: editing?.id,
        name,
        content,
      });
      toast.success(editing ? "Tag actualizado." : "Tag creado.");
      setName("");
      setContent("");
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (tagId: string) => {
    try {
      await api.del(`/api/guilds/${guildId}/tags/${tagId}`);
      toast.success("Tag eliminado.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar.");
    }
  };

  const startEdit = (tag: TagRow) => {
    setEditing(tag);
    setName(tag.name);
    setContent(tag.content);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (items === null) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 320 }}>
        <Spinner />
      </div>
    );
  }

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Card
        title={editing ? `Editar tag: ${editing.name}` : "Crear tag"}
        subtitle="Los tags se usan con /tag nombre en Discord. Cualquier miembro puede consultarlos; solo admins los crean o editan."
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          <Field label="Nombre" required hint="Letras, numeros y guiones (max 32).">
            <Input
              value={name}
              disabled={Boolean(editing)}
              placeholder="ej: reglas"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Contenido" required hint="Lo que se envia al consultar el tag.">
            <TextArea
              value={content}
              rows={5}
              maxLength={2000}
              onChange={(event) => setContent(event.target.value)}
            />
          </Field>
        </div>
        <div className="app-row" style={{ gap: 10, marginTop: 16 }}>
          <Button variant="primary" onClick={() => void save()} loading={busy}>
            {editing ? "Guardar cambios" : "Crear tag"}
          </Button>
          {editing && (
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(null);
                setName("");
                setContent("");
              }}
            >
              Cancelar
            </Button>
          )}
        </div>
      </Card>

      <Card title="Tags" subtitle={`${items.length} creados.`}>
        {items.length === 0 ? (
          <EmptyState
            title="Sin tags"
            description="Crea el primer tag con el formulario de arriba."
          />
        ) : (
          <div className="app-stack" style={{ gap: 10 }}>
            {items.map((tag) => (
              <div key={tag.id} className="card-row">
                <div className="app-stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8 }}>
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {tag.name}
                    </span>
                    <span className="chip chip--success">{tag.usageCount} usos</span>
                  </div>
                  <div
                    className="text-meta"
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tag.content}
                  </div>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button size="sm" onClick={() => startEdit(tag)}>
                    Editar
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void remove(tag.id)}>
                    Borrar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
