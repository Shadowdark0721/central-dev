import type { ReactNode } from "react";
import type {
  TicketMessageDTO,
  TranscriptEmbedFieldInput,
  TranscriptEmbedInput,
  TranscriptStickerInput,
} from "@central-dev/shared";
import { Avatar } from "./Avatar";

const EMOJI_RE = /<a?:[a-zA-Z0-9_]+:(\d{17,20})>/g;
const LINK_SPLIT_RE = /(https?:\/\/[^\s<>"']+)/g;

function linkify(text: string, key: string): ReactNode[] {
  const parts = text.split(LINK_SPLIT_RE);
  return parts.map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={`${key}-l${index}`}
        href={part}
        target="_blank"
        rel="noreferrer"
        className="msg-link"
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function renderRichText(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(EMOJI_RE.source, "g");
  while ((match = re.exec(text)) !== null) {
    nodes.push(
      <span key={`${key}-t${index}`}>
        {linkify(text.slice(last, match.index), `${key}-t${index}`)}
      </span>,
    );
    index += 1;
    const token = match[0];
    const animated = token.startsWith("<a:");
    nodes.push(
      <img
        key={`${key}-e${index}`}
        className="msg-emoji"
        src={`https://cdn.discordapp.com/emojis/${match[1]}.${animated ? "gif" : "png"}`}
        alt={token}
        loading="lazy"
      />,
    );
    index += 1;
    last = match.index + token.length;
  }
  nodes.push(
    <span key={`${key}-t${index}`}>
      {linkify(text.slice(last), `${key}-t${index}`)}
    </span>,
  );
  return nodes;
}

function stickerPreview(sticker: TranscriptStickerInput): string {
  return sticker.format === 3
    ? `https://cdn.discordapp.com/stickers/${sticker.id}.png`
    : sticker.url;
}

function EmbedField({ field }: { field: TranscriptEmbedFieldInput }) {
  return (
    <div className={field.inline ? "msg-embed__field msg-embed__field--inline" : "msg-embed__field"}>
      <span className="msg-embed__field-name">{renderRichText(field.name, "fn")}</span>
      <span className="msg-embed__field-value">{renderRichText(field.value, "fv")}</span>
    </div>
  );
}

function EmbedCard({ embed }: { embed: TranscriptEmbedInput }) {
  const borderStyle = embed.color
    ? { borderLeftColor: `#${embed.color.toString(16).padStart(6, "0")}` }
    : undefined;
  const media = embed.videoUrl ? (
    <video className="msg-embed__media" src={embed.videoUrl} controls playsInline />
  ) : embed.imageUrl ? (
    <img className="msg-embed__media" src={embed.imageUrl} alt="" loading="lazy" />
  ) : null;
  return (
    <div className="msg-embed" style={borderStyle}>
      <div className="msg-embed__top">
        <div className="msg-embed__body">
          {embed.authorName && (
            <div className="msg-embed__author">
              {embed.authorIconUrl && (
                <img
                  className="msg-embed__author-icon"
                  src={embed.authorIconUrl}
                  alt=""
                  loading="lazy"
                />
              )}
              <span>{embed.authorName}</span>
            </div>
          )}
          {embed.title &&
            (embed.url ? (
              <a
                className="msg-embed__title"
                href={embed.url}
                target="_blank"
                rel="noreferrer"
              >
                {renderRichText(embed.title, "et")}
              </a>
            ) : (
              <div className="msg-embed__title">
                {renderRichText(embed.title, "et")}
              </div>
            ))}
          {embed.description && (
            <div className="msg-embed__description">
              {renderRichText(embed.description, "ed")}
            </div>
          )}
          {embed.fields && embed.fields.length > 0 && (
            <div className="msg-embed__fields">
              {embed.fields.map((field, index) => (
                <EmbedField key={index} field={field} />
              ))}
            </div>
          )}
          {embed.footerText && (
            <div className="msg-embed__footer">
              {embed.footerText}
              {embed.timestamp
                ? ` · ${new Date(embed.timestamp).toLocaleString("es")}`
                : ""}
            </div>
          )}
        </div>
        {embed.thumbnailUrl && (
          <img
            className="msg-embed__thumb"
            src={embed.thumbnailUrl}
            alt=""
            loading="lazy"
          />
        )}
      </div>
      {media}
    </div>
  );
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i;

export function TranscriptTimeline({
  messages,
}: {
  messages: TicketMessageDTO[];
}) {
  return (
    <div className="timeline">
      {messages.map((message) => (
        <div key={message.id} className="timeline__item">
          <div className="timeline__avatar">
            <Avatar
              src={message.authorAvatarUrl}
              name={message.authorName ?? message.authorId}
              size="sm"
            />
          </div>
          <div className="timeline__body">
            <div className="timeline__head">
              <span className="timeline__author">
                {message.authorName ?? message.authorId}
              </span>
              <span
                className="text-mono"
                style={{ color: "var(--text-faint)" }}
              >
                {new Date(message.sentAt).toLocaleString("es")}
              </span>
            </div>
            {message.content && (
              <div className="timeline__content">
                {renderRichText(message.content, `c${message.id}`)}
              </div>
            )}
            {message.stickerUrls && message.stickerUrls.length > 0 && (
              <div className="msg-stickers">
                {message.stickerUrls.map((sticker) => (
                  <img
                    key={sticker.id}
                    className="msg-sticker"
                    src={stickerPreview(sticker)}
                    alt={sticker.name}
                    title={sticker.name}
                    loading="lazy"
                  />
                ))}
              </div>
            )}
            {message.attachmentUrls && message.attachmentUrls.length > 0 && (
              <div className="app-row" style={{ flexWrap: "wrap" }}>
                {message.attachmentUrls.map((attachment) =>
                  IMAGE_EXT_RE.test(attachment.url) ? (
                    <a
                      key={attachment.url}
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="msg-att-img-wrap"
                    >
                      <img
                        className="msg-att-img"
                        src={attachment.url}
                        alt={attachment.name}
                        loading="lazy"
                      />
                    </a>
                  ) : (
                    <a
                      key={attachment.url}
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="timeline__attach"
                    >
                      {attachment.name}
                    </a>
                  ),
                )}
              </div>
            )}
            {message.embeds && message.embeds.length > 0 && (
              <div className="msg-embeds">
                {message.embeds.map((embed, index) => (
                  <EmbedCard key={`${message.id}-e${index}`} embed={embed} />
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
