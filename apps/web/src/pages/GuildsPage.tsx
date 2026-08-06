import { Link } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";
import { DiscordGuildIcon } from "../components/Avatar";
import { EmptyState } from "../components/EmptyState";

export function GuildsPage({ user }: { user: SessionUserDTO }) {
  return (
    <div
      className="lg-shell"
      style={{
        position: "relative",
        minHeight: "100vh",
        padding: "40px 24px",
        display: "grid",
        placeItems: "start center",
      }}
    >
      <div style={{ width: "100%", maxWidth: 720, display: "flex", flexDirection: "column", gap: 24 }}>
        <div className="app-row" style={{ justifyContent: "space-between" }}>
          <div>
            <p className="text-meta">Hola</p>
            <h1 className="text-display" style={{ fontSize: 28 }}>{user.username}</h1>
            <p className="text-body" style={{ marginTop: 4 }}>
              Elige un servidor para administrar.
            </p>
          </div>
          <a href="/api/auth/logout" className="btn btn--ghost btn--sm">
            Cerrar sesion
          </a>
        </div>

        {user.guilds.length === 0 ? (
          <EmptyState
            title="No hay servidores para administrar"
            description="El bot debe estar en el servidor y vos tenes que tener permisos de admin."
          />
        ) : (
          <div className="app-stack">
            {user.guilds.map((guild) => (
              <Link
                key={guild.id}
                to={`/g/${guild.id}`}
                className="card liquid-glass liquid-glass--before liquid-glass--hover"
                style={{ padding: 16, gap: 12, textDecoration: "none" }}
              >
                <div className="app-row" style={{ gap: 14 }}>
                  <DiscordGuildIcon
                    id={guild.id}
                    icon={guild.icon}
                    name={guild.name}
                    size="md"
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p className="card-title" style={{ fontSize: 15 }}>{guild.name}</p>
                    <p className="text-mono" style={{ color: "var(--text-faint)" }}>
                      {guild.id}
                    </p>
                  </div>
                  {guild.botCanManage ? (
                    <span className="chip chip--success">
                      <span className="glow-dot" /> Bot listo
                    </span>
                  ) : guild.botReady ? (
                    <span className="chip chip--warn">
                      <span className="glow-dot glow-dot--warn" /> Sin permisos
                    </span>
                  ) : (
                    <span className="chip chip--danger">
                      <span className="glow-dot glow-dot--danger" /> Bot offline
                    </span>
                  )}
                  <span style={{ color: "var(--text-faint)" }}>→</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
