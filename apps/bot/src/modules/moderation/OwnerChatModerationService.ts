import type { Client, Guild, GuildMember, Message } from "discord.js";
import type { ModerationService } from "./ModerationService.js";
import type { ForcedMuteService } from "./ForcedMuteService.js";
import type { GhostPingService } from "./GhostPingService.js";
import type { MessageMonitorService } from "./MessageMonitorService.js";
import { aiAssistant } from "../ai/AiAssistantService.js";
import { conversationMemory } from "../ai/ConversationMemory.js";
import {
  buildServerContext,
  canReadMessages,
  collectImages,
  searchRecentMessages,
} from "../ai/ServerContext.js";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { isOwnerUser } from "../../util/admin.js";

export const OWNER_MOCK_STICKER_ID = "1536246207838425098";
export const ANTI_PING_STICKER_ID = "1535107751452213308";

const MOCK_PHRASES = [
  "Quien sos? Un random mas con delirios de staff.",
  "El perro de la foto tiene mas rango que vos, y esta durmiendo.",
  "Permisos detectados: cero. Igual lo intentaste, se agradece la comedia.",
  "Este comando es del dueno. Vos segui mirando, que eso si sabes hacerlo.",
  "Sos tan owner como este perro dormido. O sea, nada.",
  "Volve cuando tengas rango. Spoiler: no lo vas a tener.",
  "Ni en tu mejor dia, con suerte prestada, tocas esto.",
  "El dueno no necesita intermediarios random. Justo vos sos uno.",
  "Autoridad encontrada: 0. Verguenza: tambien 0.",
  "Segui intentando. El perro tampoco se despierta y tiene mas chances.",
  "Comando reservado. Tu cuenta, no.",
  "Aca manda uno solo y claramente no sos vos.",
];

const STRIKE_PHRASES = [
  "Te avisamos. El perro tampoco escucha excusas.",
  "La cama te espera. Te la ganaste.",
  "Leer el aviso: cero. Dormir: como el perro de la foto.",
  "El dueno dijo que no. Vos dijiste que si. Perdiste.",
];

const ANTI_PING_BASE_MINUTES = 2;

const SILENCE_ON_PHRASES = [
  (who: string) => `Hecho. Lo que escriba <@${who}> va directo a la nada.`,
  (who: string) => `Listo. <@${who}> puede hablar todo lo que quiera. Nadie lo va a leer.`,
  (who: string) => `Ok. <@${who}> escribe para el vacio desde ahora.`,
];
const SILENCE_OFF_PHRASE = "Ok, lo dejo hablar... por ahora.";
const ANTI_PING_MAX_MINUTES = 10080;
const ANTI_PING_WARNING =
  "Spameas y te muteo. Ese al que pingueaste es el dueno del bot. Primer y unico aviso.";  const CENTRAL_WORD = /\bcentral\b/i;
  const CENTRAL_STRIP = /\bcentral\b/gi;
  const SEARCH_COMMAND = /^busca(?:r)?\s+([\s\S]+)$/i;

type MockSend = (payload: { content: string; stickers?: string[] }) => Promise<unknown>;

type VerbKind =
  | "mutea"
  | "desmutea"
  | "banea"
  | "desbanea"
  | "molesta"
  | "molestar-off"
  | "hablar-on"
  | "hablar-off";

interface OwnerChatDeps {
  moderationService: ModerationService;
  forcedMuteService: ForcedMuteService;
  ghostPingService: GhostPingService;
  messageMonitorService: MessageMonitorService;
  strictReplies: boolean;
}

let lastMockIndex = -1;

export function ownerMockContent(intro?: string): string {
  let index = Math.floor(Math.random() * MOCK_PHRASES.length);
  if (MOCK_PHRASES.length > 1) {
    while (index === lastMockIndex) {
      index = Math.floor(Math.random() * MOCK_PHRASES.length);
    }
  }
  lastMockIndex = index;
  const phrase = MOCK_PHRASES[index];
  return intro ? `${intro} ${phrase}` : phrase;
}

export async function sendOwnerMock(
  send: MockSend,
  intro?: string,
): Promise<void> {
  const content = ownerMockContent(intro);
  try {
    await send({ content, stickers: [OWNER_MOCK_STICKER_ID] });
  } catch {
    try {
      await send({ content });
    } catch {
      return;
    }
  }
}

