export const REPUTATION_ENTRY_KINDS = ["BLACKLIST", "WATCHLIST", "SCAM"] as const;
export type ReputationEntryKindValue = (typeof REPUTATION_ENTRY_KINDS)[number];

export const REPUTATION_ENTRY_STATUSES = [
  "PENDING",
  "ACTIVE",
  "REVOKED",
] as const;
export type ReputationEntryStatusValue =
  (typeof REPUTATION_ENTRY_STATUSES)[number];

export const REPUTATION_SEVERITIES = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
] as const;
export type ReputationSeverityValue = (typeof REPUTATION_SEVERITIES)[number];

export const REPUTATION_EVIDENCE_KINDS = ["LINK", "IMAGE", "TEXT"] as const;
export type ReputationEvidenceKindValue =
  (typeof REPUTATION_EVIDENCE_KINDS)[number];

export const REPUTATION_KIND_LABELS: Record<ReputationEntryKindValue, string> = {
  BLACKLIST: "Blacklist",
  WATCHLIST: "Vigilancia",
  SCAM: "Estafa",
};

export const REPUTATION_STATUS_LABELS: Record<
  ReputationEntryStatusValue,
  string
> = {
  PENDING: "En revision",
  ACTIVE: "Activo",
  REVOKED: "Revocado",
};

export const REPUTATION_SEVERITY_LABELS: Record<
  ReputationSeverityValue,
  string
> = {
  LOW: "Baja",
  MEDIUM: "Media",
  HIGH: "Alta",
  CRITICAL: "Critica",
};

export const REPUTATION_KIND_WEIGHT: Record<ReputationEntryKindValue, number> = {
  SCAM: 42,
  BLACKLIST: 22,
  WATCHLIST: 8,
};

export const REPUTATION_SEVERITY_MULTIPLIER: Record<
  ReputationSeverityValue,
  number
> = {
  LOW: 0.5,
  MEDIUM: 1,
  HIGH: 1.5,
  CRITICAL: 2,
};

export const REPUTATION_TAG_PRESETS = [
  "no-pago",
  "no-entrega",
  "estafa",
  "abuso",
  "acoso",
  "evasion",
  "suplantacion",
  "reventa",
  "menor-de-edad",
  "multicuenta",
] as const;

export const REPUTATION_VOUCH_SOURCES = [
  "DISCORD",
  "DASHBOARD",
  "TICKET",
] as const;
export type ReputationVouchSourceValue =
  (typeof REPUTATION_VOUCH_SOURCES)[number];

export const REPUTATION_MAX_COMMUNITIES = 25;
export const REPUTATION_BASE_SCORE = 50;
export const REPUTATION_VOUCH_CAP = 40;
export const REPUTATION_REVIEW_CAP = 25;

export interface ReputationTier {
  key: string;
  label: string;
  color: number;
  min: number;
}

export const REPUTATION_TIERS: ReputationTier[] = [
  { key: "EXCELENTE", label: "Excelente", color: 0x1abc9c, min: 85 },
  { key: "CONFIABLE", label: "Confiable", color: 0x57f287, min: 70 },
  { key: "NEUTRO", label: "Neutro", color: 0x95a5a6, min: 50 },
  { key: "PRECAUCION", label: "Precaucion", color: 0xfee75c, min: 30 },
  { key: "RIESGO", label: "Riesgo", color: 0xe67e22, min: 10 },
  { key: "BLOQUEADO", label: "Bloqueado", color: 0xed4245, min: 0 },
];

export const REPUTATION_NO_DATA_TIER: ReputationTier = {
  key: "SIN_DATOS",
  label: "Sin datos",
  color: 0x5865f2,
  min: 0,
};

export function reputationTierFor(score: number): ReputationTier {
  for (const tier of REPUTATION_TIERS) {
    if (score >= tier.min) {
      return tier;
    }
  }
  return REPUTATION_NO_DATA_TIER;
}

export interface ReputationScoreEntry {
  kind: ReputationEntryKindValue;
  severity: ReputationSeverityValue;
  status: ReputationEntryStatusValue;
}

export interface ReputationScoreVouch {
  rating: number;
  verified: boolean;
}

export interface ReputationScoreTicketReview {
  rating: number;
}

export interface ReputationScoreInput {
  entries: ReputationScoreEntry[];
  vouches: ReputationScoreVouch[];
  ticketReviews?: ReputationScoreTicketReview[];
}

export interface ReputationScoreResult {
  score: number;
  tier: ReputationTier;
  hasData: boolean;
  positivePoints: number;
  negativePoints: number;
}

export function entryPenalty(entry: ReputationScoreEntry): number {
  if (entry.status !== "ACTIVE") {
    return 0;
  }
  const weight = REPUTATION_KIND_WEIGHT[entry.kind] ?? 0;
  const multiplier = REPUTATION_SEVERITY_MULTIPLIER[entry.severity] ?? 1;
  return weight * multiplier;
}

export function computeReputationScore(
  input: ReputationScoreInput,
): ReputationScoreResult {
  const negativePoints = input.entries.reduce(
    (total, entry) => total + entryPenalty(entry),
    0,
  );

  let vouchPoints = 0;
  for (const vouch of input.vouches) {
    if (!vouch.verified) {
      continue;
    }
    vouchPoints += (vouch.rating - 2.5) * 2;
  }
  const vouchContribution = Math.max(
    -REPUTATION_VOUCH_CAP,
    Math.min(REPUTATION_VOUCH_CAP, vouchPoints),
  );

  let reviewContribution = 0;
  const reviews = input.ticketReviews ?? [];
  if (reviews.length >= 3) {
    const average =
      reviews.reduce((total, review) => total + review.rating, 0) /
      reviews.length;
    reviewContribution = Math.max(
      -REPUTATION_REVIEW_CAP,
      Math.min(REPUTATION_REVIEW_CAP, (average - 3) * 8),
    );
  }

  const positivePoints = vouchContribution + reviewContribution;
  const score = Math.max(
    0,
    Math.min(100, Math.round(REPUTATION_BASE_SCORE + positivePoints - negativePoints)),
  );

  const hasData =
    input.entries.length > 0 ||
    input.vouches.length > 0 ||
    reviews.length > 0;

  return {
    score,
    tier: hasData ? reputationTierFor(score) : REPUTATION_NO_DATA_TIER,
    hasData,
    positivePoints: Math.round(positivePoints * 100) / 100,
    negativePoints: Math.round(negativePoints * 100) / 100,
  };
}

export function summarizeRatings(
  ratings: number[],
): { total: number; average: number | null; distribution: Record<string, number> } {
  const distribution: Record<string, number> = {
    "1": 0,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0,
  };
  let sum = 0;
  for (const rating of ratings) {
    const key = String(rating);
    distribution[key] = (distribution[key] ?? 0) + 1;
    sum += rating;
  }
  return {
    total: ratings.length,
    average:
      ratings.length > 0
        ? Math.round((sum / ratings.length) * 100) / 100
        : null,
    distribution,
  };
}
