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
  avatarBorderWidth: z.number().int().min(0).max(20).default(10),
  avatarSize: z.number().int().min(16).max(512).default(280),
  font: z.enum(CARD_FONT_VALUES).default("POPPINS"),
  textColor: hexColorSchema.default("#ffffff"),
  backgroundColor: hexColorSchema.default("#000000"),
  backgroundImageUrl: z.string().max(2000).default(""),
  overlayColor: hexColorSchema.default("#000000"),
  overlayOpacity: z.number().int().min(0).max(100).default(40),
  title: z.string().max(256).default("BIENVENIDO"),
  subtitle: z.string().max(2000).default("{{server}} te estaba esperando. Ya somos {{members}}."),
  showUsernameLine: z.boolean().default(true),
  width: z.number().int().min(320).max(1024).default(1024),
  height: z.number().int().min(160).max(768).default(560),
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

export const DEFAULT_WELCOME_CARD: CardStyleDTO = {
  showAvatar: true,
  avatarBorderColor: "#ffffff",
  avatarBorderWidth: 10,
  avatarSize: 280,
  font: "POPPINS",
  textColor: "#ffffff",
  backgroundColor: "#1a1d24",
  backgroundImageUrl: "",
  overlayColor: "#0b0d12",
  overlayOpacity: 28,
  title: "BIENVENIDO",
  subtitle: "{{server}} te estaba esperando. Ya somos {{members}}.",
  showUsernameLine: true,
  width: 1024,
  height: 560,
};

export const DEFAULT_GOODBYE_CARD: CardStyleDTO = {
  showAvatar: true,
  avatarBorderColor: "#dbe4ff",
  avatarBorderWidth: 10,
  avatarSize: 280,
  font: "POPPINS",
  textColor: "#ffffff",
  backgroundColor: "#12151c",
  backgroundImageUrl: "",
  overlayColor: "#0b0d12",
  overlayOpacity: 32,
  title: "HASTA PRONTO",
  subtitle: "{{server}} te va a extrañar. Quedamos {{members}}.",
  showUsernameLine: true,
  width: 1024,
  height: 560,
};

export const DEFAULT_BOOST_CARD: CardStyleDTO = {
  showAvatar: true,
  avatarBorderColor: "#f47fff",
  avatarBorderWidth: 10,
  avatarSize: 280,
  font: "POPPINS",
  textColor: "#ffffff",
  backgroundColor: "#1a0b1f",
  backgroundImageUrl: "",
  overlayColor: "#14091a",
  overlayOpacity: 38,
  title: "GRACIAS POR EL BOOST",
  subtitle: "{{server}} brilla mas gracias a ti. Vamos {{boost}} boosts.",
  showUsernameLine: true,
  width: 1024,
  height: 560,
};

export const DEFAULT_CARD_STYLE: CardStyleDTO = { ...DEFAULT_WELCOME_CARD };

export const DEFAULT_WELCOME_SERVER_MESSAGE =
  "{{userMention}} acaba de entrar a {{server}}. Bienvenido, ya somos {{members}}.";

export const DEFAULT_GOODBYE_MESSAGE =
  "{{user}} se fue de {{server}}. Quedamos {{members}}.";

export const DEFAULT_BOOST_MESSAGE = "{{userMention}}";

export const DEFAULT_BOOST_EMBED: EmbedStyleDTO = {
  ...DEFAULT_EMBED_STYLE,
  color: "#f47fff",
  title: "Gracias por el boost",
  description:
    "Gracias por tu apoyo, ahora tenemos {{boost}} mejoras activas. Tu energia hace que nuestra comunidad crezca y brille mas.",
};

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