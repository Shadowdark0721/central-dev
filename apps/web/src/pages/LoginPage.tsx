export function LoginPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl backdrop-blur">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500 text-lg font-black text-white">
          CD
        </div>
        <h1 className="mt-5 text-2xl font-bold text-white">Central Dev</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Panel de control de tu servidor de Discord: tickets, autoroles y
          transcripciones.
        </p>
        <a
          href="/api/auth/discord"
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4752c4] focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          Iniciar sesion con Discord
        </a>
        <p className="mt-4 text-center text-xs text-slate-500">
          Solo se usa tu ID de Discord, sin datos personales.
        </p>
      </div>
    </div>
  );
}
