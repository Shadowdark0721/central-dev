import type { TicketStatusValue } from "@central-dev/shared";

const STYLES: Record<TicketStatusValue, string> = {
  OPEN: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  CLAIMED: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  CLOSED: "bg-slate-500/15 text-slate-300 ring-slate-500/30",
};

const LABELS: Record<TicketStatusValue, string> = {
  OPEN: "Abierto",
  CLAIMED: "Reclamado",
  CLOSED: "Cerrado",
};

export function StatusBadge({ status }: { status: TicketStatusValue }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${STYLES[status]}`}
    >
      {LABELS[status]}
    </span>
  );
}
