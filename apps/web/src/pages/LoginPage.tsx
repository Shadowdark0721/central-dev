export function LoginPage() {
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
            background: "linear-gradient(135deg, rgba(129, 140, 248, 0.95), rgba(168, 85, 247, 0.85))",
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
          href="/api/auth/discord"
          className="btn btn--primary btn--lg"
          style={{ marginTop: 12 }}
        >
          Iniciar sesion con Discord
        </a>
        <p className="text-meta" style={{ textAlign: "center", marginTop: 8 }}>
          Solo se usa tu ID de Discord, sin datos personales.
        </p>
      </div>
    </div>
  );
}
