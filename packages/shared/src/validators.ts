import { z } from "zod";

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
    .max(20)
    .nullable()
    .optional(),
  applicationAcceptImageUrl: z.string().max(2000).nullable().optional(),
  applicationRejectImageUrl: z.string().max(2000).nullable().optional(),
  applicationReceivedImageUrl: z.string().max(2000).nullable().optional(),
  applicationWelcomeImageUrl: z.string().max(2000).nullable().optional(),
  applicationReviewRoleIds: z.array(z.string()).optional(),
  applicationAnnounceRoleIds: z.array(z.string()).optional(),
  channelStyle: z.any().nullable().optional(),
  suggestionChannelId: z.string().nullable().optional(),
  suggestionReviewRoleIds: z.array(z.string()).optional(),
  moderationEnabled: z.boolean().optional(),
  moderationLogChannelId: z.string().nullable().optional(),
  moderationDmEnabled: z.boolean().optional(),
  warnAutoMuteAt: z.number().int().nonnegative().nullable().optional(),
  warnAutoBanAt: z.number().int().nonnegative().nullable().optional(),
  moderationRateLimits: z.any().nullable().optional(),
  banRoleIds: z.array(z.string()).optional(),
  kickRoleIds: z.array(z.string()).optional(),
  muteRoleIds: z.array(z.string()).optional(),
  warnRoleIds: z.array(z.string()).optional(),
  reviewEnabled: z.boolean().optional(),
  welcomeEnabled: z.boolean().optional(),
  welcomeChannelId: z.string().nullable().optional(),
  goodbyeEnabled: z.boolean().optional(),
  goodbyeChannelId: z.string().nullable().optional(),
  goodbyeMessage: z.string().max(2000).nullable().optional(),
  messageLogEnabled: z.boolean().optional(),
  messageLogChannelId: z.string().nullable().optional(),
  messageLogIgnoreChannels: z.array(z.string()).nullable().optional(),
  activityEnabled: z.boolean().optional(),
  activityAnnounceChannelId: z.string().nullable().optional(),
  activityMinDailyMessages: z.number().int().nonnegative().optional(),
  activityStreakTolerance: z.number().int().nonnegative().optional(),
});

export const suggestionDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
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
