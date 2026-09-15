import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import {
  REPUTATION_KIND_LABELS,
  REPUTATION_SEVERITY_LABELS,
  type PublicReputationLogDTO,
  type ReputationEntryKindValue,
} from "@central-dev/shared";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";

type ViewState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; data: PublicReputationLogDTO };

const KIND_FILTERS: Array<{ value: ReputationEntryKindValue | "ALL"; label: string }> = [
  { value: "ALL", label: "Todos" },
  { value: "SCAM", label: REPUTATION_KIND_LABELS.SCAM },
  { value: "BLACKLIST", label: REPUTATION_KIND_LABELS.BLACKLIST },
  { value: "WATCHLIST", label: REPUTATION_KIND_LABELS.WATCHLIST },
];

const KIND_COLOR: Record<ReputationEntryKindValue, string> = {
  SCAM: "#ed4245",
  BLACKLIST: "#e67e22",
  WATCHLIST: "#fee75c",
};

const shellStyle: CSSProperties = {
  minHeight: "100vh",
  padding: "32px 16px 64px",
  display: "flex",
  justifyContent: "center",
};

const KIND_ORDER: ReputationEntryKindValue[] = ["SCAM", "BLACKLIST", "WATCHLIST"];

export function PublicReputationLogPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<ReputationEntryKindValue | "ALL">("ALL");
  const [guildId, setGuildId] = useState<string>("");

  const load = useCallback(
    (options: { q: string; kind: ReputationEntryKindValue | "ALL"; guildId: string }) => {
      setView({ kind: "loading" });
      const params = new URLSearchParams();
      if (options.q.trim().length > 0) params.set("q", options.q.trim());
      if (options.kind !== "ALL") params.set("kind", options.kind);
      if (options.guildId) params.set("guildId", options.guildId);
      fetch(`/api/reputation/log?${params.toString()}`)
        .then(async (res) => {
          if (!res.ok) return { kind: "error" as const };
          return { kind: "ready" as const, data: (await res.json()) as PublicReputationLogDTO };
        })
        .then((next) => setView(next))
        .catch(() => setView({ kind: "error" }));
    },
    [],
  );

  useEffect(() => {
    load({ q: "", kind: "ALL", guildId: "" });
  }, [load]);

  const communities =
    view.kind === "ready"
      ? view.data.communities.filter((row) => row.count > 0)
      : [];

  return (
    <div className="lg-shell" style={shellStyle}>
      <div className="app-stack" style={{ width: "100%", maxWidth: 860 }}>
        <header className="app-stack" style={{ gap: 6 }}>
          <p className="text-meta">Red de reputacion</p>
          <h1 className="text-h1">Registro publico</h1>
          <p className="text-body">
            Busca a cualquier usuario por ID o palabra clave y consulta su historial: blacklist,
            vigilancia y estafas reportadas por las comunidades de la red, con evidencia.
          </p>
        </header>

        <form
          className="app-row"
          style={{ gap: 8, flexWrap: "wrap" }}
          onSubmit={(event) => {
            event.preventDefault();
            const value = query.trim();
            if (/^\d{17,20}$/.test(value)) {
              navigate(`/r/${value}`);
              return;
            }
            load({ q: query, kind, guildId });
          }}
        >
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ID de Discord o palabra clave"
            style={{ minWidth: 260, flex: 1 }}
          />
          <button className="btn btn--primary" type="submit">
            Buscar
          </button>
        </form>

        <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
          {KIND_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className="btn btn--ghost"
              style={
                kind === filter.value
                  ? { borderColor: "var(--accent)", color: "var(--accent)" }
                  : undefined
              }
              onClick={() => {
                const next = filter.value;
                setKind(next);
                load({ q: query, kind: next, guildId });
              }}
            >
              {filter.label}
            </button>
          ))}
          {communities.length > 1 && (
            <select
              className="input"
              value={guildId}
              style={{ maxWidth: 240 }}
              onChange={(event) => {
                const next = event.target.value;
                setGuildId(next);
                load({ q: query, kind, guildId: next });
              }}
            >
              <option value="">Todas las comunidades</option>
              {communities.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name ?? row.id} ({row.count})
                </option>
              ))}
            </select>
          )}
        </div>

        {view.kind === "loading" && <Spinner />}

        {view.kind === "error" && (
          <EmptyState
            title="No se pudo cargar el registro"
            description="Intenta de nuevo en unos segundos."
            action={
              <button
                className="btn btn--primary"
                type="button"
                onClick={() => load({ q: query, kind, guildId })}
              >
                Reintentar
              </button>
            }
          />
        )}

        {view.kind === "ready" && view.data.items.length === 0 && (
          <EmptyState
            title="Sin resultados"
            description="Nadie con esos criterios tiene registros activos en la red. Un historial vacio es buena senal."
          />
        )}

        {view.kind === "ready" && view.data.items.length > 0 && (
          <>
            <p className="text-body" style={{ fontSize: 12, opacity: 0.7 }}>
              {view.data.total} registro{view.data.total === 1 ? "" : "s"} activo
              {view.data.total === 1 ? "" : "s"} en la red
            </p>
            <div className="app-stack" style={{ gap: 12 }}>
              {view.data.items.map((entry) => {
                const color = KIND_COLOR[entry.kind];
                return (
                  <a
                    key={entry.id}
                    href={`/r/${entry.userId}`}
                    className="card liquid-glass liquid-glass--before"
                    style={{
                      textDecoration: "none",
                      color: "inherit",
                      display: "block",
                      padding: "14px 16px",
                    }}
                  >
                    <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <span className="chip" style={{ borderColor: color, color }}>
                        {REPUTATION_KIND_LABELS[entry.kind]}
                      </span>
                      <span className="chip">
                        {REPUTATION_SEVERITY_LABELS[entry.severity]}
                      </span>
                      {entry.guildName && <span className="chip">{entry.guildName}</span>}
                      <span style={{ flex: 1 }} />
                      <span className="text-body" style={{ fontSize: 12 }}>
                        {new Date(entry.createdAt).toLocaleDateString("es")}
                      </span>
                    </div>
                    <p style={{ fontSize: 14, margin: "8px 0 0" }}>{entry.summary}</p>
                    <div className="app-row" style={{ gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                      {entry.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="chip" style={{ fontSize: 11 }}>
                          {tag}
                        </span>
                      ))}
                      <span
                        className="text-mono"
                        style={{ fontSize: 11, opacity: 0.65, marginLeft: "auto" }}
                      >
                        {entry.userId}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          </>
        )}

        {view.kind === "ready" && (
          <p className="text-body" style={{ fontSize: 11, opacity: 0.6 }}>
            {KIND_ORDER.map((key) => REPUTATION_KIND_LABELS[key]).join(" · ")}: reportes
            verificados por el staff de cada comunidad. Revisa siempre la evidencia antes de
            decidir.
          </p>
        )}
      </div>
    </div>
  );
}
