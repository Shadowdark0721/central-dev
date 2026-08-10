import { existsSync } from "node:fs";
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

const FONT_FILES: Array<{ path: string; family: string }> = [
  { path: "C:/Windows/Fonts/arialbd.ttf", family: "CardSans" },
  { path: "C:/Windows/Fonts/arial.ttf", family: "CardSans" },
  { path: "C:/Windows/Fonts/impact.ttf", family: "CardImpact" },
  {
    path: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    family: "CardSans",
  },
  {
    path: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    family: "CardSans",
  },
  {
    path: "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    family: "CardSans",
  },
];

let fontsReady = false;

function ensureFonts(): void {
  if (fontsReady) return;
  fontsReady = true;
  const fonts = GlobalFonts as typeof GlobalFonts & {
    loadSystemFonts?: () => void;
  };
  try {
    fonts.loadSystemFonts?.();
  } catch {
  }
  for (const file of FONT_FILES) {
    try {
      if (!existsSync(file.path)) continue;
      if (GlobalFonts.has(file.family)) continue;
      GlobalFonts.registerFromPath(file.path, file.family);
    } catch {
    }
  }
}

function resolveFamily(font: CardFont): string {
  ensureFonts();
  if (font === "IMPACT" && GlobalFonts.has("CardImpact")) {
    return "CardImpact";
  }
  if (GlobalFonts.has("CardSans")) {
    return "CardSans";
  }
  const preferred: Record<CardFont, string[]> = {
    POPPINS: ["Poppins", "Segoe UI", "Arial", "DejaVu Sans", "sans-serif"],
    MONTSERRAT: ["Montserrat", "Segoe UI", "Arial", "DejaVu Sans", "sans-serif"],
    SPACE_GROTESK: [
      "Space Grotesk",
      "Segoe UI",
      "Arial",
      "DejaVu Sans",
      "sans-serif",
    ],
    IMPACT: ["Impact", "Arial Black", "Arial", "DejaVu Sans", "sans-serif"],
  };
  try {
    const available = new Set(GlobalFonts.families.map((entry) => entry.family));
    const found = preferred[font].find((name) => available.has(name));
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
    ensureFonts();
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

    const family = resolveFamily(style.font);
    const titleSize = Math.max(22, Math.round(width / 13));
    const usernameSize = Math.max(15, Math.round(width / 30));
    const subtitleSize = Math.max(13, Math.round(width / 34));
    const gap = 10;
    const avatarSize = style.showAvatar ? Math.max(0, style.avatarSize) : 0;

    let stackHeight = 0;
    if (avatarSize > 0) stackHeight += avatarSize;
    if (ctx.title) {
      if (stackHeight > 0) stackHeight += gap;
      stackHeight += titleSize;
    }
    if (style.showUsernameLine) {
      if (stackHeight > 0) stackHeight += gap;
      stackHeight += usernameSize;
    }
    if (ctx.subtitle) {
      if (stackHeight > 0) stackHeight += gap;
      stackHeight += subtitleSize;
    }

    let cursor = Math.max(24, (height - stackHeight) / 2);
    const centerX = width / 2;
    const maxTextWidth = Math.max(0, width - 48);

    if (avatarSize > 0) {
      const radius = avatarSize / 2;
      const avatarY = cursor + radius;
      const borderRgb = hexToRgb(style.avatarBorderColor);
      g.beginPath();
      g.arc(centerX, avatarY, radius, 0, Math.PI * 2);
      g.fillStyle = `rgb(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b})`;
      g.fill();

      const inner = Math.max(0, radius - Math.max(0, style.avatarBorderWidth));
      g.save();
      g.beginPath();
      g.arc(centerX, avatarY, inner, 0, Math.PI * 2);
      g.clip();
      const avatarImg = ctx.avatarUrl
        ? await loadImage(ctx.avatarUrl).catch(() => null)
        : null;
      if (avatarImg) {
        coverDraw(
          g,
          avatarImg,
          centerX - inner,
          avatarY - inner,
          inner * 2,
          inner * 2,
        );
      } else {
        const placeholder = g.createLinearGradient(
          centerX - inner,
          avatarY - inner,
          centerX + inner,
          avatarY + inner,
        );
        placeholder.addColorStop(0, "#5865F2");
        placeholder.addColorStop(1, "#eb459e");
        g.fillStyle = placeholder;
        g.fillRect(centerX - inner, avatarY - inner, inner * 2, inner * 2);
        g.fillStyle = "rgba(255,255,255,0.9)";
        g.font = `800 ${Math.max(16, Math.round(inner))}px ${family}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(
          (ctx.username || "?").charAt(0).toUpperCase(),
          centerX,
          avatarY + 1,
        );
      }
      g.restore();
      cursor += avatarSize + gap;
    }

    const textRgb = hexToRgb(style.textColor);
    const textColor = `rgb(${textRgb.r}, ${textRgb.g}, ${textRgb.b})`;
    g.textAlign = "center";
    g.textBaseline = "top";
    g.fillStyle = textColor;

    const title = (ctx.title || "").trim() || "Bienvenido";
    g.font = `900 ${titleSize}px ${family}`;
    g.fillText(title, centerX, cursor, maxTextWidth);
    cursor += titleSize + gap;

    if (style.showUsernameLine) {
      g.globalAlpha = 0.9;
      g.font = `600 ${usernameSize}px ${family}`;
      g.fillText(`@${ctx.username || "usuario"}`, centerX, cursor, maxTextWidth);
      g.globalAlpha = 1;
      cursor += usernameSize + gap;
    }

    if (ctx.subtitle?.trim()) {
      g.globalAlpha = 0.75;
      g.font = `500 ${subtitleSize}px ${family}`;
      g.fillText(ctx.subtitle.trim(), centerX, cursor, Math.max(0, width - 64));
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
    } catch {
      return null;
    }
  }
}
