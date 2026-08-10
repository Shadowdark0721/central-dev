import { z } from "zod";

export const MESSAGE_STYLE_VALUES = ["TEXT", "EMBED", "CARD"] as const;

export type MessageStyle = (typeof MESSAGE_STYLE_VALUES)[number];

export const CARD_FONT_VALUES = [
  "POPPINS",
  "MONTSERRAT",
  "SPACE_GROTESK",
  "IMPACT",
] as const;

export type CardFont = (typeof CARD_FONT_VALUES)[number];

export interface EmbedFieldStyleDTO {
  name: string;
  value: string;
  inline: boolean;
}

export interface EmbedStyleDTO {
  color: string;
  authorName: string;
  authorIconUrl: string;
  authorUrl: string;
  title: string;
  titleUrl: string;
  description: string;
  thumbnailUrl: string;
  imageUrl: string;
  fields: EmbedFieldStyleDTO[];
  footerText: string;
  footerIconUrl: string;
  timestamp: boolean;
}

export interface CardStyleDTO {
  showAvatar: boolean;
  avatarBorderColor: string;
  avatarBorderWidth: number;
  avatarSize: number;
  font: CardFont;
  textColor: string;
  backgroundColor: string;
  backgroundImageUrl: string;
  overlayColor: string;
  overlayOpacity: number;
  title: string;
  subtitle: string;
  showUsernameLine: boolean;
  width: number;
  height: number;
}

export const embedFieldSchema = z.object({
  name: z.string().max(256).default(""),
  value: z.string().max(1024).default(""),
  inline: z.boolean().default(false),
});

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#5865F2");

export const embedStyleSchema = z.object({
  color: hexColorSchema,
  authorName: z.string().max(256).default(""),
  authorIconUrl: z.string().max(2000).default(""),
  authorUrl: z.string().max(2000).default(""),
  title: z.string().max(256).default(""),
  titleUrl: z.string().max(2000).default(""),
  description: z.string().max(2000).default(""),
  thumbnailUrl: z.string().max(2000).default(""),
  imageUrl: z.string().max(2000).default(""),
  fields: z.array(embedFieldSchema).max(25).default([]),
  footerText: z.string().max(256).default(""),
  footerIconUrl: z.string().max(2000).default(""),
  timestamp: z.boolean().default(false),
});

export const cardStyleSchema = z.object({
  showAvatar: z.boolean().default(true),
  avatarBorderColor: hexColorSchema,
  avatarBorderWidth: z.number().int().min(0).max(20).default(3),
  avatarSize: z.number().int().min(16).max(512).default(128),
  font: z.enum(CARD_FONT_VALUES).default("POPPINS"),
  textColor: hexColorSchema.default("#ffffff"),
  backgroundColor: hexColorSchema.default("#000000"),
  backgroundImageUrl: z.string().max(2000).default(""),
  overlayColor: hexColorSchema.default("#000000"),
  overlayOpacity: z.number().int().min(0).max(100).default(40),
  title: z.string().max(256).default("WELCOME"),
  subtitle: z.string().max(2000).default(""),
  showUsernameLine: z.boolean().default(true),
  width: z.number().int().min(320).max(1024).default(800),
  height: z.number().int().min(160).max(768).default(450),
});

export const DEFAULT_EMBED_STYLE: EmbedStyleDTO = {
  color: "#5865F2",
  authorName: "",
  authorIconUrl: "",
  authorUrl: "",
  title: "",
  titleUrl: "",
  description: "",
  thumbnailUrl: "",
  imageUrl: "",
  fields: [],
  footerText: "",
  footerIconUrl: "",
  timestamp: false,
};

export const DEFAULT_CARD_STYLE: CardStyleDTO = {
  showAvatar: true,
  avatarBorderColor: "#5865F2",
  avatarBorderWidth: 3,
  avatarSize: 128,
  font: "POPPINS",
  textColor: "#ffffff",
  backgroundColor: "#000000",
  backgroundImageUrl: "",
  overlayColor: "#000000",
  overlayOpacity: 40,
  title: "WELCOME",
  subtitle: "",
  showUsernameLine: true,
  width: 800,
  height: 450,
};

export const DEFAULT_WELCOME_SERVER_MESSAGE =
  "Bienvenido {{userMention}} a {{server}}! Ya somos {{members}} miembros.";

export const DEFAULT_GOODBYE_MESSAGE =
  "{{user}} abandono {{server}}. Nos quedamos en {{members}} miembros.";

export const DEFAULT_BOOST_MESSAGE =
  "{{userMention}} hizo boost a {{server}}! Ya son {{boost}} boosts.";

export const MESSAGE_PLACEHOLDERS = [
  "{{user}}",
  "{{userMention}}",
  "{{username}}",
  "{{server}}",
  "{{members}}",
  "{{memberCount}}",
  "{{boost}}",
] as const;

export function resolveEmbedStyle(input: unknown): EmbedStyleDTO {
  if (input && typeof input === "object") {
    const result = embedStyleSchema.safeParse(input);
    if (result.success) {
      return result.data as EmbedStyleDTO;
    }
  }
  return { ...DEFAULT_EMBED_STYLE };
}

export function resolveCardStyle(input: unknown): CardStyleDTO {
  if (input && typeof input === "object") {
    const result = cardStyleSchema.safeParse(input);
    if (result.success) {
      return result.data as CardStyleDTO;
    }
  }
  return { ...DEFAULT_CARD_STYLE };
}