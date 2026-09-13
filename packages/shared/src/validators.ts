import { z } from "zod";
import { MAX_BET, MIN_BET, RARITIES } from "./constants.js";
import {
  cardStyleSchema,
  embedStyleSchema,
  MESSAGE_STYLE_VALUES,
} from "./messageStyle.js";
import {
  REPUTATION_ENTRY_KINDS,
  REPUTATION_ENTRY_STATUSES,
  REPUTATION_EVIDENCE_KINDS,
  REPUTATION_SEVERITIES,
} from "./reputation.js";

export const moderationRateLimitsSchema = z.object({
  ban: z.number().int().min(1).max(120).optional(),
  kick: z.number().int().min(1).max(120).optional(),
  mute: z.number().int().min(1).max(120).optional(),
  warn: z.number().int().min(1).max(120).optional(),
});

export const applicationQuestionSchema = z.object({
  label: z.string().min(1).max(100),
  placeholder: z.string().max(200).nullable().optional(),
  required: z.boolean().optional(),
  maxLength: z.number().int().min(1).max(4000).nullable().optional(),
});

export const configUpdateSchema = z.object({
  panelChannelId: z.string().nullable().optional(),
  panelMessageId: z.string().nullable().optional(),
  ticketCategoryId: z.string().nullable().optional(),
  transcriptChannelId: z.string().nullable().optional(),
  welcomeMessage: z.string().max(2000).nullable().optional(),
  closeMessage: z.string().max(2000).nullable().optional(),
  ticketNumber: z.number().int().nonnegative().optional(),
  adminRoleIds: z.array(z.string()).optional(),
  staffRoleIds: z.array(z.string()).optional(),
  closeRoleIds: z.array(z.string()).optional(),
  announcementChannelId: z.string().nullable().optional(),
  applicationRoleId: z.string().nullable().optional(),
  applicationQuestions: z
    .array(applicationQuestionSchema)
    .max(30)
    .nullable()
    .optional(),
  applicationAcceptImageUrl: z.string().max(2000).nullable().optional(),
  applicationRejectImageUrl: z.string().max(2000).nullable().optional(),
  applicationReceivedImageUrl: z.string().max(2000).nullable().optional(),
  applicationWelcomeImageUrl: z.string().max(2000).nullable().optional(),
  applicationReviewRoleIds: z.array(z.string()).optional(),
  applicationAnnounceRoleIds: z.array(z.string()).optional(),
  applicationsOpen: z.boolean().optional(),
  middlemanApplicationsOpen: z.boolean().optional(),
  middlemanApplicationRoleId: z.string().nullable().optional(),
  middlemanApplicationReviewRoleIds: z.array(z.string()).optional(),
  middlemanApplicationAnnounceRoleIds: z.array(z.string()).optional(),
  channelStyle: z.any().nullable().optional(),
  suggestionChannelId: z.string().nullable().optional(),
  suggestionPanelChannelId: z.string().nullable().optional(),
  suggestionPanelMessageId: z.string().nullable().optional(),
  suggestionReviewChannelId: z.string().nullable().optional(),
  suggestionDmEnabled: z.boolean().optional(),
  suggestionReviewEnabled: z.boolean().optional(),
  suggestionReviewRoleIds: z.array(z.string()).optional(),
  moderationEnabled: z.boolean().optional(),
  moderationLogChannelId: z.string().nullable().optional(),
  moderationDmEnabled: z.boolean().optional(),
  warnAutoMuteAt: z.number().int().nonnegative().nullable().optional(),
  warnAutoBanAt: z.number().int().nonnegative().nullable().optional(),
  moderationRateLimits: moderationRateLimitsSchema.nullable().optional(),
  banRoleIds: z.array(z.string()).optional(),
  kickRoleIds: z.array(z.string()).optional(),
  muteRoleIds: z.array(z.string()).optional(),
  warnRoleIds: z.array(z.string()).optional(),
  banVoteEnabled: z.boolean().optional(),
  banVoteChannelId: z.string().nullable().optional(),
  banVoteDefaultThreshold: z.number().int().min(1).max(500).optional(),
  banVoteJudgeRoleIds: z.array(z.string()).optional(),
  banVoteJudgeUserIds: z.array(z.string()).optional(),
  reviewEnabled: z.boolean().optional(),
  welcomeEnabled: z.boolean().optional(),
  welcomeChannelId: z.string().nullable().optional(),
  welcomeServerMessage: z.string().max(2000).nullable().optional(),
  welcomeIgnoreBots: z.boolean().optional(),
  welcomeStyle: z.enum(MESSAGE_STYLE_VALUES).optional(),
  welcomeEmbed: embedStyleSchema.partial().optional(),
  welcomeCard: cardStyleSchema.partial().optional(),
  goodbyeEnabled: z.boolean().optional(),
  goodbyeChannelId: z.string().nullable().optional(),
  goodbyeMessage: z.string().max(2000).nullable().optional(),
  goodbyeIgnoreBots: z.boolean().optional(),
  goodbyeStyle: z.enum(MESSAGE_STYLE_VALUES).optional(),
  goodbyeEmbed: embedStyleSchema.partial().optional(),
  goodbyeCard: cardStyleSchema.partial().optional(),
  boostEnabled: z.boolean().optional(),
  boostChannelId: z.string().nullable().optional(),
  boostMessage: z.string().max(2000).nullable().optional(),
  boostIgnoreBots: z.boolean().optional(),
  boostStyle: z.enum(MESSAGE_STYLE_VALUES).optional(),
  boostEmbed: embedStyleSchema.partial().optional(),
  boostCard: cardStyleSchema.partial().optional(),
  messageLogEnabled: z.boolean().optional(),
  messageLogChannelId: z.string().nullable().optional(),
  messageLogIgnoreChannels: z.array(z.string()).nullable().optional(),
  activityEnabled: z.boolean().optional(),
  activityAnnounceChannelId: z.string().nullable().optional(),
  activityMinDailyMessages: z.number().int().nonnegative().optional(),
  activityStreakTolerance: z.number().int().nonnegative().optional(),
  activityIgnoreChannels: z.array(z.string()).nullable().optional(),
  activityWeeklyEnabled: z.boolean().optional(),
});