export class OwnerChatModerationService {
  private readonly deps: OwnerChatDeps;
  private readonly strictReplies: boolean;
  private readonly strikes = new Map<string, { count: number; lastAt: number }>();

  constructor(deps: OwnerChatDeps) {
    this.deps = deps;
    this.strictReplies = deps.strictReplies;
  }    async onMessage(message: Message, client: Client): Promise<void> {
      if (!message.inGuild() || !message.guild) return;
      if (message.author.bot || message.webhookId) return;
      conversationMemory.record(message.channelId, message.author.username, message.content ?? "");
      if (!isOwnerUser(message.author.id)) {
        await this.handleOwnerPing(message);
      }
      const content = message.content ?? "";
      if (!(await this.isAddressed(message, client, content))) return;
      await this.handleCommandish(message, client, content);
    }

    private async isAddressed(
      message: Message,
      client: Client,
      content: string,
    ): Promise<boolean> {
      const botId = client.user?.id;
      if (!botId) return CENTRAL_WORD.test(content);
      if (message.mentions.users.has(botId)) return true;
      if (message.mentions.repliedUser?.id === botId) return true;
      if (message.reference?.messageId && !message.mentions.repliedUser) {
        const referenced = await message.fetchReference().catch(() => null);
        if (referenced?.author.id === botId) return true;
      }
      return CENTRAL_WORD.test(content);
    }

  private async handleOwnerPing(message: Message): Promise<void> {
    const guild = message.guild;
    if (!guild) return;
    if (!this.isOwnerPinged(message)) return;
    if (!message.channel.isTextBased() || !("send" in message.channel)) return;
    const key = `${guild.id}:${message.author.id}`;
    const current = this.strikes.get(key) ?? { count: 0, lastAt: 0 };
    current.count += 1;
    current.lastAt = Date.now();
    this.strikes.set(key, current);
    this.pruneStrikes();
    if (current.count === 1) {
      await message.channel.send({ content: ANTI_PING_WARNING }).catch(() => undefined);
      return;
    }
    const minutes = Math.min(
      ANTI_PING_BASE_MINUTES * (current.count - 1),
      ANTI_PING_MAX_MINUTES,
    );
    const member = await guild.members
      .fetch(message.author.id)
      .catch(() => null);
    if (member) {
      await member
        .timeout(minutes * 60000, "Anti-ping: menciono al dueno del bot repetidamente")
        .catch(() => undefined);
    }
    const phrase = STRIKE_PHRASES[Math.floor(Math.random() * STRIKE_PHRASES.length)];
    const content = `<@${message.author.id}> ${phrase} Aislado ${minutes} minutos.`;
    try {
      await message.channel.send({ content, stickers: [ANTI_PING_STICKER_ID] });
    } catch {
      await message.channel.send({ content }).catch(() => undefined);
    }
  }

  private isOwnerPinged(message: Message): boolean {
    const content = message.content ?? "";
    const direct = OWNER_DISCORD_USER_IDS.some((ownerId) =>
      new RegExp(`<@!?${ownerId}>`).test(content),
    );
    if (direct) return true;
    if (!this.strictReplies) return false;
    const replied = message.mentions.repliedUser;
    return replied ? isOwnerUser(replied.id) : false;
  }    private async handleCommandish(
      message: Message,
      client: Client,
      content: string,
    ): Promise<void> {
      let text = content;
      const botId = client.user?.id;
      if (botId) {
        text = text.replace(new RegExp(`<@!?${botId}>`, "gi"), " ");
      }
      text = text
        .replace(CENTRAL_STRIP, " ")
        .replace(/^[\s,.;:!?\u00bf\u00a1-]+/, "")
        .trim();
      const channel = message.channel;
      if (!channel.isTextBased() || !("send" in channel)) return;

      const search = text.match(SEARCH_COMMAND);
      if (search && canReadMessages(channel)) {
        const found = await searchRecentMessages(channel, search[1]);
        const reply = found
          ? `Esto encontre en los ultimos mensajes del canal:\n${found}`
          : "No encontre nada de eso en los ultimos 100 mensajes de este canal.";
        await channel
          .send({ content: reply.slice(0, 1900), allowedMentions: { parse: [] } })
          .catch(() => undefined);
        return;
      }

      let match = this.matchVerb(text);
      if (!match) {
        if (!isOwnerUser(message.author.id)) {
          await this.replyWithChat(message, text);
          return;
        }
        const interpreted = await aiAssistant.interpretCommand(text, message.author.id);
        if (!interpreted) {
          await this.replyWithChat(message, text);
          return;
        }
        match = interpreted;
      }
      if (!isOwnerUser(message.author.id)) {
        await sendOwnerMock((payload) => channel.send(payload));
        return;
      }
      await this.executeOwnerCommand(message, client, match.kind, match.rest);
    }

