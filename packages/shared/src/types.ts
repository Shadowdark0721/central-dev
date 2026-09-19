import type { GuildChannelStyle } from "./channelStyle.js";
import type { CardStyleDTO, EmbedStyleDTO, MessageStyle } from "./messageStyle.js";
import type {
  TranscriptEmbedInput,
  TranscriptStickerInput,
} from "./transcript.js";

export type TicketStatusValue = "OPEN" | "CLAIMED" | "CLOSED";

export interface ManageableGuildDTO {
  id: string;
  name: string;
  icon: string | null;
  botReady: boolean;
  botCanManage: boolean;
  accessLevel?: "VIEW" | "FULL";
}

export interface SessionUserDTO {
  sub: string;
  username: string;
  avatar: string | null;
  guilds: ManageableGuildDTO[];
}

export type DashboardAccessLevelValue = "VIEW" | "FULL";

export interface GuildAccessEntryDTO {
  userId: string;
  username: string | null;
  avatar: string | null;
  level: DashboardAccessLevelValue;
  createdAt: string;
}

export interface GuildAccessListDTO {
  items: GuildAccessEntryDTO[];
}

export interface ApplicationQuestionDTO {
  label: string;
  placeholder: string | null;
  required: boolean;
  maxLength: number | null;
}

export interface BanVoteDTO {
  id: string;
  guildId: string;
  targetUserId: string;
  targetUserName: string | null;
  targetAvatarUrl: string | null;
  requiredVotes: number;
  forVotes: number;
  status: "ACTIVE" | "PASSED" | "CANCELLED" | "JUDGE_BANNED";
  reason: string | null;
  messageId: string | null;
  channelId: string | null;
  createdById: string;
  judgeBannedById: string | null;
  closedAt: string | null;
  createdAt: string;
}

export interface BanVoteListDTO {
  items: BanVoteDTO[];
  total: number;
}

export interface GuildConfigDTO {
  id: string;
  panelChannelId: string | null;
  panelMessageId: string | null;
  ticketCategoryId: string | null;
  transcriptChannelId: string | null;
  welcomeMessage: string | null;
  closeMessage: string | null;
  ticketNumber: number;
  adminRoleIds: string[];
  staffRoleIds: string[];
  closeRoleIds: string[];
  announcementChannelId: string | null;
  applicationRoleId: string | null;
  applicationQuestions: ApplicationQuestionDTO[] | null;
  applicationAcceptImageUrl: string | null;
  applicationRejectImageUrl: string | null;
  applicationReceivedImageUrl: string | null;
  applicationWelcomeImageUrl: string | null;
  applicationReviewRoleIds: string[];
  applicationAnnounceRoleIds: string[];
  applicationsOpen: boolean;
  middlemanApplicationsOpen: boolean;
  middlemanApplicationRoleId: string | null;
  middlemanApplicationReviewRoleIds: string[];
  middlemanApplicationAnnounceRoleIds: string[];
  channelStyle: GuildChannelStyle | null;
  suggestionChannelId: string | null;
  suggestionPanelChannelId: string | null;
  suggestionPanelMessageId: string | null;
  suggestionReviewChannelId: string | null;
  suggestionDmEnabled: boolean;
  suggestionReviewEnabled: boolean;
  suggestionReviewRoleIds: string[];
  moderationEnabled: boolean;
  moderationLogChannelId: string | null;
  moderationDmEnabled: boolean;
  warnAutoMuteAt: number | null;
  warnAutoBanAt: number | null;
  moderationRateLimits: ModerationRateLimits | null;
  banRoleIds: string[];
  kickRoleIds: string[];
  muteRoleIds: string[];
  warnRoleIds: string[];
  banVoteEnabled: boolean;
  banVoteChannelId: string | null;
  banVoteDefaultThreshold: number;
  banVoteJudgeRoleIds: string[];
  banVoteJudgeUserIds: string[];
  reviewEnabled: boolean;
  welcomeEnabled: boolean;
  welcomeChannelId: string | null;
  welcomeServerMessage: string | null;
  welcomeIgnoreBots: boolean;
  welcomeStyle: MessageStyle;
  welcomeEmbed: EmbedStyleDTO;
  welcomeCard: CardStyleDTO;
  goodbyeEnabled: boolean;
  goodbyeChannelId: string | null;
  goodbyeMessage: string | null;
  goodbyeIgnoreBots: boolean;
  goodbyeStyle: MessageStyle;
  goodbyeEmbed: EmbedStyleDTO;
  goodbyeCard: CardStyleDTO;
  boostEnabled: boolean;
  boostChannelId: string | null;
  boostMessage: string | null;
  boostIgnoreBots: boolean;
  boostStyle: MessageStyle;
  boostEmbed: EmbedStyleDTO;
  boostCard: CardStyleDTO;
  messageLogEnabled: boolean;
  messageLogChannelId: string | null;
  messageLogIgnoreChannels: string[] | null;
  activityEnabled: boolean;
  activityAnnounceChannelId: string | null;
  activityMinDailyMessages: number;
  activityStreakTolerance: number;
  activityIgnoreChannels: string[] | null;
  activityWeeklyEnabled: boolean;
}

