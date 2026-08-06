import type { TicketStatusValue } from "@central-dev/shared";

const KIND: Record<TicketStatusValue, { chip: string; dot: string; label: string }> = {
  OPEN: { chip: "chip chip--warn", dot: "glow-dot glow-dot--warn", label: "Abierto" },
  CLAIMED: { chip: "chip chip--info", dot: "glow-dot", label: "Reclamado" },
  CLOSED: { chip: "chip", dot: "glow-dot glow-dot--off", label: "Cerrado" },
};

export function StatusBadge({ status }: { status: TicketStatusValue }) {
  const value = KIND[status];
  return (
    <span className={value.chip}>
      <span className={value.dot} />
      {value.label}
    </span>
  );
}
