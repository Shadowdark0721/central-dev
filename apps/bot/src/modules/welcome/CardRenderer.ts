import {
  createCanvas,
  type SKRSContext2D,
  loadImage,
  GlobalFonts,
  type Image,
} from "@napi-rs/canvas";
import type { CardFont, CardStyleDTO } from "@central-dev/shared";

export interface CardRenderContext {
  avatarUrl: string | null;
  username: string;
  title: string;
  subtitle: string;
}

const FONT_FAMILY: Record<CardFont, string[]> = {
  POPPINS: ["Poppins", "Segoe UI", "sans-serif"],
  MONTSERRAT: ["Montserrat", "Segoe UI", "sans-serif"],
  SPACE_GROTESK: ["Space Grotesk", "Segoe UI", "sans-serif"],
  IMPACT: ["Impact", "Arial Black", "Segoe UI", "sans-serif"],
};

function resolveFamily(font: CardFont): string {
  const candidates = FONT_FAMILY[font];
  try {
    const available = GlobalFonts.families.map((f) => f.family);
    const found = candidates.find((name) => available.includes(name));
    return found ?? "sans-serif";
  } catch {
    return "sans-serif";
  }
}

function coverDraw(
  ctx: SKRSContext2D,
  image: Image,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = image.width * scale;
  const sh = image.height * scale;
  ctx.drawImage(image, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const value = parseInt(full || "000000", 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

export class CardRenderer {
  async render(style: CardStyleDTO, ctx: CardRenderContext): Promise<Buffer> {
    const width = style.width;
    const height = style.height;
    const canvas = createCanvas(width, height);
    const g = canvas.getContext("2d");
    const rgb = hexToRgb(style.backgroundColor);

    g.fillStyle = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    g.fillRect(0, 0, width, height);

    if (style.backgroundImageUrl) {
      const bg = await loadImage(style.backgroundImageUrl).catch(() => null);
      if (bg) {
        coverDraw(g, bg, 0, 0, width, height);
      }
    }

    const overlay = hexToRgb(style.overlayColor);
    g.fillStyle = `rgba(${overlay.r}, ${overlay.g}, ${overlay.b}, ${Math.min(
      1,
      Math.max(0, style.overlayOpacity / 100),
    )})`;
    g.fillRect(0, 0, width, height);

    const textRgb = hexToRgb(style.textColor);
    const textColor = `rgb(${textRgb.r}, ${textRgb.g}, ${textRgb.b})`;
    g.textAlign = "center";
    g.fillStyle = textColor;

    const family = resolveFamily(style.font);
    const centerY = height / 2;
    const avatarSize = style.avatarSize;
    const gap = 16;

    let cursor = centerY - (avatarSize + gap) / 2;

    if (style.showAvatar && avatarSize > 0) {
      const radius = avatarSize / 2;
      const avatarX = width / 2;
      const avatarY = cursor + radius;
      const borderRgb = hexToRgb(style.avatarBorderColor);
      g.beginPath();
      g.arc(avatarX, avatarY, radius, 0, Math.PI * 2);
      g.fillStyle = `rgb(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b})`;
      g.fill();
      const inner = Math.max(0, radius - Math.max(0, style.avatarBorderWidth));
      g.beginPath();
      g.arc(avatarX, avatarY, inner, 0, Math.PI * 2);
      g.clip();
      const avatarImg = ctx.avatarUrl
        ? await loadImage(ctx.avatarUrl).catch(() => null)
        : null;
      if (avatarImg) {
        coverDraw(g, avatarImg, avatarX - inner, avatarY - inner, inner * 2, inner * 2);
      } else {
        const placeholder = g.createLinearGradient(
          avatarX - inner,
          avatarY - inner,
          avatarX + inner,
          avatarY + inner,
        );
        placeholder.addColorStop(0, "#5865F2");
        placeholder.addColorStop(1, "#eb459e");
        g.fillStyle = placeholder;
        g.fillRect(avatarX - inner, avatarY - inner, inner * 2, inner * 2);
        g.fillStyle = "rgba(255,255,255,0.9)";
        g.font = `800 ${Math.max(16, Math.round(inner))}px sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(ctx.username.charAt(0).toUpperCase(), avatarX, avatarY + 1);
      }
      g.restore();
      cursor += avatarSize + gap;
    }

    g.textBaseline = "top";
    const titleSize = Math.max(22, Math.round(width / 13));
    g.font = `900 ${titleSize}px ${family}`;
    g.fillText(
      ctx.title || "Bienvenido",
      width / 2,
      cursor,
      Math.max(0, width - 48),
    );
    cursor += titleSize;

    if (style.showUsernameLine) {
      cursor += Math.round(titleSize * 0.35);
      const usernameSize = Math.max(15, Math.round(width / 30));
      g.globalAlpha = 0.9;
      g.font = `600 ${usernameSize}px ${family}`;
      g.fillText(`@${ctx.username}`.trim(), width / 2, cursor, Math.max(0, width - 48));
      g.globalAlpha = 1;
      cursor += usernameSize + Math.round(usernameSize * 0.5);
    }

    if (ctx.subtitle) {
      const subtitleSize = Math.max(13, Math.round(width / 34));
      g.globalAlpha = 0.75;
      g.font = `500 ${subtitleSize}px ${family}`;
      g.fillText(ctx.subtitle, width / 2, cursor, Math.max(0, width - 64));
      g.globalAlpha = 1;
    }

    return canvas.toBuffer("image/png");
  }

  async renderWithFallback(
    style: CardStyleDTO,
    ctx: CardRenderContext,
  ): Promise<Buffer | null> {
    try {
      return await this.render(style, ctx);
    } catch (err) {
      return null;
    }
  }
}