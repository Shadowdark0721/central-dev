import type { GuildChannelStyle } from "./channelStyle.js";

export type TicketStatusValue = "OPEN" | "CLAIMED" | "CLOSED";

export interface ManageableGuildDTO {
  id: string;
  name: string;
  icon: string | null;
  botReady: boolean;
  botCanManage: boolean;
}

export interface SessionUserDTO {
  sub: string;
  username: string;
  avatar: string | null;
  guilds: ManageableGuildDTO[];
}

export interface ApplicationQuestionDTO {
  label: string;
  placeholder: string | null;
  required: boolean;
  maxLength: number | null;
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
  channelStyle: GuildChannelStyle | null;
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