export const suggestionDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export const activityRoleUpdateSchema = z.object({
  threshold: z.number().int().min(1).max(100000).optional(),
  type: z.enum(["MESSAGES", "STREAK"]).optional(),
});

export const activityRoleCreateSchema = z.object({
  roleId: z.string().min(1),
  type: z.enum(["MESSAGES", "STREAK"]),
  threshold: z.number().int().min(1).max(100000),
});

export const reviewCreateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).nullable().optional(),
});

export const reasonCreateSchema = z.object({
  label: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  emoji: z.string().max(64).nullable().optional(),
  roleId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
  isApplication: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
});

export const applicationDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export const reasonUpdateSchema = reasonCreateSchema.partial();

export const joinRoleUpdateSchema = z.object({
  roleId: z.string().nullable(),
  enabled: z.boolean().optional(),
  applyToBots: z.boolean().optional(),
  botRoleId: z.string().nullable().optional(),
});

export const reactionMessageCreateSchema = z.object({
  channelId: z.string(),
  messageId: z.string(),
  embedTitle: z.string().max(256).nullable().optional(),
  embedDescription: z.string().max(2000).nullable().optional(),
});

export const reactionEntryCreateSchema = z.object({
  emoji: z.string().min(1).max(64),
  roleId: z.string(),
});

export const reactionMessagePublishSchema = z.object({
  channelId: z.string().min(1),
  title: z.string().max(256).optional(),
  description: z.string().max(2000).optional(),
  color: z.number().int().min(0).max(0xffffff).nullable().optional(),
  entries: z
    .array(
      z.object({
        emoji: z.string().min(1).max(64),
        roleId: z.string().min(1),
      }),
    )
    .max(24)
    .optional(),
});

export const reactionMessageUpdateSchema = z.object({
  title: z.string().max(256).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  color: z.number().int().min(0).max(0xffffff).nullable().optional(),
  active: z.boolean().optional(),
});

export const economyConfigSchema = z.object({
  currencyName: z.string().min(1).max(32).optional(),
  currencyEmoji: z.string().max(64).nullable().optional(),
  gemName: z.string().min(1).max(32).optional(),
  gemEmoji: z.string().max(64).nullable().optional(),
  dailyCoins: z.number().int().min(0).max(1_000_000).optional(),
  dailyStreakBonus: z.number().int().min(0).max(100_000).optional(),
  workCooldownMs: z.number().int().min(60_000).max(86_400_000).optional(),
  workMin: z.number().int().min(0).max(100_000).optional(),
  workMax: z.number().int().min(0).max(1_000_000).optional(),
  startingBalance: z.number().int().min(0).max(1_000_000).optional(),
  startingGems: z.number().int().min(0).max(1_000_000).optional(),
  transferTaxPercent: z.number().int().min(0).max(25).optional(),
  maxWallet: z.number().int().min(0).max(1_000_000_000).optional(),
  maxBank: z.number().int().min(0).max(1_000_000_000).optional(),
  leaderboardPeriod: z.enum(["WEEKLY", "MONTHLY"]).optional(),
});

export const economyItemSchema = z.object({
  name: z.string().min(1).max(64),
  description: z.string().max(2000).nullable().optional(),
  priceCoins: z.number().int().min(0).optional(),
  priceGems: z.number().int().min(0).optional(),
  sellPrice: z.number().int().min(0).optional(),
  rarity: z.enum(RARITIES).optional(),
  category: z
    .enum(["CONSUMABLE", "ROLE", "BOOSTER", "COLLECTIBLE", "LUCKY_BOX"])
    .optional(),
  roleId: z.string().regex(/^\d{17,20}$/).nullable().optional(),
  effect: z.any().nullable().optional(),
  stock: z.number().int().min(0).nullable().optional(),
  maxOwned: z.number().int().min(1).optional(),
  enabled: z.boolean().optional(),
});

