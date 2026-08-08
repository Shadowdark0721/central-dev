interface ExportButtonsProps {
  guildId: string;
  kind: "audit" | "staff" | "tickets" | "economy";
  label?: string;
}

export function ExportButtons({ guildId, kind, label }: ExportButtonsProps) {
  const text = label ?? "Exportar";
  return (
    <div className="app-row" style={{ gap: 8 }}>
      <a
        className="btn btn--ghost btn--sm"
        href={`/api/guilds/${guildId}/export?kind=${kind}&format=csv`}
        download
      >
        {text} CSV
      </a>
      <a
        className="btn btn--ghost btn--sm"
        href={`/api/guilds/${guildId}/export?kind=${kind}&format=json`}
        download
      >
        {text} JSON
      </a>
    </div>
  );
}