export interface ModerationRateLimits {
  ban: number;
  kick: number;
  mute: number;
  warn: number;
}

export type SuggestionStatusValue =
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED";

export interface SuggestionDTO {
  id: string;
  guildId: string;
  authorId: string;
  authorName: string | null;
  authorAvatarUrl: string | null;
  title: string;
  description: string;
  status: SuggestionStatusValue;
  upvotes: number;
  downvotes: number;
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface SuggestionListDTO {
  items: SuggestionDTO[];
  total: number;
}

export interface WarnUserDTO {
  username: string | null;
  avatar: string | null;
}

export interface WarnDTO {
  id: string;
  guildId: string;
  userId: string;
  moderatorId: string;
  reason: string;
  revokedAt: string | null;
  revokedById: string | null;
  createdAt: string;
  user?: WarnUserDTO | null;
  moderator?: WarnUserDTO | null;
}

export interface WarnListDTO {
  items: WarnDTO[];
  total: number;
}

export interface ForcedNickDTO {
  id: string;
  guildId: string;
  userId: string;
  nickname: string;
  setById: string | null;
  createdAt: string;
  updatedAt: string;
  user?: WarnUserDTO | null;
  setBy?: WarnUserDTO | null;
}

export interface ForcedNickListDTO {
  items: ForcedNickDTO[];
  total: number;
}

export interface TicketBlacklistDTO {
  id: string;
  guildId: string;
  userId: string;
  reason: string | null;
  addedById: string | null;
  createdAt: string;
  updatedAt: string;
  user?: WarnUserDTO | null;
  addedBy?: WarnUserDTO | null;
}

export interface TicketBlacklistListDTO {
  items: TicketBlacklistDTO[];
  total: number;
}

export interface StaffReviewDTO {
  id: string;
  ticketId: string;
  ticketLabel: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface StaffProfileDTO {
  staffId: string;
  userName: string | null;
  userAvatarUrl: string | null;
  badges: string[];
  ticketsAttended: number;
  reviewCount: number;
  average: number | null;
  distribution: Record<string, number>;
  recentReviews: StaffReviewDTO[];
}

export interface StaffProfileListDTO {
  items: StaffProfileDTO[];
}

export interface ActivityRoleDTO {
  id: string;
  guildId: string;
  roleId: string;
  roleName: string | null;
  roleColor: number | null;
  type: "MESSAGES" | "STREAK";
  threshold: number;
}

export interface ActivityLeaderboardEntryDTO {
  userId: string;
  userName: string | null;
  userAvatarUrl: string | null;
  totalMessages: number;
  currentStreak: number;
  longestStreak: number;
  rank: number;
}

export interface ActivityLeaderboardDTO {
  items: ActivityLeaderboardEntryDTO[];
  total: number;
}

export interface ActivityRoleProgressDTO {
  roleId: string;
  threshold: number;
  reached: boolean;
}

export interface ActivityProfileDTO {
  userId: string;
  userName: string | null;
  userAvatarUrl: string | null;
  totalMessages: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDay: string | null;
  nextMessagesRole: number | null;
  nextStreakRole: number | null;
  messagesRoles: ActivityRoleProgressDTO[];
  streakRoles: ActivityRoleProgressDTO[];
}

export interface ActivitySetupResultDTO {
  ok: boolean;
  reason?: string;
  created?: string[];
  existing?: string[];
  registered?: number;
  assigned?: number;
  announceChannelId?: string;
}

export interface ActivityWeeklyResultDTO {
  ok: boolean;
  reason?: string;
  announced?: number;
}

export interface ReasonDTO {
  id: string;
  guildId: string;
  label: string;
  description: string | null;
  emoji: string | null;
  roleId: string | null;
  categoryId: string | null;
  enabled: boolean;
  isApplication: boolean;
  sortOrder: number;
  ticketCounter: number;
  ticketCycle: number;
}

export interface TicketDTO {
  id: string;
  number: number;
  cycle: number;
  guildId: string;
  channelId: string;
  openerId: string;
  openerName: string | null;
  openerAvatarUrl: string | null;
  reasonId: string | null;
  reason: string | null;
  status: TicketStatusValue;
  claimedById: string | null;
  closedById: string | null;
  closedAt: string | null;
  transcriptUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TranscriptAttachmentDTO {
  name: string;
  url: string;
}

export interface TicketMessageDTO {
  id: string;
  authorId: string;
  authorName: string | null;
  authorAvatarUrl: string | null;
  content: string;
  attachmentUrls: TranscriptAttachmentDTO[] | null;
  stickerUrls: TranscriptStickerInput[] | null;
  embeds: TranscriptEmbedInput[] | null;
  sentAt: string;
}

export interface TicketDetailDTO extends TicketDTO {
  messages: TicketMessageDTO[];
}

export interface TicketListDTO {
  items: TicketDTO[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TicketReasonCounterDTO {
  reasonId: string;
  label: string;
  emoji: string | null;
  counter: number;
  open: number;
  numbers: number[];
}

export interface TicketSummaryDTO {
  open: number;
  claimed: number;
  closed: number;
  total: number;
  byReason: TicketReasonCounterDTO[];
}

export interface JoinRoleDTO {
  guildId: string;
  roleId: string | null;
  enabled: boolean;
  applyToBots: boolean;
  botRoleId: string | null;
}

export interface ReactionRoleEntryDTO {
  id: string;
  emoji: string;
  roleId: string;
}

export interface ReactionRoleMessageDTO {
  id: string;
  guildId: string;
  channelId: string;
  messageId: string;
  embedTitle: string | null;
  embedDescription: string | null;
  embedColor: number | null;
  active: boolean;
  entries: ReactionRoleEntryDTO[];
}

export interface ReactionMessageEntryInputDTO {
  emoji: string;
  roleId: string;
}

export interface ReactionMessagePublishInputDTO {
  channelId: string;
  title?: string;
  description?: string;
  color?: number | null;
  entries?: ReactionMessageEntryInputDTO[];
}

export interface ReactionMessageUpdateInputDTO {
  title?: string | null;
  description?: string | null;
  color?: number | null;
  active?: boolean;
}

export interface PanelSyncResultDTO {
  ok: boolean;
  reason?: string;
}

export type ApplicationStatusValue = "PENDING" | "ACCEPTED" | "REJECTED";

export interface ApplicationAnswerDTO {
  label: string;
  answer: string;
}

export interface ApplicationDTO {
  id: string;
  guildId: string;
  ticketId: string;
  userId: string;
  userName: string | null;
  userAvatarUrl: string | null;
  reasonId: string | null;
  reasonLabel: string;
  answers: ApplicationAnswerDTO[];
  status: ApplicationStatusValue;
  decidedById: string | null;
  decidedAt: string | null;
  announced: boolean;
  notified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationListDTO {
  items: ApplicationDTO[];
  total: number;
}

export interface ApplicationBatchResultDTO {
  ok: boolean;
  reason?: string;
  total?: number;
  assigned?: number;
  dmSent?: number;
  announced?: number;
  notified?: number;
}

export interface AuditEntryDTO {
  id: string;
  guildId: string | null;
  actorId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  targetName: string | null;
  targetAvatarUrl: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditListDTO {
  items: AuditEntryDTO[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DeletedAttachmentDTO {
  id: string;
  name: string;
  url: string;
  contentType: string | null;
  size: number;
}

export interface DeletedStickerDTO {
  id: string;
  name: string;
  url: string;
}

export interface DeletedMessageDTO {
  id: string;
  guildId: string;
  channelId: string;
  channelName: string | null;
  messageId: string | null;
  kind: string;
  bulkCount: number | null;
  authorId: string | null;
  authorName: string | null;
  authorAvatarUrl: string | null;
  deletedById: string | null;
  deletedByName: string | null;
  deletedByAvatarUrl: string | null;
  content: string | null;
  attachments: unknown[] | null;
  embeds: unknown[] | null;
  stickers: unknown[] | null;
  messageCreatedAt: string | null;
  createdAt: string;
  expiresAt: string;
  saved: boolean;
}

export interface DeletedMessageListDTO {
  items: DeletedMessageDTO[];
  total: number;
  page: number;
  pageSize: number;
}

export type EconomyCurrencyValue = "COINS" | "GEMS";

export interface EconomyConfigDTO {
  guildId: string;
  currencyName: string;
  currencyEmoji: string | null;
  gemName: string;
  gemEmoji: string | null;
  dailyCoins: number;
  dailyStreakBonus: number;
  workCooldownMs: number;
  workMin: number;
  workMax: number;
  startingBalance: number;
  startingGems: number;
  transferTaxPercent: number;
  maxWallet: number;
  maxBank: number;
  leaderboardPeriod: "WEEKLY" | "MONTHLY";
}

export interface EconomyProfileDTO {
  userId: string;
  username: string | null;
  userAvatarUrl: string | null;
  wallet: number;
  bank: number;
  gems: number;
  totalEarned: number;
  totalSpent: number;
  totalWagered: number;
  totalWon: number;
  dailyStreak: number;
  level: number;
  xp: number;
  dungeonLevel: number;
  netWorth: number;
}

export interface EconomyTransactionDTO {
  id: string;
  guildId: string;
  userId: string | null;
  type: string;
  currency: EconomyCurrencyValue;
  amount: number;
  balanceAfter: number;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface EconomyTransactionListDTO {
  items: EconomyTransactionDTO[];
  total: number;
}

export interface EconomyItemDTO {
  id: string;
  guildId: string;
  name: string;
  description: string | null;
  priceCoins: number;
  priceGems: number;
  sellPrice: number;
  rarity: string;
  category: string;
  roleId: string | null;
  effect: Record<string, unknown> | null;
  stock: number | null;
  maxOwned: number;
  enabled: boolean;
}

export interface EconomyInventoryEntryDTO {
  itemId: string;
  name: string;
  description: string | null;
  rarity: string;
  category: string;
  quantity: number;
  sellPrice: number;
  maxOwned: number;
}

export interface EconomyGameConfigDTO {
  guildId: string;
  game: string;
  enabled: boolean;
  minBet: number;
  maxBet: number;
  houseEdgePercent: number;
}

export interface EconomyJobDTO {
  id: string;
  guildId: string;
  name: string;
  minPay: number;
  maxPay: number;
  minLevel: number;
  cooldownMs: number;
  enabled: boolean;
}

export interface EconomyBusinessDTO {
  id: string;
  guildId: string;
  name: string;
  level: number;
  baseCost: number;
  basePayout: number;
  payoutIntervalMs: number;
  nextPayoutAt: string | null;
}

export interface EconomyFishDTO {
  id: string;
  guildId: string;
  name: string;
  rarity: string;
  minLength: number;
  maxLength: number;
  baseValue: number;
  weight: Record<string, number> | null;
  enabled: boolean;
}

export interface FishCatchDTO {
  id: string;
  guildId: string;
  userId: string;
  fishId: string;
  fishName: string;
  rarity: string;
  length: number;
  weight: number | null;
  soldFor: number | null;
  createdAt: string;
}

export interface EconomyTriviaQuestionDTO {
  id: string;
  guildId: string;
  question: string;
  options: { index: number; text: string }[];
  answerIndex: number;
  category: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  reward: number;
  enabled: boolean;
}

export interface LeaderboardEntryDTO {
  userId: string;
  username: string | null;
  total: number;
  rank: number;
}

export interface LeaderboardDTO {
  items: LeaderboardEntryDTO[];
  total: number;
}

export interface GameResultDTO {
  game: string;
  bet: number;
  payout: number;
  net: number;
  message: string;
}

export interface ReputationEvidenceDTO {
  id: string;
  kind: "LINK" | "IMAGE" | "TEXT";
  label: string | null;
  url: string | null;
  content: string | null;
  addedById: string | null;
  createdAt: string;
}

export interface ReputationEntryDTO {
  id: string;
  guildId: string;
  guildName: string | null;
  userId: string;
  kind: "BLACKLIST" | "WATCHLIST" | "SCAM";
  status: "PENDING" | "ACTIVE" | "REVOKED";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  reason: string;
  publicSummary: string | null;
  internalNote: string | null;
  tags: string[];
  addedById: string | null;
  addedBy?: WarnUserDTO | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidence: ReputationEvidenceDTO[];
}

export interface ReputationEntryListDTO {
  items: ReputationEntryDTO[];
  total: number;
}

export interface VouchDTO {
  id: string;
  guildId: string;
  guildName: string | null;
  fromUserId: string;
  fromUser?: WarnUserDTO | null;
  toUserId: string;
  ticketId: string | null;
  verified: boolean;
  verifiedAt: string | null;
  rating: number;
  comment: string | null;
  source: "DISCORD" | "DASHBOARD" | "TICKET";
  revokedAt: string | null;
  createdAt: string;
}

export interface VouchListDTO {
  items: VouchDTO[];
  total: number;
}

export interface RatingSummaryDTO {
  total: number;
  average: number | null;
  distribution: Record<string, number>;
}

export interface ReputationSanctionSummaryDTO {
  warnings: number;
  activeWarnings: number;
  ticketsOpened: number;
  ticketsAttended: number;
  messages: number;
}

export interface ReputationProfileDTO {
  userId: string;
  scope: "guild" | "network";
  score: number;
  tier: string;
  tierLabel: string;
  hasData: boolean;
  positivePoints: number;
  negativePoints: number;
  counts: {
    blacklist: number;
    watchlist: number;
    scam: number;
    revoked: number;
    pending: number;
  };
  entries: ReputationEntryDTO[];
  vouches: VouchDTO[];
  vouchSummary: RatingSummaryDTO;
  verifiedVouches: number;
  unverifiedVouches: number;
  reviewSummary: RatingSummaryDTO;
  sanctions: ReputationSanctionSummaryDTO;
  communities: Array<{ id: string; name: string | null; entries: number }>;
  user: WarnUserDTO | null;
}

export interface ReputationSettingsDTO {
  guildId: string;
  enabled: boolean;
  networkEnabled: boolean;
  alertOnTicket: boolean;
  logChannelId: string | null;
  roleIds: string[];
  reviewRoleIds: string[];
}

export interface ReputationLeaderboardEntryDTO {
  userId: string;
  userName: string | null;
  userAvatarUrl: string | null;
  vouchCount: number;
  average: number | null;
  score: number;
  tier: string;
  rank: number;
}

export interface ReputationLeaderboardDTO {
  items: ReputationLeaderboardEntryDTO[];
}

export interface PublicReputationEvidenceDTO {
  kind: "LINK" | "IMAGE" | "TEXT";
  label: string | null;
  url: string | null;
}

export interface PublicReputationEntryDTO {
  id: string;
  userId: string;
  kind: "BLACKLIST" | "WATCHLIST" | "SCAM";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  summary: string;
  tags: string[];
  evidence: PublicReputationEvidenceDTO[];
  createdAt: string;
  guildId: string;
  guildName: string | null;
}

export interface PublicReputationVouchDTO {
  id: string;
  verified: boolean;
  rating: number;
  comment: string | null;
  createdAt: string;
  guildId: string;
  guildName: string | null;
  fromUserId: string;
}

export interface PublicReputationDTO {
  userId: string;
  user: WarnUserDTO | null;
  score: number;
  tier: string;
  tierLabel: string;
  hasData: boolean;
  counts: {
    blacklist: number;
    watchlist: number;
    scam: number;
    revoked: number;
    pending: number;
  };
  vouchSummary: RatingSummaryDTO;
  verifiedVouches: number;
  unverifiedVouches: number;
  reviewSummary: RatingSummaryDTO;
  communities: Array<{ id: string; name: string | null; entries: number }>;
  entries: PublicReputationEntryDTO[];
  vouches: PublicReputationVouchDTO[];
}

export interface PublicReputationLogDTO {
  total: number;
  items: PublicReputationEntryDTO[];
  communities: Array<{ id: string; name: string | null; count: number }>;
}