    private async replyWithChat(message: Message, text: string): Promise<void> {
      const channel = message.channel;
      if (!channel.isTextBased() || !("send" in channel)) return;
      const guild = message.guild;
      const history = conversationMemory.read(message.channelId, 11).slice(0, -1);
      const images = await collectImages(message.attachments.values());
      const channelName = "name" in channel ? (channel.name ?? null) : null;
      const reply = await aiAssistant.chat({
        userId: message.author.id,
        authorName: message.author.username,
        channelName: channelName ?? "canal",
        text,
        isOwner: isOwnerUser(message.author.id),
        serverContext: guild
          ? buildServerContext(guild, {
              name: channelName,
              isThread: () => channel.isThread(),
            })
          : undefined,
        history,
        images,
      });
      if (!reply) return;
      await channel
        .send({ content: reply, allowedMentions: { parse: [] } })
        .catch(() => undefined);
    }

  private matchVerb(text: string): { kind: VerbKind; rest: string } | null {
    const patterns: Array<[RegExp, VerbKind]> = [
      [/^desmutea\s+a\s+([\s\S]+)$/i, "desmutea"],
      [/^desbanea\s+a\s+([\s\S]+)$/i, "desbanea"],
      [/^(?:para|deja)\s+de\s+molestar\s+a\s+([\s\S]+)$/i, "molestar-off"],
      [/^deja\s+(?:a\s+)?hablar\s+a\s+([\s\S]+)$/i, "hablar-off"],
      [/^deja\s+de\s+vigilar\s+a\s+([\s\S]+)$/i, "hablar-off"],
      [/^no\s+dejes\s+(?:a\s+)?hablar\s+a\s+([\s\S]+)$/i, "hablar-on"],
      [/^molesta\s+a\s+([\s\S]+)$/i, "molesta"],
      [/^mutea\s+a\s+([\s\S]+)$/i, "mutea"],
      [/^banea\s+a\s+([\s\S]+)$/i, "banea"],
    ];
    for (const [pattern, kind] of patterns) {
      const match = text.match(pattern);
      if (match) return { kind, rest: match[1].trim() };
    }
    return null;
  }

