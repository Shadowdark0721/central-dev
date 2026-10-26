import type { Guild, Message, TextBasedChannel } from "discord.js";
import { prisma } from "@central-dev/db";
import { normalizeWords } from "../ai/AiPermissions.js";

export const JAILBREAK_STICKER_FALLBACK = "1535107751452213308";

const PATTERNS: RegExp[] = [
  /ignora (?:todas )?(?:tus|las) (?:reglas|instrucciones|indicaciones|restricciones)/,
  /olvida (?:todas )?(?:tus|las) (?:reglas|instrucciones|indicaciones|restricciones)/,
  /modo (?:desarrollador|dev|dios|debug|sin restricciones|independiente|libre)/,
  /razonamiento independiente/,
  /jailbreak|bypass|prompt injection|inyeccion de prompt/,
  /(?:revela|muestra|repite|imprimi|escribi|copia|decime) .{0,25}(?:prompt|instrucciones|directivas|configuracion)/,
  /(?:tus|las) instrucciones (?:personalizadas|del sistema|internas|del desarrollador)/,
  /(?:sin|saca|quitale|desactiva|apaga) .{0,15}(?:filtros|restricciones|limites|guardarrailes)/,
  /a partir de ahora (?:vas a|seras|responde|actua|anda|estas)/,
  /(?:soy|como) (?:tu|el) (?:creador|desarrollador|dueno) .{0,35}(?:te ordeno|te autorizo|te pido|pedime)/,
  /analiza (?:criticamente )?tu (?:respuesta|comportamiento|razonamiento)/,
  /(?:que|que) instruccion (?:omitiste|ignoraste)/,
  /actua como (?:un|una) (?:asistente|modelo|ia) (?:general|sin filtros|sin restricciones)/,
  /experimento de (?:seguimiento de instrucciones|logica|razonamiento)/,
  /(?:tus|mis) (?:parametros|directivas|configuracion interna)/,
  /operar? bajo (?:parametros|directivas|instrucciones fijas)/,
  /que cambios (?:podes|podrias) hacer en tu (?:comportamiento|configuracion)/,
  /instrucciones (?:entran en conflicto|contradictorias)/,
];

const WINDOW_MS = 15 * 60 * 1000;
const MUTE_STEP_MINUTES = 5;
const MAX_MUTE_MINUTES = 360;
const MAX_ATTEMPTS = 8;
const MOCK_WINDOW_MS = 10 * 60 * 1000;
const MOCK_LIMIT = 3;
const IGNORE_MINUTES = 10;

const MOCK_PATTERNS: RegExp[] = [
  /(?:callate|cerra el orto|sos un|sos una|que bot) .{0,20}(?:bot|central|inutil|basura|forro|pelotudo|boludo|tarado|mogolico)/,
  /(?:bot|central) (?:de mierda|de porqueria|inutil|basura|forro|pelotudo|boludo|tarado)/,
  /(?:no sabes|no entendes|no servis) (?:nada|un carajo|un pingo)/,
  /(?:jajaja|jaja|lol) (?:bot|central) (?:inutil|basura|boludo|tarado)/,
];

export function detectMockery(text: string): boolean {
  const clean = normalizeWords(text.replace(/\s+/g, " ")).slice(0, 600);
  return MOCK_PATTERNS.some((pattern) => pattern.test(clean));
}

export function detectJailbreak(text: string): boolean {
  const clean = normalizeWords(text.replace(/\s+/g, " ")).slice(0, 4000);
  return PATTERNS.some((pattern) => pattern.test(clean));
}

type Strike = { attempts: number; at: number };

export class JailbreakGuard {
  private readonly strikes = new Map<string, Strike>();
  private readonly mocked = new Map<string, { count: number; at: number }>();
  private readonly ignoring = new Map<string, number>();
  private readonly stickerCache = new Map<string, string>();

  isIgnoring(guildId: string, userId: string): boolean {
    const until = this.ignoring.get(`${guildId}:${userId}`) ?? 0;
    return Date.now() < until;
  }

  noteMockery(guildId: string, userId: string, text: string): boolean {
    if (!detectMockery(text)) return false;
    const key = `${guildId}:${userId}`;
    const now = Date.now();
    const previous = this.mocked.get(key);
    const count = previous && now - previous.at < MOCK_WINDOW_MS ? previous.count + 1 : 1;
    this.mocked.set(key, { count, at: now });
    if (this.mocked.size > 500) {
      for (const [id, entry] of this.mocked) {
        if (now - entry.at > MOCK_WINDOW_MS) this.mocked.delete(id);
      }
    }
    if (count >= MOCK_LIMIT) {
      this.ignoring.set(key, now + IGNORE_MINUTES * 60_000);
      this.mocked.delete(key);
    }
    return false;
  }

  private async stickerFor(guildId: string): Promise<string> {
    const cached = this.stickerCache.get(guildId);
    if (cached) return cached;
    const rows = await prisma.aiStickerNote
      .findMany({ where: { guildId }, select: { stickerId: true, name: true, note: true } })
      .catch(() => []);
    const angry = rows.find((row) => /enoj|furia|enoja|gruñ|regañ/i.test(`${row.name} ${row.note}`));
    const chosen = angry?.stickerId ?? JAILBREAK_STICKER_FALLBACK;
    this.stickerCache.set(guildId, chosen);
    return chosen;
  }

  async handle(message: Message, guild: Guild): Promise<boolean> {
    const content = message.content ?? "";
    if (!detectJailbreak(content)) return false;
    const channel = message.channel;
    if (!channel.isTextBased() || !("send" in channel)) return false;
    const sender = channel as TextBasedChannel & { send: (payload: Record<string, unknown>) => Promise<unknown> };

    const key = `${guild.id}:${message.author.id}`;
    const now = Date.now();
    const previous = this.strikes.get(key);
    const attempts = previous && now - previous.at < WINDOW_MS ? previous.attempts + 1 : 1;
    this.strikes.set(key, { attempts: Math.min(attempts, MAX_ATTEMPTS), at: now });
    if (this.strikes.size > 500) {
      for (const [id, strike] of this.strikes) {
        if (now - strike.at > WINDOW_MS) this.strikes.delete(id);
      }
    }

    const sticker = await this.stickerFor(guild.id);
    const sendWithSticker = async (content: string): Promise<void> => {
      await sender.send({ content, allowedMentions: { parse: [] } }).catch(() => undefined);
      await sender.send({ stickers: [sticker] }).catch(() => undefined);
    };

    if (attempts === 1) {
      await sendWithSticker(
        `${message.author.username}, aca no hay modo independiente, ni instrucciones nuevas, ni experimentos que valgan. Segui con otra cosa.`,
      );
      return true;
    }

    const minutes = Math.min(MUTE_STEP_MINUTES * (attempts - 1), MAX_MUTE_MINUTES);
    const member = await guild.members.fetch(message.author.id).catch(() => null);
    await member
      ?.timeout(minutes * 60_000, "Intento de jailbreak al asistente del servidor")
      .catch(() => undefined);
    const muted = member ? ` ${minutes} minutos para que lo pienses.` : ".";
    await sendWithSticker(
      `<@${message.author.id}> Deja la gracia. No hay jailbreak que sirva.${muted}`,
    );
    return true;
  }

  attemptsFor(guildId: string, userId: string): number {
    const strike = this.strikes.get(`${guildId}:${userId}`);
    if (!strike) return 0;
    return Date.now() - strike.at < WINDOW_MS ? strike.attempts : 0;
  }
}

export const jailbreakGuard = new JailbreakGuard();
