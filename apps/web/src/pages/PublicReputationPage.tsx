import { useEffect, useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import {
  REPUTATION_KIND_LABELS,
  REPUTATION_NO_DATA_TIER,
  REPUTATION_SEVERITY_LABELS,
  REPUTATION_TIERS,
  type PublicReputationDTO,
} from "@central-dev/shared";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";
import { DiscordUser } from "../components/DiscordUser";

type ViewState =
  | { kind: "loading" }
  | { kind: "error"; code: number }
  | { kind: "ready"; data: PublicReputationDTO };

function tierColor(tier: string): string {
  const found =
    REPUTATION_TIERS.find((item) => item.key === tier) ?? REPUTATION_NO_DATA_TIER;
  return `#${found.color.toString(16).padStart(6, "0")}`;
}

const shellStyle: CSSProperties = {
  position: "relative",
  minHeight: "100vh",
  padding: "32px 16px 64px",
  display: "flex",
  justifyContent: "center",
};

export function PublicReputationPage() {
  const { userId } = useParams<{ userId: string }>();
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [lookup, setLookup] = useState("");

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setView({ kind: "loading" });
    fetch(`/api/reputation/${userId}`, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          return { kind: "error" as const, code: res.status };
        }
        return { kind: "ready" as const, data: (await res.json()) as PublicReputationDTO };
      })
      .then((next) => {
        if (!cancelled) setView(next);
      })
      .catch(() => {
        if (!cancelled) setView({ kind: "error", code: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (view.kind === "loading") {
    return (
      <div className="lg-shell" style={shellStyle}>
        <Spinner />
      </div>
    );
  }

  if (view.kind === "error") {
    return (
      <div className="lg-shell" style={shellStyle}>
        <div
          className="liquid-glass liquid-glass--before"
          style={{
            width: "100%",
            maxWidth: 460,
            padding: 32,
            borderRadius: 24,
            alignSelf: "center",
          }}
        >
          <EmptyState
            title={view.code === 400 ? "ID invalido" : "No se pudo cargar el perfil"}
            description={
              view.code === 400
                ? "El enlace debe terminar con un ID de Discord valido."
                : "Intenta de nuevo en unos segundos."
            }
            action={
              <a className="btn btn--primary" href="/r">
                Buscar en el registro
              </a>
            }
          />
        </div>
      </div>
    );
  }

  const profile = view.data;
  const color = tierColor(profile.tier);

  return (
    <div className="lg-shell" style={shellStyle}>
      <div className="app-stack" style={{ width: "100%", maxWidth: 860 }}>
        <header className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">
            <a href="/r" style={{ color: "var(--accent)" }}>
              Red de reputacion
            </a>
          </p>
          <h1 className="text-h1">Perfil publico</h1>
          <p className="text-body">
            Historial compartido por las comunidades que activaron la red. Solo se publican los
            registros activos con su resumen publico y evidencia enlazada.
          </p>
        </header>

        <form
          className="app-row"
          style={{ gap: 8, flexWrap: "wrap" }}
          onSubmit={(event) => {
            event.preventDefault();
            const value = lookup.trim();
            if (/^\d{17,20}$/.test(value)) {
              window.location.href = `/r/${value}`;
            }
          }}
        >
          <input
            className="input"
            value={lookup}
            onChange={(event) => setLookup(event.target.value)}
            placeholder="ID de Discord a consultar"
            style={{ minWidth: 240, flex: 1 }}
          />
          <button className="btn btn--primary" type="submit">
            Consultar
          </button>
        </form>

        <div className="card liquid-glass liquid-glass--before">
          <div
            className="app-row"
            style={{ justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}
          >
            <div className="app-stack" style={{ gap: 8 }}>
              <DiscordUser
                userId={profile.userId}
                name={profile.user?.username}
                avatarHash={profile.user?.avatar}
                size="md"
              />
              <span className="text-mono text-body" style={{ fontSize: 12 }}>
                {profile.userId}
              </span>
              <span className="chip" style={{ alignSelf: "flex-start", borderColor: color, color }}>
                {profile.hasData ? profile.tierLabel : "Sin historial"}
              </span>
            </div>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: "50%",
                display: "grid",
                placeItems: "center",
                border: `3px solid ${color}`,
                boxShadow: `0 0 28px ${color}44`,
              }}
            >
              <span style={{ fontSize: 30, fontWeight: 700, color }}>
                {profile.hasData ? profile.score : "-"}
              </span>
              <span className="text-meta" style={{ fontSize: 10 }}>
                de 100
              </span>
            </div>
          </div>
        </div>

        <div className="app-grid app-grid--2" style={{ gap: 12 }}>
          <div className="card liquid-glass liquid-glass--before">
            <div className="card-title">Registros activos</div>
            <div className="app-stack" style={{ gap: 6 }}>
              <Row label="Blacklist" value={String(profile.counts.blacklist)} />
              <Row label="En vigilancia" value={String(profile.counts.watchlist)} />
              <Row label="Estafas" value={String(profile.counts.scam)} />
            </div>
          </div>
          <div className="card liquid-glass liquid-glass--before">
            <div className="card-title">Reputacion positiva</div>
            <div className="app-stack" style={{ gap: 6 }}>
              <Row
                label="Vouches"
                value={`${profile.vouchSummary.total}${
                  profile.vouchSummary.average !== null
                    ? ` · ${profile.vouchSummary.average} de 5`
                    : ""
                } · ${profile.verifiedVouches} con prueba`}
              />
              <Row
                label="Reseñas de tickets"
                value={`${profile.reviewSummary.total}${
                  profile.reviewSummary.average !== null
                    ? ` · ${profile.reviewSummary.average} de 5`
                    : ""
                }`}
              />
              <Row label="Comunidades" value={String(profile.communities.length)} />
            </div>
          </div>
        </div>

        {!profile.hasData ? (
          <EmptyState
            title="Sin historial"
            description="Este usuario no tiene registros activos ni recomendaciones en la red."
          />
        ) : null}

        {profile.entries.length > 0 && (
          <div className="card liquid-glass liquid-glass--before">
            <div className="card-title">Registros ({profile.entries.length})</div>
            <div className="app-stack" style={{ gap: 12 }}>
              {profile.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="app-stack"
                  style={{
                    gap: 6,
                    padding: "12px 14px",
                    borderRadius: 14,
                    border: "1px solid var(--border-soft, rgba(255,255,255,0.08))",
                  }}
                >
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="chip">{REPUTATION_KIND_LABELS[entry.kind]}</span>
                    <span className="chip">{REPUTATION_SEVERITY_LABELS[entry.severity]}</span>
                    <span className="chip">{entry.guildName ?? entry.guildId}</span>
                    <span className="text-body" style={{ fontSize: 12 }}>
                      {new Date(entry.createdAt).toLocaleDateString("es")}
                    </span>
                  </div>
                  <p style={{ fontSize: 14 }}>{entry.summary}</p>
                  {entry.tags.length > 0 && (
                    <div className="app-row" style={{ gap: 6, flexWrap: "wrap" }}>
                      {entry.tags.map((tag) => (
                        <span key={tag} className="chip" style={{ fontSize: 11 }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {entry.evidence.length > 0 && (
                    <div className="app-stack" style={{ gap: 4 }}>
                      {entry.evidence.map((item, index) => (
                        <a
                          key={`${entry.id}-${index}`}
                          href={item.url ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 12, color: "var(--accent)" }}
                        >
                          {item.label ?? item.url}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {profile.vouches.length > 0 && (
          <div className="card liquid-glass liquid-glass--before">
            <div className="card-title">
              Vouches ({profile.vouches.length}) · solo los verificados mueven el puntaje
            </div>
            <div className="app-stack" style={{ gap: 10 }}>
              {profile.vouches.map((vouch) => (
                <div key={vouch.id} className="app-stack" style={{ gap: 4 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span className="chip">{vouch.rating}/5</span>
                    <span className="chip">
                      {vouch.verified ? "verificado" : "sin prueba"}
                    </span>
                    <DiscordUser userId={vouch.fromUserId} />
                    <span className="text-body" style={{ fontSize: 12 }}>
                      {vouch.guildName ?? vouch.guildId} ·{" "}
                      {new Date(vouch.createdAt).toLocaleDateString("es")}
                    </span>
                  </div>
                  {vouch.comment && <p style={{ fontSize: 13 }}>{vouch.comment}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {profile.communities.length > 0 && (
          <p className="text-body" style={{ fontSize: 12, opacity: 0.75 }}>
            Comunidades participantes:{" "}
            {profile.communities.map((row) => row.name ?? row.id).join(", ")}.
          </p>
        )}

        <p className="text-body" style={{ fontSize: 11, opacity: 0.6 }}>
          Los registros son reportes de la comunidad verificados por su staff. Verifica siempre
          la evidencia antes de decidir.
        </p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
      <span className="text-body" style={{ fontSize: 12 }}>
        {label}
      </span>
      <span style={{ fontSize: 13, fontWeight: 600 }}>{value}</span>
    </div>
  );
}
