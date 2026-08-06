import { NavLink, Outlet, useParams } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";

const NAV = [
  { to: "", label: "Inicio", end: true },
  { to: "tickets", label: "Tickets", end: false },
  { to: "transcripts", label: "Transcripciones", end: false },
  { to: "config", label: "Configuracion", end: false },
];

export function DashboardLayout({ user }: { user: SessionUserDTO }) {
  const { guildId } = useParams<{ guildId: string }>();
  const guild = user.guilds.find((g) => g.id === guildId);

  return (
    <div className="flex min-h-screen bg-slate-950">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-900/40">
        <div className="flex items-center gap-3 border-b border-slate-800 p-4">
          {guild?.icon ? (
            <img
              src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=64`}
              alt=""
              className="h-9 w-9 rounded-full"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 text-xs font-bold text-white">
              {(guild?.name ?? "?").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {guild?.name ?? "Servidor"}
            </p>
            <p className="truncate text-xs text-slate-500">{guildId}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm transition ${
                  isActive
                    ? "bg-indigo-500/15 font-medium text-indigo-300"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <NavLink
            to="/"
            className="block rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
          >
            Cambiar servidor
          </NavLink>
          <a
            href="/api/auth/logout"
            className="block rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
          >
            Cerrar sesion
          </a>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