export const economyItemUpdateSchema = economyItemSchema.partial();

export const economyGameConfigSchema = z.object({
  enabled: z.boolean().optional(),
  minBet: z.number().int().min(1).max(1_000_000).optional(),
  maxBet: z.number().int().min(1).max(100_000_000).optional(),
  houseEdgePercent: z.number().int().min(0).max(25).optional(),
});

export const economyAdjustBalanceSchema = z.object({
  currency: z.enum(["COINS", "GEMS"]),
  amount: z.number().int().min(-1_000_000).max(1_000_000),
  reason: z.string().max(200).optional(),
});

export const economyBetSchema = z.object({
  amount: z.number().int().min(MIN_BET).max(MAX_BET),
  currency: z.enum(["COINS", "GEMS"]).default("COINS"),
});

export const economyJobSchema = z.object({
  name: z.string().min(1).max(64),
  minPay: z.number().int().min(0).max(1_000_000),
  maxPay: z.number().int().min(0).max(10_000_000),
  minLevel: z.number().int().min(1).max(100).optional(),
  cooldownMs: z.number().int().min(60_000).max(86_400_000).optional(),
  enabled: z.boolean().optional(),
});

export const economyTriviaQuestionSchema = z.object({
  question: z.string().min(1).max(500),
  options: z
    .array(z.object({ index: z.number().int().min(0).max(3), text: z.string().min(1).max(200) }))
    .min(2)
    .max(4),
  answerIndex: z.number().int().min(0).max(3),
  category: z.string().min(1).max(64),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  reward: z.number().int().min(0).optional(),
  enabled: z.boolean().optional(),
});

export const economyFishSchema = z.object({
  name: z.string().min(1).max(64),
  rarity: z.enum(RARITIES),
  minLength: z.number().int().min(1).max(10_000),
  maxLength: z.number().int().min(1).max(10_000),
  baseValue: z.number().int().min(0).max(1_000_000),
  weight: z
    .object({ min: z.number().min(0).max(100_000), max: z.number().min(0).max(100_000) })
    .nullable()
    .optional(),
  enabled: z.boolean().optional(),
});

export const economyFishUpdateSchema = economyFishSchema.partial();

export const economyBusinessDefinitionSchema = z.object({
  name: z.string().min(1).max(64),
  baseCost: z.number().int().min(1).max(1_000_000_000),
  basePayout: z.number().int().min(1).max(1_000_000_000),
  payoutIntervalMs: z.number().int().min(60_000).max(86_400_000),
  maxLevel: z.number().int().min(1).max(100).optional(),
  enabled: z.boolean().optional(),
});

export const economyBusinessDefinitionUpdateSchema =
  economyBusinessDefinitionSchema.partial();

export const reputationEntrySchema = z.object({
  userId: z.string().regex(/^\d{17,20}$/),
  kind: z.enum(REPUTATION_ENTRY_KINDS).optional(),
  severity: z.enum(REPUTATION_SEVERITIES).optional(),
  status: z.enum(REPUTATION_ENTRY_STATUSES).optional(),
  reason: z.string().trim().min(3).max(1000),
  publicSummary: z.string().trim().max(1000).nullable().optional(),
  internalNote: z.string().trim().max(2000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  evidence: z
    .array(
      z.object({
        kind: z.enum(REPUTATION_EVIDENCE_KINDS).optional(),
        label: z.string().trim().max(120).nullable().optional(),
        url: z.string().trim().max(2000).nullable().optional(),
        content: z.string().trim().max(2000).nullable().optional(),
      }),
    )
    .max(10)
    .optional(),
});

export const reputationEntryUpdateSchema = reputationEntrySchema
  .omit({ userId: true, evidence: true })
  .extend({
    reason: z.string().trim().min(3).max(1000).optional(),
  })
  .partial();

export const reputationEvidenceSchema = z.object({
  kind: z.enum(REPUTATION_EVIDENCE_KINDS).optional(),
  label: z.string().trim().max(120).nullable().optional(),
  url: z.string().trim().max(2000).nullable().optional(),
  content: z.string().trim().max(2000).nullable().optional(),
});

export const reputationSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  networkEnabled: z.boolean().optional(),
  alertOnTicket: z.boolean().optional(),
  logChannelId: z.string().nullable().optional(),
  roleIds: z.array(z.string()).optional(),
  reviewRoleIds: z.array(z.string()).optional(),
});

export const vouchSchema = z.object({
  fromUserId: z.string().regex(/^\d{17,20}$/).optional(),
  toUserId: z.string().regex(/^\d{17,20}$/),
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(1000).nullable().optional(),
  ticketId: z.string().max(40).nullable().optional(),
});
