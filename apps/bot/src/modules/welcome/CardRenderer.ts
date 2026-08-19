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
  if (w <= 0 || h <= 0 || image.width <= 0 || image.height <= 0) {
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const scale = Math.max(w / image.width, h / image.height);
  const sw = image.width * scale;
  const sh = image.height * scale;
  ctx.drawImage(image, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
  ctx.restore();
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

function wrapLines(
  g: SKRSContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned || maxLines <= 0 || maxWidth <= 0) {
    return [];
  }
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (lines.length >= maxLines) {
      break;
    }
    const trial = current ? `${current} ${word}` : word;
    if (!current || g.measureText(trial).width <= maxWidth) {
      current = trial;
      continue;
    }
    lines.push(current);
    current = word;
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  const lastIndex = lines.length - 1;
  if (lastIndex >= 0) {
    let last = lines[lastIndex] ?? "";
    if (g.measureText(last).width > maxWidth) {
      while (last.length > 1 && g.measureText(`${last}...`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[lastIndex] = `${last}...`;
    }
  }
  return lines.slice(0, maxLines);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class CardRenderer {
  async render(style: CardStyleDTO, ctx: CardRenderContext): Promise<Buffer> {
    ensureFonts();
    const width = clamp(Math.round(style.width || 800), 320, 1024);
    const height = clamp(Math.round(style.height || 450), 160, 768);
    const canvas = createCanvas(width, height);
    const g = canvas.getContext("2d");
    const rgb = hexToRgb(style.backgroundColor);

    g.save();
    g.beginPath();
    g.rect(0, 0, width, height);
    g.clip();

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
    const padX = Math.max(28, Math.round(width * 0.06));
    const padY = Math.max(24, Math.round(height * 0.07));
    const innerH = Math.max(80, height - padY * 2);
    const maxTextWidth = Math.max(80, width - padX * 2);
    const centerX = width / 2;

    const titleText = (ctx.title || "").trim();
    const subtitleText = (ctx.subtitle || "").trim();
    const usernameText = style.showUsernameLine
      ? `@${(ctx.username || "usuario").trim()}`
      : "";

    let avatarSize = style.showAvatar ? Math.max(0, Math.round(style.avatarSize)) : 0;
    avatarSize = Math.min(avatarSize, Math.round(width * 0.34), Math.round(innerH * 0.5));
    let titleSize = clamp(Math.round(height * 0.088), 18, 44);
    let usernameSize = clamp(Math.round(height * 0.048), 13, 22);
    let subtitleSize = clamp(Math.round(height * 0.042), 12, 20);
    let gap = clamp(Math.round(height * 0.02), 6, 12);

    let titleLines: string[] = [];
    let subtitleLines: string[] = [];
    let stackHeight = 0;

    for (let step = 0; step < 10; step++) {
      g.font = `bold ${titleSize}px ${family}`;
      titleLines = titleText ? wrapLines(g, titleText, maxTextWidth, 2) : [];
      g.font = `bold ${usernameSize}px ${family}`;
      const usernameFits = usernameText
        ? wrapLines(g, usernameText, maxTextWidth, 1)
        : [];
      g.font = `${subtitleSize}px ${family}`;
      subtitleLines = subtitleText ? wrapLines(g, subtitleText, maxTextWidth, 3) : [];

      stackHeight = 0;
      if (avatarSize > 0) {
        stackHeight += avatarSize;
      }
      if (titleLines.length > 0) {
        if (stackHeight > 0) stackHeight += gap;
        stackHeight += titleLines.length * titleSize;
      }
      if (usernameFits.length > 0) {
        if (stackHeight > 0) stackHeight += gap;
        stackHeight += usernameSize;
      }
      if (subtitleLines.length > 0) {
        if (stackHeight > 0) stackHeight += gap;
        stackHeight += subtitleLines.length * Math.round(subtitleSize * 1.2);
      }

      if (stackHeight <= innerH) {
        break;
      }
      if (avatarSize > 64) {
        avatarSize = Math.max(64, Math.round(avatarSize * 0.86));
        continue;
      }
      titleSize = Math.max(16, titleSize - 2);
      usernameSize = Math.max(12, usernameSize - 1);
      subtitleSize = Math.max(11, subtitleSize - 1);
      gap = Math.max(4, gap - 1);
    }

    let cursor = padY + Math.max(0, (innerH - stackHeight) / 2);

    if (avatarSize > 0) {
      const radius = avatarSize / 2;
      const minCenter = radius + 4;
      const maxCenter = height - radius - 4;
      const avatarY = clamp(cursor + radius, minCenter, maxCenter);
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
        g.fillStyle = "rgba(255,255,255,0.92)";
        g.font = `bold ${Math.max(16, Math.round(inner))}px ${family}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(
          (ctx.username || "?").charAt(0).toUpperCase(),
          centerX,
          avatarY + 1,
        );
      }
      g.restore();
      cursor = avatarY + radius + gap;
    }

    const textRgb = hexToRgb(style.textColor);
    const textColor = `rgb(${textRgb.r}, ${textRgb.g}, ${textRgb.b})`;
    g.textAlign = "center";
    g.textBaseline = "top";
    g.fillStyle = textColor;

    if (titleLines.length > 0) {
      g.font = `bold ${titleSize}px ${family}`;
      for (const line of titleLines) {
        g.fillText(line, centerX, cursor, maxTextWidth);
        cursor += titleSize;
      }
      cursor += gap;
    }

    if (usernameText) {
      g.globalAlpha = 0.92;
      g.font = `bold ${usernameSize}px ${family}`;
      g.fillText(usernameText, centerX, cursor, maxTextWidth);
      g.globalAlpha = 1;
      cursor += usernameSize + gap;
    }

    if (subtitleLines.length > 0) {
      g.globalAlpha = 0.82;
      g.font = `${subtitleSize}px ${family}`;
      const lineH = Math.round(subtitleSize * 1.2);
      for (const line of subtitleLines) {
        g.fillText(line, centerX, cursor, maxTextWidth);
        cursor += lineH;
      }
      g.globalAlpha = 1;
    }

    g.restore();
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