  private async executeOwnerCommand(
    message: Message,
    client: Client,
    kind: VerbKind,
    rest: string,
  ): Promise<void> {
      const guild = message.guild;
      if (!guild) return;
      if (!aiAssistant.canAct()) {
        await this.replyResult(message, "Freno de mano: llegue al tope de acciones de moderacion de hoy.");
        return;
      }
      aiAssistant.noteAction();
      if (!rest) {
      await this.replyResult(message, "Decime a quien, capo. Etiqueta al usuario.");
      return;
    }
    const parsed = this.parseRest(rest);
    const target = await this.resolveTarget(guild, parsed.targetToken);
    if (!target) {
      await this.replyResult(
        message,
        "No encontre a ese usuario. Etiquetalo bien o dame el nombre exacto.",
      );
      return;
    }
    if (client.user && target.id === client.user.id) {
      await this.replyResult(message, "A mi no, genio. Buscate otro bufon.");
      return;
    }
    if (isOwnerUser(target.id)) {
      await this.replyResult(message, "A vos mismo no. Por mas que lo pidas.");
      return;
    }
    switch (kind) {
      case "mutea": {
        const duration = parsed.durationMinutes && parsed.durationMinutes > 0
          ? parsed.durationMinutes
          : 60;
        const result = await this.deps.forcedMuteService.force(
          guild,
          message.author.id,
          target.id,
          duration,
          "Orden directa del dueno por chat",
        );
        await this.replyResult(message, result.message);
        return;
      }
      case "desmutea": {
        const result = await this.deps.forcedMuteService.release(
          guild,
          message.author.id,
          target.id,
        );
        await this.replyResult(message, result.message);
        return;
      }
      case "banea": {
        const actor =
          message.member ??
          (await guild.members.fetch(message.author.id).catch(() => null));
        if (!actor) {
          await this.replyResult(message, "No pude resolverte como miembro del server.");
          return;
        }
        const result = await this.deps.moderationService.ban(
          guild,
          actor,
          target.id,
          "Orden directa del dueno por chat",
          0,
        );
        await this.replyResult(message, result.message);
        return;
      }
      case "desbanea": {
        try {
          await guild.members.unban(target.id, "Orden directa del dueno por chat");
          await this.replyResult(
            message,
            `<@${target.id}> desbaneado. Comportate o volvemos en 5 minutos.`,
          );
        } catch {
          await this.replyResult(message, "Ese no estaba baneado. Ni para eso sirvio.");
        }
        return;
      }
      case "molesta": {
        if (target.user.bot) {
          await this.replyResult(message, "A mi especie no. Buscate otro buffon.");
          return;
        }
        const result = await this.deps.ghostPingService.enable(
          guild.id,
          message.author.id,
          target.id,
          message.channelId,
          parsed.tail ?? undefined,
        );
        await this.replyResult(message, result.message);
        return;
      }
      case "molestar-off": {
        const result = await this.deps.ghostPingService.disable(
          guild.id,
          message.author.id,
          target.id,
        );
        await this.replyResult(message, result.message);
        return;
      }
      case "hablar-on": {
        const result = await this.deps.messageMonitorService.enable(
          guild.id,
          message.author.id,
          target.id,
        );
        const phrase = SILENCE_ON_PHRASES[
          Math.floor(Math.random() * SILENCE_ON_PHRASES.length)
        ](target.id);
        await this.replyResult(
          message,
          result.ok ? phrase : "Ese ya estaba en la lista. Cero cambios.",
        );
        return;
      }
      case "hablar-off": {
        const result = await this.deps.messageMonitorService.disable(
          guild.id,
          message.author.id,
          target.id,
        );
        await this.replyResult(
          message,
          result.ok ? SILENCE_OFF_PHRASE : "Ese no estaba en la lista. Ya hablaba libre.",
        );
        return;
      }
    }
  }

  private parseRest(rest: string): {
    targetToken: string;
    tail: string | null;
    durationMinutes: number | null;
  } {
    let working = rest;
    let tail: string | null = null;
    const said = working.match(/\s+diciendole\s+([\s\S]+)$/i);
    if (said && said.index !== undefined) {
      tail = said[1].trim();
      working = working.slice(0, said.index).trim();
    }
    let durationMinutes: number | null = null;
    const por = working.match(/\s+por\s+(\d+)\s*(?:min(?:utos?)?)?\s*$/i);
    if (por && por.index !== undefined) {
      durationMinutes = Number.parseInt(por[1], 10);
      working = working.slice(0, por.index).trim();
    }
    return { targetToken: working.trim(), tail, durationMinutes };
  }

  private async resolveTarget(
    guild: Guild,
    token: string,
  ): Promise<GuildMember | null> {
    const mention = token.match(/<@!?(\d{17,20})>/);
    if (mention) {
      return guild.members.fetch(mention[1]).catch(() => null);
    }
    const query = token.trim().toLowerCase();
    if (!query) return null;
    await guild.members.fetch().catch(() => undefined);
    const cache = guild.members.cache;
    const exact = cache.find(
      (member) =>
        member.user.username.toLowerCase() === query ||
        member.displayName.toLowerCase() === query,
    );
    if (exact) return exact;
    return (
      cache.find(
        (member) =>
          member.user.username.toLowerCase().startsWith(query) ||
          member.displayName.toLowerCase().startsWith(query),
      ) ?? null
    );
  }

  private async replyResult(message: Message, content: string): Promise<void> {
    await message.reply({ content }).catch(() => undefined);
  }

  private pruneStrikes(): void {
    if (this.strikes.size < 512) return;
    const cutoff = Date.now() - 30 * 60000;
    for (const [key, value] of this.strikes) {
      if (value.lastAt < cutoff) this.strikes.delete(key);
    }
  }
}
