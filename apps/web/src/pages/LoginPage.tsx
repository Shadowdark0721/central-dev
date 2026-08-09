export function LoginPage() {
  const params = new URLSearchParams(window.location.search);
  const denied = params.get("error") === "denied";
  const next = params.get("next") ?? "/";
  return (
    <div
      className="lg-shell"
      style={{
        position: "relative",
        display: "grid",
        placeItems: "center",
        minHeight: "100vh",
        padding: 24,
      }}
    >
      <div
        className="liquid-glass liquid-glass--before"
        style={{
          width: "100%",
          maxWidth: 440,
          padding: 32,
          display: "flex",
          flexDirection: "column",
          gap: 16,
          borderRadius: 24,
        }}
      >
        <div
          className="liquid-glass"
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            display: "grid",
            placeItems: "center",
            fontWeight: 800,
            fontSize: 18,
            color: "var(--text-on-accent)",
            background: "linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(153, 27, 27, 0.95))",
            boxShadow: "var(--accent-glow)",
          }}
        >
          CD
        </div>
        <div>
          <h1 className="text-display" style={{ fontSize: 28 }}>Central Dev</h1>
          <p className="text-body" style={{ marginTop: 8 }}>
            Panel de control de tu servidor de Discord: tickets, autoroles y
            transcripciones.
          </p>
        </div>
        <a
          href={`/api/auth/discord?next=${encodeURIComponent(next)}`}
          className="btn btn--primary btn--lg"
          style={{ marginTop: 12 }}
        >
          Iniciar sesion con Discord
        </a>
        {denied && (
          <p
            className="text-body"
            style={{
              textAlign: "center",
              color: "var(--danger, #f87171)",
              fontSize: 14,
            }}
          >
            Acceso denegado: el dashboard es solo del dueno del bot.
          </p>
        )}
        <p className="text-meta" style={{ textAlign: "center", marginTop: 8 }}>
          Solo se usa tu ID de Discord, sin datos personales.
        </p>
      </div>
    </div>
  );
}
