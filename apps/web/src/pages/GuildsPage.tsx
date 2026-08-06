import { Link } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";

export function GuildsPage({ user }: { user: SessionUserDTO }) {
  return (
    <div className="min-h-screen bg-slate-950 px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Hola, {user.username}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Elige un servidor para administrar.
            </p>
          </div>
          <a
            href="/api/auth/logout"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800"
          >
            Cerrar sesion
          </a>
        </div>

        <div className="mt-8 grid gap-3">
          {user.guilds.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
              No tienes permisos de administracion en ningun servidor. Pide
              acceso al owner del servidor.
            </div>
          )}
          {user.guilds.map((guild) => (
            <Link
              key={guild.id}
              to={`/g/${guild.id}`}
              className="group flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition hover:border-indigo-500/50 hover:bg-slate-900"
            >
              {guild.icon ? (
                <img
                  src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=64`}
                  alt=""
                  className="h-10 w-10 rounded-full"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-slate-300">
                  {guild.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex-1">
                <p className="font-semibold text-white">{guild.name}</p>
                <p className="text-xs text-slate-500">ID: {guild.id}</p>
              </div>
              <span className="text-slate-600 transition group-hover:translate-x-1 group-hover:text-indigo-400">
                -&gt;
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
