import { z } from "zod";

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
});

export const reasonCreateSchema = z.object({
  label: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  emoji: z.string().max(64).nullable().optional(),
  roleId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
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
