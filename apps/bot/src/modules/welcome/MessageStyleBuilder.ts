import {
  EmbedBuilder,
  AttachmentBuilder,
  type Guild,
} from "discord.js";
import {
  type CardStyleDTO,
  type EmbedStyleDTO,
  type MessageStyle,
  renderTemplate,
} from "@central-dev/shared";
import { CardRenderer } from "./CardRenderer.js";

export interface MessageTemplateContext {
  user: string;
  userMention: string;
  username: string;
  server: string;
  memberCount: number;
  boost: number;
  avatarUrl: string | null;
}

export interface EventMessageConfig {
  content: string;
  style: MessageStyle;
  embed: EmbedStyleDTO;
  card: CardStyleDTO;
}

export interface BuiltMessage {
  content?: string;
  embeds: EmbedBuilder[];
  files: AttachmentBuilder[];
}

export function contextFromGuild(
  guild: Guild,
  memberCount: number,
): Pick<MessageTemplateContext, "server" | "memberCount" | "boost"> {
  return {
    server: guild.name,
    memberCount,
    boost: guild.premiumSubscriptionCount ?? 0,
  };
}

function hexToInt(hex: string): number {
  const clean = hex.replace("#", "");
  const value = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
  return Number.isNaN(value) ? 0x5865f2 : value;
}

const cardRenderer = new CardRenderer();

export class MessageStyleBuilder {
  async build(
    config: EventMessageConfig,
    context: MessageTemplateContext,
  ): Promise<BuiltMessage> {
    const render = (template: string) =>
      renderTemplate(template ?? "", {
        user: context.user,
        userMention: context.userMention,
        username: context.username,
        server: context.server,
        memberCount: context.memberCount,
        boost: context.boost,
      });

    const content = config.content?.trim() ? render(config.content) : undefined;

    if (config.style === "TEXT") {
      return { content, embeds: [], files: [] };
    }

    if (config.style === "CARD") {
      const png = await cardRenderer.renderWithFallback(config.card, {
        avatarUrl: context.avatarUrl,
        username: context.username,
        title: render(config.card.title),
        subtitle: render(config.card.subtitle),
      });
      if (png) {
        const attachment = new AttachmentBuilder(png, {
          name: "cartel.png",
        });
        const cardEmbed = new EmbedBuilder()
          .setColor(hexToInt(config.embed.color || config.card.avatarBorderColor || "#5865F2"))
          .setImage("attachment://cartel.png");
        return { content, embeds: [cardEmbed], files: [attachment] };
      }
      const embed = new EmbedBuilder()
        .setColor(hexToInt(config.embed.color || "#5865F2"))
        .setTitle(render(config.card.title) || "Bienvenido")
        .setDescription(render(config.card.subtitle) || render(config.content));
      return { content, embeds: [embed], files: [] };
    }

    const { embed } = config;
    const builder = new EmbedBuilder().setColor(hexToInt(embed.color));
    if (embed.authorName?.trim()) {
      builder.setAuthor({
        name: render(embed.authorName),
        ...(embed.authorIconUrl?.trim()
          ? { iconURL: embed.authorIconUrl }
          : {}),
        ...(embed.authorUrl?.trim() ? { url: embed.authorUrl } : {}),
      });
    }
    if (embed.title?.trim()) {
      builder.setTitle(render(embed.title));
    }
    if (embed.titleUrl?.trim()) {
      builder.setURL(embed.titleUrl);
    }
    if (embed.description?.trim()) {
      builder.setDescription(render(embed.description));
    }
    if (embed.thumbnailUrl?.trim()) {
      builder.setThumbnail(embed.thumbnailUrl);
    }
    if (embed.imageUrl?.trim()) {
      builder.setImage(embed.imageUrl);
    }
    const fields = embed.fields
      .filter((field) => field.name?.trim() || field.value?.trim())
      .map((field) => ({
        name: render(field.name || "\u200b").slice(0, 256),
        value: render(field.value || "\u200b").slice(0, 1024),
        inline: Boolean(field.inline),
      }));
    if (fields.length > 0) {
      builder.addFields(fields.slice(0, 25));
    }
    if (embed.footerText?.trim()) {
      builder.setFooter({
        text: render(embed.footerText),
        ...(embed.footerIconUrl?.trim() ? { iconURL: embed.footerIconUrl } : {}),
      });
    }
    if (embed.timestamp) {
      builder.setTimestamp();
    }
    return { content, embeds: [builder], files: [] };
  }
}

export const messageStyleBuilder = new MessageStyleBuilder();