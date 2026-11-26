const UNIT_MINUTES: Record<string, number> = {
  s: 1 / 60,
  seg: 1 / 60,
  segs: 1 / 60,
  segundo: 1 / 60,
  segundos: 1 / 60,
  m: 1,
  min: 1,
  mins: 1,
  minuto: 1,
  minutos: 1,
  h: 60,
  hr: 60,
  hrs: 60,
  hora: 60,
  horas: 60,
  d: 1440,
  dia: 1440,
  dias: 1440,
  w: 10080,
  sem: 10080,
  semana: 10080,
  semanas: 10080,
};

const DURATION_TOKEN =
  /(\d+(?:[.,]\d+)?)\s*(semanas?|sem|segundos?|segs?|seg|s|minutos?|mins?|min|m|horas?|hrs?|hr|h|d[ií]as?|d|w)/gi;

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function parseDurationMinutes(
  raw: string | null | undefined,
): number | null {
  if (!raw) return null;
  const text = normalize(raw).trim();
  if (!text) return null;
  let total = 0;
  let matched = false;
  let leftover: string = text;
  for (const match of text.matchAll(DURATION_TOKEN)) {
    const value = Number(match[1].replace(",", "."));
    const factor = UNIT_MINUTES[match[2]];
    if (!Number.isFinite(value) || factor === undefined) continue;
    total += value * factor;
    matched = true;
    leftover = leftover.replace(match[0], " ");
  }
  if (!matched) {
    const bare = Number(text.replace(",", "."));
    if (!Number.isFinite(bare) || bare <= 0) return null;
    return Math.max(1, Math.round(bare));
  }
  const rest = leftover.replace(/[\s,y]+/g, "");
  if (rest.length > 0) return null;
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.max(1, Math.round(total));
}

export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  if (total < 1) {
    return `${Math.max(1, Math.round(minutes * 60))} s`;
  }
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} d`);
  if (hours > 0) parts.push(`${hours} h`);
  if (mins > 0) parts.push(`${mins} min`);
  if (parts.length === 0) return `${total} min`;
  return parts.join(" ");
}
