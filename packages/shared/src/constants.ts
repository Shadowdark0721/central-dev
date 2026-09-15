export const EMBED_COLOR = 0x5865f2;

export const SUCCESS_COLOR = 0x57f287;

export const DANGER_COLOR = 0xed4245;

export const TICKET_OPEN_LIMIT_PER_USER = 1;

export const REACTION_ROLE_RATE_LIMIT_MS = 500;

export const COMMUNITY_FEED_JACKPOT_MIN_NET = 500;

export const TICKET_CHANNEL_FETCH_BATCH = 100;

export const TRANSCRIPT_MAX_FETCH_ROUNDS = 10;

export const OAUTH_ADMIN_PERMISSION_BITS = 0x8 | 0x20;

export const TICKET_CHANNEL_PREFIX = "ticket-";

export const TICKETS_CATEGORY_NAME = "TICKETS";

export const PANEL_CHANNEL_NAME = "abrir-ticket";

export const TRANSCRIPTS_CHANNEL_NAME = "transcripciones";

export const SUGGESTIONS_CATEGORY_NAME = "SUGERENCIAS";

export const SUGGESTIONS_PANEL_CHANNEL_NAME = "sugerir";

export const SUGGESTIONS_CHANNEL_NAME = "sugerencias";

export const SUGGESTIONS_REVIEW_CHANNEL_NAME = "revision-sugerencias";
export const ACTIVITY_ANNOUNCE_CHANNEL_NAME = "anuncios-actividad";

export const MODERATION_LOGS_CHANNEL_NAME = "logs";

export const OWNER_DISCORD_USER_IDS: readonly string[] = ["1451323308871254138"];

export const ECONOMY_DEFAULTS = {
  startingBalance: 100,
  startingGems: 0,
  dailyCoins: 250,
  dailyStreakBonus: 50,
  workMin: 50,
  workMax: 250,
  workCooldownMs: 3600_000,
  transferTaxPercent: 2,
  maxWallet: 1_000_000,
  maxBank: 5_000_000,
  leaderboardPeriod: "WEEKLY",
} as const;

export const GAME_IDS = [
  "CRASH",
  "MINES",
  "BLACKJACK",
  "ROULETTE",
  "FISHING",
  "TRIVIA",
  "HIGHERLOWER",
  "DUNGEON",
  "COINFLIP",
  "DICE",
] as const;

export type GameId = (typeof GAME_IDS)[number];

export const GAME_DEFAULT_EDGE: Record<GameId, number> = {
  CRASH: 3,
  MINES: 5,
  BLACKJACK: 2,
  ROULETTE: 5,
  FISHING: 0,
  TRIVIA: 0,
  HIGHERLOWER: 4,
  DUNGEON: 0,
  COINFLIP: 0,
  DICE: 0,
};

export const RARITIES = [
  "COMMON",
  "UNCOMMON",
  "RARE",
  "EPIC",
  "LEGENDARY",
  "MYTHIC",
] as const;

export type Rarity = (typeof RARITIES)[number];

export const ITEM_CATEGORIES = [
  "CONSUMABLE",
  "ROLE",
  "BOOSTER",
  "COLLECTIBLE",
  "LUCKY_BOX",
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const MIN_BET = 10;

export const MAX_BET = 100_000;

export const SESSION_TTL_MS = 15 * 60 * 1000;

export const SESSION_CLEANUP_INTERVAL_MS = 60 * 1000;

export const CRASH_TICK_MS = 1000;

export const RARITY_COLORS: Record<Rarity, number> = {
  COMMON: 0x95a5a6,
  UNCOMMON: 0x57f287,
  RARE: 0x3498db,
  EPIC: 0x9b59b6,
  LEGENDARY: 0xf1c40f,
  MYTHIC: 0xe74c3c,
};

export const DELETED_MESSAGES_RETENTION_DAYS = 3;
