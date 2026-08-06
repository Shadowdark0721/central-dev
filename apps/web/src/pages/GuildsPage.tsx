import { Link } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";

export function GuildsPage({ user }: { user: SessionUserDTO }) {
  return (
    <div className="relative min-h-screen px-6 py-10">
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
            <div className="liquid-glass rounded-xl border border-slate-800 p-6 text-sm text-slate-400">
              No hay servidores para administrar. El bot debe estar en el
              servidor y vos tenes que tener permisos de admin.
            </div>
          )}
          {user.guilds.map((guild) => (
            <Link
              key={guild.id}
              to={`/g/${guild.id}`}
              className="liquid-glass group flex items-center gap-4 rounded-xl border border-slate-800 p-4 transition hover:border-indigo-500/50"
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
              {guild.botCanManage ? (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Bot listo
                </span>
              ) : guild.botReady ? (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  Sin permisos
                </span>
              ) : null}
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
