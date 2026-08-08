export const RETENTION_QUEST_TYPES = [
  "MESSAGES",
  "GAMES_PLAYED",
  "GAMES_WON",
  "DAILY_CLAIM",
  "WORK",
] as const;

export type RetentionQuestType = (typeof RETENTION_QUEST_TYPES)[number];

export interface QuestConfig {
  type: RetentionQuestType;
  target: number;
  rewardCoins: number;
  rewardGems: number;
}

export const QUEST_REWARD_CONFIG: QuestConfig[] = [
  { type: "MESSAGES", target: 30, rewardCoins: 300, rewardGems: 5 },
  { type: "GAMES_PLAYED", target: 3, rewardCoins: 200, rewardGems: 0 },
  { type: "GAMES_WON", target: 2, rewardCoins: 400, rewardGems: 10 },
  { type: "DAILY_CLAIM", target: 1, rewardCoins: 100, rewardGems: 0 },
  { type: "WORK", target: 2, rewardCoins: 150, rewardGems: 0 },
];

export const GIVEAWAY_DURATION_PRESETS_MS: { label: string; value: number }[] = [
  { label: "1 minuto", value: 60_000 },
  { label: "1 hora", value: 3_600_000 },
  { label: "6 horas", value: 6 * 3_600_000 },
  { label: "24 horas", value: 24 * 3_600_000 },
  { label: "3 dias", value: 3 * 24 * 3_600_000 },
];

export interface AchievementDefinition {
  key: string;
  name: string;
  description: string;
  emoji: string;
  rewardCoins: number;
  rewardGems: number;
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    key: "first_message",
    name: "Primer paso",
    description: "Escribi tu primer mensaje en el servidor.",
    emoji: "\u{1F4AC}",
    rewardCoins: 100,
    rewardGems: 0,
  },
  {
    key: "messages_100",
    name: "Boca llena",
    description: "Acumula 100 mensajes.",
    emoji: "\u{1F4A6}",
    rewardCoins: 250,
    rewardGems: 5,
  },
  {
    key: "messages_1000",
    name: "Capacitor",
    description: "Acumula 1.000 mensajes.",
    emoji: "\u{1F4E2}",
    rewardCoins: 1000,
    rewardGems: 25,
  },
  {
    key: "streak_7",
    name: "Racha semanal",
    description: "Activo 7 dias seguidos.",
    emoji: "\u{1F3C5}",
    rewardCoins: 500,
    rewardGems: 15,
  },
  {
    key: "streak_30",
    name: "Imparable",
    description: "Activo 30 dias seguidos.",
    emoji: "\u2B50",
    rewardCoins: 2500,
    rewardGems: 100,
  },
  {
    key: "game_10",
    name: "Jugador chip",
    description: "Juga 10 partidas.",
    emoji: "\u{1F3B2}",
    rewardCoins: 300,
    rewardGems: 0,
  },
  {
    key: "game_win_10",
    name: "Aprendiz de TA",
    description: "Gana 10 partidas de la casa.",
    emoji: "\u{1F3C6}",
    rewardCoins: 600,
    rewardGems: 15,
  },
  {
    key: "work_10",
    name: "Jornada laboral",
    description: "Trabaja 10 veces.",
    emoji: "\u{1F4BC}",
    rewardCoins: 400,
    rewardGems: 5,
  },
  {
    key: "daily_claim_5",
    name: "Rutinario",
    description: "Reclama el daily 5 dias.",
    emoji: "\u{1F4C5}",
    rewardCoins: 500,
    rewardGems: 10,
  },
  {
    key: "rich_500k",
    name: "Titulo del casino",
    description: "Supera las 500.000 monedas.",
    emoji: "\u{1FA99}",
    rewardCoins: 0,
    rewardGems: 150,
  },
];

export interface BackupComponentId {
  id: string;
  label: string;
}

export const BACKUP_COMPONENTS: BackupComponentId[] = [
  { id: "roles", label: "Roles" },
  { id: "channels", label: "Canales" },
  { id: "forums", label: "Foros" },
  { id: "perms", label: "Permisos" },
  { id: "emojis", label: "Emojis" },
  { id: "stickers", label: "Stickers" },
  { id: "config", label: "Config" },
];

export const BACKUP_DEFAULT_ROTATION = 5;

export const BACKUP_SCHEDULE_ROTATION_MS = {
  DAILY: 24 * 3_600_000,
  WEEKLY: 7 * 24 * 3_600_000,
  MONTHLY: 30 * 24 * 3_600_000,
} as const;

export type BackupFrequency = keyof typeof BACKUP_SCHEDULE_ROTATION_MS;