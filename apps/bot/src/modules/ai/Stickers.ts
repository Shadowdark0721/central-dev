import type { Guild } from "discord.js";
import { prisma } from "@central-dev/db";
import { aiAssistant } from "./AiAssistantService.js";
import { normalizeWords } from "./AiPermissions.js";

export type StickerEntry = { id: string; name: string; note: string; usable: boolean };

const PNG = 1;
const APNG = 2;
const MAX_ANALYSIS_PER_RUN = 5;

export async function stickerCatalog(guild: Guild): Promise<StickerEntry[]> {
  const stickers = await guild.stickers.fetch().catch(() => null);
  if (!stickers || stickers.size === 0) return [];
  const notes = await prisma.aiStickerNote
    .findMany({ where: { guildId: guild.id } })
    .catch(() => []);
  const byId = new Map(notes.map((note) => [note.stickerId, note.note]));
  return [...stickers.values()].map((sticker) => ({
    id: sticker.id,
    name: sticker.name,
    note: byId.get(sticker.id) ?? sticker.description ?? "",
    usable: sticker.format === PNG || sticker.format === APNG,
  }));
}

export async function warmStickerNotes(guild: Guild): Promise<number> {
  if (!aiAssistant.visionReady) return 0;
  const stickers = await guild.stickers.fetch().catch(() => null);
  if (!stickers || stickers.size === 0) return 0;
  const existing = await prisma.aiStickerNote
    .findMany({ where: { guildId: guild.id }, select: { stickerId: true } })
    .catch(() => []);
  const known = new Set(existing.map((row) => row.stickerId));
  let analyzed = 0;

  for (const sticker of stickers.values()) {
    if (analyzed >= MAX_ANALYSIS_PER_RUN) break;
    if (known.has(sticker.id)) continue;
    if (sticker.format !== PNG && sticker.format !== APNG) continue;
    const response = await fetch(sticker.url).catch(() => null);
    if (!response || !response.ok) continue;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > 3_000_000) continue;
    const note = await aiAssistant.describeSticker(
      { mimeType: "image/png", data: buffer.toString("base64") },
      sticker.name,
    );
    if (!note) continue;
    await prisma.aiStickerNote
      .upsert({
        where: { guildId_stickerId: { guildId: guild.id, stickerId: sticker.id } },
        create: {
          guildId: guild.id,
          stickerId: sticker.id,
          name: sticker.name,
          note,
        },
        update: { name: sticker.name, note },
      })
      .catch(() => undefined);
    analyzed += 1;
  }

  return analyzed;
}

export function stickerPrompt(entries: StickerEntry[]): string | null {
  const usable = entries.filter((entry) => entry.usable);
  if (usable.length === 0) return null;
  const lines = usable
    .map((entry) => `- ${entry.name}${entry.note ? `: ${entry.note}` : ""}`)
    .join("\n");
  return [
    "Stickers disponibles en el servidor:",
    lines,
    "Si uno encaja de verdad con la respuesta, agregá al final el marcador [[sticker:NOMBRE]] con el nombre exacto. Maximo uno, y solo si suma: no lo uses en respuestas serias o tristes.",
  ].join("\n");
}

export function extractStickers(
  text: string,
  entries: StickerEntry[],
): { text: string; stickerIds: string[] } {
  const used: string[] = [];
  const cleaned = text
    .replace(/\[\[\s*sticker\s*:\s*([^\]]{1,80})\]\]/gi, (_match, raw: string) => {
      const token = normalizeWords(raw);
      const found = entries.find(
        (entry) => entry.usable && (normalizeWords(entry.name) === token || entry.id === raw.trim()),
      );
      if (found && !used.includes(found.id)) used.push(found.id);
      return "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return { text: cleaned, stickerIds: used.slice(0, 2) };
}
