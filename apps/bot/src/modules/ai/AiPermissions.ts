import { prisma } from "@central-dev/db";
import { isOwnerUser } from "../../util/admin.js";

export const AI_CAPABILITIES = [
  "resumir",
  "buscar",
  "tickets",
  "economia",
  "postulaciones",
  "mutea",
  "desmutea",
  "banea",
  "desbanea",
  "molesta",
  "silenciar",
] as const;

export type AiCapability = (typeof AI_CAPABILITIES)[number];

const LABELS: Record<AiCapability, string> = {
  resumir: "resumir canales y tickets",
  buscar: "buscar en el servidor",
  tickets: "ver datos de tickets",
  economia: "ver datos de economia",
  postulaciones: "ver postulaciones",
  mutea: "mutear",
  desmutea: "desmutear",
  banea: "banear",
  desbanea: "desbanear",
  molesta: "molestar",
  silenciar: "silenciar y liberar",
};

const ALIASES: Record<string, AiCapability> = {
  resumir: "resumir",
  resumen: "resumir",
  resumenes: "resumir",
  resumis: "resumir",
  buscar: "buscar",
  busca: "buscar",
  busqueda: "buscar",
  ticket: "tickets",
  tickets: "tickets",
  economia: "economia",
  monedas: "economia",
  coins: "economia",
  gemas: "economia",
  saldos: "economia",
  postulacion: "postulaciones",
  postulaciones: "postulaciones",
  postulantes: "postulaciones",
  aplicaciones: "postulaciones",
  mutear: "mutea",
  mutea: "mutea",
  mute: "mutea",
  desmutear: "desmutea",
  desmutea: "desmutea",
  banear: "banea",
  banea: "banea",
  ban: "banea",
  desbanear: "desbanea",
  desbanea: "desbanea",
  unban: "desbanea",
  molestar: "molesta",
  molesta: "molesta",
  ghost: "molesta",
  silenciar: "silenciar",
  silencia: "silenciar",
  hablar: "silenciar",
};

export function normalizeWords(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseCapability(text: string): AiCapability | null {
  const clean = normalizeWords(text).replace(/\b(?:los|las|el|la|de|del|en)\b/g, " ");
  const tokens = clean.split(/[^a-z]+/).filter(Boolean);
  for (const token of tokens) {
    const found = ALIASES[token];
    if (found) return found;
  }
  return null;
}

export function parseCapabilityHead(text: string): AiCapability | null {
  const clean = normalizeWords(text)
    .replace(/\b(?:que|pueda|puede|permiso|permisos|para|el|la|los|las|de|del|en)\b/g, " ")
    .trim();
  if (/\ba\s+\S+/.test(clean)) return null;
  const head = clean.split(/[^a-z]+/).filter(Boolean)[0];
  return head ? ALIASES[head] ?? null : null;
}

export function capabilityLabel(capability: AiCapability): string {
  return LABELS[capability];
}

type Cached = { at: number; capabilities: Set<AiCapability> };

class AiPermissions {
  private readonly cache = new Map<string, Cached>();
  private readonly ttlMs = 60_000;

  async capabilities(guildId: string, userId: string): Promise<Set<AiCapability>> {
    if (isOwnerUser(userId)) return new Set(AI_CAPABILITIES);
    const key = `${guildId}:${userId}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < this.ttlMs) return cached.capabilities;
    const rows = await prisma.aiPermission
      .findMany({ where: { guildId, userId }, select: { capability: true } })
      .catch(() => []);
    const set = new Set<AiCapability>();
    for (const row of rows) {
      if ((AI_CAPABILITIES as readonly string[]).includes(row.capability)) {
        set.add(row.capability as AiCapability);
      }
    }
    if (set.has("mutea")) set.add("desmutea");
    if (set.has("banea")) set.add("desbanea");
    this.cache.set(key, { at: Date.now(), capabilities: set });
    return set;
  }

  async has(guildId: string, userId: string, capability: AiCapability): Promise<boolean> {
    if (isOwnerUser(userId)) return true;
    const set = await this.capabilities(guildId, userId);
    return set.has(capability);
  }

  async grant(
    guildId: string,
    userId: string,
    capability: AiCapability,
    grantedById: string,
  ): Promise<void> {
    await prisma.aiPermission.upsert({
      where: { guildId_userId_capability: { guildId, userId, capability } },
      create: { guildId, userId, capability, grantedById },
      update: { grantedById },
    });
    this.invalidate(guildId, userId);
  }

  async revoke(guildId: string, userId: string, capability?: AiCapability): Promise<number> {
    const result = await prisma.aiPermission.deleteMany({
      where: { guildId, userId, ...(capability ? { capability } : {}) },
    });
    this.invalidate(guildId, userId);
    return result.count;
  }

  async list(guildId: string, userId: string): Promise<AiCapability[]> {
    const rows = await prisma.aiPermission.findMany({ where: { guildId, userId } });
    return rows
      .map((row) => row.capability)
      .filter((value): value is AiCapability =>
        (AI_CAPABILITIES as readonly string[]).includes(value),
      )
      .sort();
  }

  async grantedUsers(guildId: string): Promise<Map<string, AiCapability[]>> {
    const rows = await prisma.aiPermission.findMany({ where: { guildId } });
    const map = new Map<string, AiCapability[]>();
    for (const row of rows) {
      if (!(AI_CAPABILITIES as readonly string[]).includes(row.capability)) continue;
      const list = map.get(row.userId) ?? [];
      list.push(row.capability as AiCapability);
      map.set(row.userId, list);
    }
    return map;
  }

  invalidate(guildId: string, userId: string): void {
    this.cache.delete(`${guildId}:${userId}`);
  }

  invalidateGuild(guildId: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${guildId}:`)) this.cache.delete(key);
    }
  }
}

export const aiPermissions = new AiPermissions();
