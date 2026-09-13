import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { DiscordGuildIcon } from "./Avatar";
import { DiscordUser } from "./DiscordUser";

function applyTheme(theme: "dark" | "light") {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("dashboard-theme", theme);
  } catch {
    void 0;
  }
}

function initialTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = localStorage.getItem("dashboard-theme");
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    void 0;
  }
  return "dark";
}

const TICKETS_NAV = [
  { to: "", label: "Inicio", end: true, key: "home" },
  { to: "tickets", label: "Tickets", end: false, key: "tickets" },
  { to: "postulaciones", label: "Postulaciones", end: false, key: "postulaciones" },
  { to: "transcripts", label: "Transcripciones", end: false, key: "transcripts" },
  { to: "config", label: "Configuracion", end: false, key: "config" },
  { to: "ticket-blacklist", label: "Blacklist", end: false, key: "ticket-blacklist" },
] as const;

const MODULES_NAV = [
  { to: "autoroles", label: "Autoroles", end: false, key: "autoroles" },
  { to: "auditoria", label: "Auditoria", end: false, key: "auditoria" },
  { to: "deleted-messages", label: "Mensajes borrados", end: false, key: "deleted-messages" },
  { to: "backups", label: "Backups", end: false, key: "backups" },
] as const;

const COMMUNITY_NAV = [
  { to: "sugerencias", label: "Sugerencias", end: false, key: "sugerencias" },
  { to: "moderacion", label: "Moderacion", end: false, key: "moderacion" },
  { to: "staff", label: "Staff", end: false, key: "staff" },
  { to: "reputacion", label: "Reputacion", end: false, key: "reputacion" },
  { to: "actividad", label: "Actividad", end: false, key: "actividad" },
  { to: "niveles", label: "Niveles y XP", end: false, key: "niveles" },
  { to: "automod", label: "AutoMod", end: false, key: "automod" },
  { to: "tags", label: "Tags", end: false, key: "tags" },
  { to: "encuestas", label: "Encuestas", end: false, key: "encuestas" },
  { to: "apelaciones", label: "Apelaciones", end: false, key: "apelaciones" },
  { to: "contadores", label: "Contadores", end: false, key: "contadores" },
  { to: "bienvenidas", label: "Bienvenidas", end: false, key: "bienvenidas" },
  { to: "boost", label: "Boosts", end: false, key: "boost" },
] as const;

const ECONOMY_NAV = [
  { to: "economia", label: "Economia", end: false, key: "economia" },
] as const;

const RETENTION_NAV = [
  { to: "giveaways", label: "Sorteos", end: false, key: "giveaways" },
  { to: "misiones", label: "Misiones", end: false, key: "misiones" },
] as const;

const SYSTEM_NAV = [
  { to: "dev", label: "Dev", end: false, key: "dev" },
] as const;

const CONTROL_NAV = [
  { to: "acceso", label: "Acceso", end: false, key: "acceso" },
] as const;

export function DashboardLayout({ user }: { user: SessionUserDTO }) {
  const { guildId } = useParams<{ guildId: string }>();
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  const guild = user.guilds.find((g) => g.id === guildId);
  const guildReady = guild?.botReady ?? false;
  const guildCanManage = guild?.botCanManage ?? false;
  const isOwner = OWNER_DISCORD_USER_IDS.includes(user.sub);
  const statusLabel = !guildReady
    ? "Bot offline"
    : !guildCanManage
      ? "Sin permisos"
      : "En linea";
  const statusClass = !guildReady
    ? "chip chip--danger"
    : !guildCanManage
      ? "chip chip--warn"
      : "chip chip--success";

  return (
    <div className="app-shell">
      <aside className="app-sidebar liquid-glass liquid-glass--before">
        <Link
          to="/"
          className="app-row"
          style={{
            alignItems: "center",
            gap: 12,
            textDecoration: "none",
            color: "inherit",
          }}
          title="Cambiar de servidor"
        >
          <DiscordGuildIcon
            id={guild?.id ?? ""}
            icon={guild?.icon ?? null}
            name={guild?.name ?? "Servidor"}
            size="md"
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="card-title" style={{ fontSize: 14 }}>
              {guild?.name ?? "Servidor"}
            </div>
            <div className="text-meta">Cambiar servidor</div>
          </div>
        </Link>

        <span className={statusClass} style={{ alignSelf: "flex-start" }}>
          <span
            className={`glow-dot ${
              !guildReady
                ? "glow-dot--danger"
                : !guildCanManage
                  ? "glow-dot--warn"
                  : ""
            }`}
          />
          {statusLabel}
        </span>

        <nav className="app-stack" style={{ flex: 1, gap: 18 }}>
          <NavSection label="Tickets" items={TICKETS_NAV} />
          <NavSection label="Modulos" items={MODULES_NAV} />
          <NavSection label="Comunidad" items={COMMUNITY_NAV} />
          <NavSection label="Economia" items={ECONOMY_NAV} />
          <NavSection label="Retencion" items={RETENTION_NAV} />
          {isOwner && (
            <>
              <NavSection label="Control" items={CONTROL_NAV} />
              <NavSection label="Sistema" items={SYSTEM_NAV} />
            </>
          )}
        </nav>

        <div className="discord-user-panel">
          <DiscordUser
            userId={user.sub}
            name={user.username}
            avatarHash={user.avatar}
          />
        </div>

        <div className="app-row" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="Cambiar tema claro/oscuro"
          >
            {theme === "dark" ? "Tema claro" : "Tema oscuro"}
          </button>
          <a
            href="/api/auth/logout"
            className="btn btn--ghost btn--sm"
            style={{ color: "var(--text-muted)" }}
          >
            Cerrar sesion
          </a>
        </div>
      </aside>

      <header className="app-topbar liquid-glass">
        <div className="app-row" style={{ alignItems: "center", gap: 10 }}>
          <Link to="/" className="btn btn--ghost btn--sm">
            Servidores
          </Link>
          <span style={{ color: "var(--text-faint)" }}>/</span>
          <span className="card-title" style={{ fontSize: 14 }}>
            {guild?.name ?? "Servidor"}
          </span>
        </div>
        <DiscordUser
          userId={user.sub}
          name={user.username}
          avatarHash={user.avatar}
          monoId={false}
        />
      </header>

      <main className="app-main lg-scroller">
        <div className="app-container">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function NavSection<T extends { to: string; label: string; end: boolean; key: string }>({
  label,
  items,
}: {
  label: string;
  items: readonly T[];
}) {
  return (
    <div>
      <p
        className="text-meta"
        style={{ padding: "0 12px 6px" }}
      >
        {label}
      </p>
      <div className="app-stack" style={{ gap: 2 }}>
        {items.map((item) => (
          <NavLink
            key={item.key}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              [
                "nav-item",
                isActive ? "nav-item--active" : "",
              ]
                .filter(Boolean)
                .join(" ")
            }
          >
            <span className="nav-item__dot" />
            {item.label}
          </NavLink>
        ))}
      </div>
    </div>
  );
}
