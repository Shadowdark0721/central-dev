import type { Client, Guild, GuildMember, Message } from "discord.js";
import type { ModerationService } from "./ModerationService.js";
import type { ForcedMuteService } from "./ForcedMuteService.js";
import { handleProtectedMessage } from "./OwnerReactionGuard.js";
import type { GhostPingService } from "./GhostPingService.js";
import type { MessageMonitorService } from "./MessageMonitorService.js";
import { aiAssistant } from "../ai/AiAssistantService.js";
import {
  AI_CAPABILITIES,
  aiPermissions,
  capabilityLabel,
  parseCapabilityHead,
  type AiCapability,
} from "../ai/AiPermissions.js";
import { identityPrompt, resolveIdentity, sanitizeOutgoing, stripNicknames, type Identity } from "../ai/IdentityContext.js";
import {
  formatClock,
  readChannelHistory,
  startOfToday,
  type HistoryChannel,
} from "../ai/ChannelHistory.js";
import { buildGuildData, looksLikeDataQuestion } from "../ai/GuildData.js";
import { extractStickers, stickerCatalog, stickerPrompt } from "../ai/Stickers.js";
import { canAnswer, looksLikeQuestion, noteAnswer, questionQuery } from "../ai/AutonomyPolicy.js";
import { formatWebResults, searchWeb, webSearchReady } from "../ai/WebSearch.js";
import {
  buildServerContext,
  canReadMessages,
  collectImages,
  searchGuild,
} from "../ai/ServerContext.js";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { prisma } from "@central-dev/db";
import { isOwnerUser } from "../../util/admin.js";
import { formatDuration, parseDurationMinutes } from "../../util/duration.js";
import { jailbreakGuard } from "./JailbreakGuard.js";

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
const QUESTION_OR_SUGGESTION =
  /[?\u00bf]|^(?:no\s+)?(?:te\s+gustar|podr|quisier|crees|deberi|que\s+opinas|y\s+si|sera\s+que|tendri|te\s+animas)/i;
const PRONOUN_TARGET = /^(?:a\s+)?(?:lo|la|le|ese|esa|este|esta|el|ella|el\s+mismo|la\s+misma)$/i;
const normalizeName = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
const MOCK_COOLDOWN_MS = 30_000;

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
  const COMMAND_LINE = /^\s*(?:<@!?\d{17,20}>|central\b)/i;
  const SEARCH_COMMAND = /^busca(?:r)?\s+([\s\S]+)$/i;
  const SUMMARY_COMMAND =
    /^(?:(?:hace|haceme|dame|tira|tirame)\s+)?(?:un\s+)?(?:resumen|resumi|resumime|resumilo|resumir)\b[\s,]*(?:de\s+|lo\s+|lo de\s+)?([\s\S]*)$/i;
  const OPINION_COMMAND =
    /^(?:a\s+)?qui[eé]n\s+le\s+das\s+la\s+raz[oó]n\b[\s,]*(?:a\s+|de\s+)?([\s\S]*)$/i;
  const GRANT_COMMAND =
    /^(?:(?:deja(?!\s+de\b))|permite|dale|da|habilita)\s+(?:que\s+)?(?:a\s+)?([\s\S]+)$/i;
  const REVOKE_COMMAND =
    /^quita(?:le|r)?\s+(?:el\s+permiso\s+)?(?:de\s+)?(?:a\s+)?([\s\S]+)$/i;
  const PERMISSIONS_COMMAND = /^permisos(?:\s+(?:de\s+|para\s+)?([\s\S]+))?$/i;
  const VERB_CAPABILITY: Record<VerbKind, AiCapability> = {
    mutea: "mutea",
  sentencia: "mutea",
    desmutea: "desmutea",
    banea: "banea",
    desbanea: "desbanea",
    molesta: "molesta",
    "molestar-off": "molesta",
    "hablar-on": "silenciar",
    "hablar-off": "silenciar",
  };

type MockSend = (payload: { content: string; stickers?: string[] }) => Promise<unknown>;

type VerbKind =
  | "sentencia"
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
  antiPingEnabled: boolean;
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
  private readonly mockAt = new Map<string, number>();
  private readonly seen = new Set<string>();
  private readonly summaryAt = new Map<string, number>();

  constructor(deps: OwnerChatDeps) {
    this.deps = deps;
    this.strictReplies = deps.strictReplies;    }    async onMessage(message: Message, client: Client): Promise<void> {
      if (!message.inGuild() || !message.guild) return;
      if (message.author.bot || message.webhookId) return;
      if (await handleProtectedMessage(client, this.deps.forcedMuteService, message)) return;
      if (this.seen.has(message.id)) return;
      this.seen.add(message.id);
      if (this.seen.size > 600) {
        const oldest = this.seen.values().next().value;
        if (oldest) this.seen.delete(oldest);
      }
      if (!isOwnerUser(message.author.id)) {
        if (jailbreakGuard.isIgnoring(message.guild.id, message.author.id)) return;
        jailbreakGuard.noteMockery(message.guild.id, message.author.id, message.content ?? "");
        if (await jailbreakGuard.handle(message, message.guild)) return;
      }
      if (!isOwnerUser(message.author.id) && this.deps.antiPingEnabled) {
        await this.handleOwnerPing(message);
      }
      const content = message.content ?? "";
      if (!(await this.isAddressed(message, client, content))) {
        await this.maybeAutoAnswer(message);
        return;
      }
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
  }

  private async handleCommandish(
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
    const guild = message.guild;
    const member =
      message.member ??
      (guild ? await guild.members.fetch(message.author.id).catch(() => null) : null);
    if (!guild || !member) return;

    if (!text && message.attachments.size === 0) {
      await this.replyRaw(
        message,
        "Decime que necesitas: resumen, permisos, busca o una orden de moderacion.",
      );
      return;
    }

    const identity = await resolveIdentity(member, guild.id);
    const canSummarize = identity.capabilities.includes("resumir");

    const summary = text.match(SUMMARY_COMMAND);
    if (summary) {
      if (!canSummarize) {
        await this.replyRaw(message, "Los resumenes son del creador y de quien tenga el permiso.");
        return;
      }
      await this.handleSummary(message, guild, summary[1] ?? "");
      return;
    }

    const opinion = text.match(OPINION_COMMAND);
    if (opinion) {
      if (!canSummarize) {
        await this.replyRaw(message, "Las opiniones sobre tickets son del creador y de quien tenga el permiso.");
        return;
      }
      await this.handleOpinion(message, opinion[1] ?? "");
      return;
    }

    const search = text.match(SEARCH_COMMAND);
    if (search) {
      await this.handleSearch(message, guild, member, search[1]);
      return;
    }

    let match = this.matchVerb(text);
    if (!match && identity.isOperator) {
      const grant = text.match(GRANT_COMMAND);
      if (grant && (await this.handleGrant(message, guild, grant[1] ?? ""))) return;
      const revoke = text.match(REVOKE_COMMAND);
      if (revoke && (await this.handleRevoke(message, guild, revoke[1] ?? ""))) return;
      const permissions = text.match(PERMISSIONS_COMMAND);
      if (permissions) {
        await this.handlePermissions(message, guild, permissions[1] ?? "");
        return;
      }
    }

    if (!match) {
      if (identity.isOperator && !QUESTION_OR_SUGGESTION.test(text)) {
        const interpreted = await aiAssistant.interpretCommand(text, message.author.id);
        if (interpreted) match = interpreted;
      }
      if (!match) {
        await this.replyWithChat(message, guild, member, identity, text);
        return;
      }
    }

    const capability = VERB_CAPABILITY[match.kind];
    if (!identity.capabilities.includes(capability)) {
      await this.sendMock(channel, message.author.id);
      return;
    }
    await this.executeOwnerCommand(message, client, match.kind, match.rest);
  }

  private async maybeAutoAnswer(message: Message): Promise<void> {
    if (!aiAssistant.enabled || !webSearchReady()) return;
    const guild = message.guild;
    const channel = message.channel;
    if (!guild || !channel.isTextBased() || !("send" in channel)) return;
    if (channel.isThread()) return;
    const content = message.content ?? "";
    if (!looksLikeQuestion(content)) return;
    if (!canAnswer(channel.id)) return;
    const member =
      message.member ??
      (await guild.members.fetch(message.author.id).catch(() => null));
    if (!member) return;
    const query = questionQuery(content);
    const results = await searchWeb(query);
    if (!results || results.length === 0) return;
    const history = canReadMessages(channel)
      ? await readChannelHistory(channel as unknown as HistoryChannel, { limit: 8 })
      : null;
    const images = await collectImages(message.attachments.values());
    const identity = await resolveIdentity(member, guild.id);
    const reply = await aiAssistant.answerQuestion({
      userId: message.author.id,
      authorName: member.user.username,
      channelName: "name" in channel ? (channel.name ?? "canal") : "canal",
      question: query,
      identity: identityPrompt(identity),
      internet: formatWebResults(results),
      historyText: history?.text || undefined,
      images,
    });
    if (!reply) return;
    noteAnswer(channel.id);
    await channel
      .send({
        content: sanitizeOutgoing(reply).slice(0, 1900),
        allowedMentions: { parse: [] },
      })
      .catch(() => undefined);
  }

  private async sendMock(
    channel: { send: (payload: { content: string; stickers?: string[] }) => Promise<unknown> },
    userId: string,
  ): Promise<void> {
    const last = this.mockAt.get(userId) ?? 0;
    if (Date.now() - last < MOCK_COOLDOWN_MS) return;
    this.mockAt.set(userId, Date.now());
    if (this.mockAt.size > 500) {
      const cutoff = Date.now() - MOCK_COOLDOWN_MS;
      for (const [key, at] of this.mockAt) {
        if (at < cutoff) this.mockAt.delete(key);
      }
    }
    await sendOwnerMock((payload) => channel.send(payload));
  }

  private async typing(channel: unknown): Promise<void> {
    const target = channel as { sendTyping?: () => Promise<void> };
    await target.sendTyping?.().catch(() => undefined);
  }

  private async replyLong(message: Message, content: string): Promise<void> {
    const channel = message.channel;
    if (!channel.isTextBased() || !("send" in channel)) return;
    const clean = sanitizeOutgoing(content);
    if (!clean) return;
    const parts: string[] = [];
    let current = "";
    for (const line of clean.split("\n")) {
      if (current.length > 0 && current.length + line.length + 1 > 1900) {
        parts.push(current);
        current = line;
      } else {
        current = current.length > 0 ? `${current}\n${line}` : line;
      }
    }
    if (current.length > 0) parts.push(current);
    for (const part of parts.slice(0, 3)) {
      await channel
        .send({ content: part, allowedMentions: { parse: [] } })
        .catch(() => undefined);
    }
  }

  private async replyRaw(message: Message, content: string): Promise<void> {
    const channel = message.channel;
    if (!channel.isTextBased() || !("send" in channel)) return;
    const clean = sanitizeOutgoing(content).slice(0, 1900);
    if (!clean) return;
    await channel
      .send({ content: clean, allowedMentions: { parse: [] } })
      .catch(() => undefined);
  }

  private async handleSummary(
    message: Message,
    guild: Guild,
    rest: string,
  ): Promise<void> {
    const channel = message.channel;
    if (!canReadMessages(channel)) {
      await this.replyRaw(message, "No puedo leer el historial de este canal.");
      return;
    }
    const cooldownMs = Number(process.env.AI_SUMMARY_COOLDOWN_MS ?? 180_000);
    const lastSummary = this.summaryAt.get(channel.id) ?? 0;
    if (Number.isFinite(cooldownMs) && cooldownMs > 0 && Date.now() - lastSummary < cooldownMs) {
      await this.replyRaw(
        message,
        "Ya te mande un resumen hace un toque. Si queres otro con lo nuevo, pedilo en un par de minutos.",
      );
      return;
    }
    await this.typing(channel);
    const scope = rest.trim().toLowerCase();
    const today = /\bhoy\b/.test(scope);
    const sinceMs = today ? startOfToday().getTime() : undefined;
    const ticket = await prisma.ticket
      .findUnique({ where: { channelId: channel.id }, select: { number: true, reason: true } })
      .catch(() => null);
    const wide = today || Boolean(ticket);
    const history = await readChannelHistory(channel as unknown as HistoryChannel, {
      limit: wide ? 400 : 100,
      sinceMs,
      maxChars: wide ? 40_000 : 18_000,
      skipBots: true,
      filter: (entry) => !COMMAND_LINE.test(entry.content ?? ""),
    });
    const people = history.text ? history.text.split("\n").length : 0;
    if (people === 0) {
      await this.replyRaw(
        message,
        today
          ? "Hoy no hablo nadie en este canal: no hay nada que resumir."
          : "No hay mensajes de personas en este canal para resumir.",
      );
      return;
    }
    const label = channel.isThread() ? "hilo" : "canal";
    const ticketContext = ticket
      ? `Ticket #${ticket.number}${ticket.reason ? `, motivo registrado: ${ticket.reason}` : ""}`
      : undefined;
    const reply = await aiAssistant.summarize(
      history.text,
      scope || `resumen del ${label}`,
      ticketContext,
    );
    const from = history.oldest ? ` (desde las ${formatClock(history.oldest)})` : "";
    const ticketLabel = ticket ? ` del ticket #${ticket.number}` : "";
    const header = today
      ? `Resumen de hoy de este ${label}${ticketLabel} (${people} mensajes de personas).`
      : `Resumen de los ultimos ${people} mensajes de personas de este ${label}${ticketLabel}${from}.`;
    if (reply) {
      this.summaryAt.set(channel.id, Date.now());
      await this.replyLong(message, `${header}\n\n${reply}`);
      return;
    }
    const recent = Date.now() - (this.summaryAt.get(channel.id) ?? 0) < 120_000;
    if (!recent) {
      await this.replyRaw(
        message,
        "Se me trabo el resumen dos veces seguidas. Proba de nuevo en un minuto.",
      );
    }
  }

  private async handleOpinion(message: Message, rest: string): Promise<void> {
    const channel = message.channel;
    if (!canReadMessages(channel)) {
      await this.replyRaw(message, "No puedo leer el historial de este canal.");
      return;
    }
    await this.typing(channel);
    const history = await readChannelHistory(channel as unknown as HistoryChannel, {
      limit: 300,
      skipBots: true,
      filter: (entry) => !COMMAND_LINE.test(entry.content ?? ""),
    });
    if (!history.text) {
      await this.replyRaw(message, "Aca no hablo nadie todavia: no hay discusion para analizar.");
      return;
    }
    const reply = await aiAssistant.opinion(
      history.text,
      rest.trim() || "quien tiene razon en esta discusion",
    );
    await this.replyRaw(message, reply ?? "No pude analizarlo ahora. Proba en unos segundos.");
  }

  private async handleSearch(
    message: Message,
    guild: Guild,
    member: GuildMember,
    query: string,
  ): Promise<void> {
    const found = await searchGuild(guild, member, query);
    await this.replyRaw(
      message,
      found
        ? `Esto encontre en los canales que podes ver:\n${found}`
        : "No encontre nada de eso en los canales que podes ver.",
    );
  }

  private async splitTarget(
    guild: Guild,
    rest: string,
  ): Promise<{ member: GuildMember; capability: AiCapability | "todo" } | null> {
    const words = rest.trim().split(/\s+/);
    for (let take = Math.min(3, words.length - 1); take >= 1; take -= 1) {
      const candidate = words.slice(0, take).join(" ");
      if (candidate.replace(/[^\p{L}\p{N}]/gu, "").length < 3) continue;
      const member = await this.resolveTarget(guild, candidate);
      if (!member) continue;
      const tail = words.slice(take).join(" ").trim();
      if (/^todo\b/i.test(tail)) return { member, capability: "todo" };
      const capability = parseCapabilityHead(tail);
      if (capability) return { member, capability };
    }
    const mention = rest.match(/<@!?(\d{17,20})>/);
    if (mention) {
      const member = await guild.members.fetch(mention[1]).catch(() => null);
      const tail = rest.replace(mention[0], " ").trim();
      if (member && /^todo\b/i.test(tail)) return { member, capability: "todo" };
      const capability = parseCapabilityHead(tail);
      if (member && capability) return { member, capability };
    }
    return null;
  }

  private async handleGrant(message: Message, guild: Guild, rest: string): Promise<boolean> {
    const parsed = await this.splitTarget(guild, rest);
    if (!parsed) return false;
    const capabilities = parsed.capability === "todo" ? [...AI_CAPABILITIES] : [parsed.capability];
    for (const capability of capabilities) {
      await aiPermissions.grant(guild.id, parsed.member.id, capability, message.author.id);
    }
    const labels = capabilities.map((capability) => capabilityLabel(capability)).join(", ");
    await this.replyRaw(
      message,
      `Listo: <@${parsed.member.id}> ahora puede ${labels}. Lo diste vos y podés quitarlo cuando quieras.`,
    );
    return true;
  }

  private async handleRevoke(message: Message, guild: Guild, rest: string): Promise<boolean> {
    const parsed = await this.splitTarget(guild, rest);
    if (!parsed) return false;
    const removed = await aiPermissions.revoke(
      guild.id,
      parsed.member.id,
      parsed.capability === "todo" ? undefined : parsed.capability,
    );
    await this.replyRaw(
      message,
      removed > 0
        ? `Listo: <@${parsed.member.id}> ya no tiene ${removed === 1 ? "ese permiso" : "esos permisos"}.`
        : `Ese usuario no tenia ese permiso.`,
    );
    return true;
  }

  private async handlePermissions(message: Message, guild: Guild, rest: string): Promise<void> {
    const target = rest.trim();
    if (!target || /^(?:todos|quien(?:es)?|lista)$/i.test(target)) {
      const grants = await aiPermissions.grantedUsers(guild.id);
      if (grants.size === 0) {
        await this.replyRaw(message, "Nadie tiene permisos delegados. Solo vos.");
        return;
      }
      const lines: string[] = [];
      for (const [userId, capabilities] of grants) {
        lines.push(`<@${userId}>: ${capabilities.map(capabilityLabel).join(", ")}`);
      }
      await this.replyRaw(message, `Permisos delegados:\n${lines.join("\n")}`);
      return;
    }
    const member = await this.resolveTarget(guild, target);
    if (!member) {
      await this.replyRaw(message, "No encontre a ese usuario.");
      return;
    }
    if (isOwnerUser(member.id)) {
      await this.replyRaw(message, "Es el creador: tiene todos los permisos por definicion.");
      return;
    }
    const capabilities = await aiPermissions.list(guild.id, member.id);
    await this.replyRaw(
      message,
      capabilities.length > 0
        ? `<@${member.id}> puede ${capabilities.map(capabilityLabel).join(", ")}.`
        : `<@${member.id}> no tiene permisos delegados.`,
    );
  }

  private async replyWithChat(
    message: Message,
    guild: Guild,
    member: GuildMember,
    identity: Identity,
    text: string,
  ): Promise<void> {
    const channel = message.channel;
    if (!channel.isTextBased() || !("send" in channel)) return;
    await this.typing(channel);
    const history = canReadMessages(channel)
      ? await readChannelHistory(channel as unknown as HistoryChannel, { limit: 12 })
      : null;
    const images = await collectImages(message.attachments.values());
    const stickers = await stickerCatalog(guild).catch(() => []);
    const guildData = looksLikeDataQuestion(text)
      ? await buildGuildData(guild.id, identity.capabilities)
      : null;
    const channelName = "name" in channel ? (channel.name ?? null) : null;
    const reply = await aiAssistant.chat({
      userId: message.author.id,
      authorName: member.user.username,
      channelName: channelName ?? "canal",
      text,
      identity: identityPrompt(identity),
      serverContext: buildServerContext(guild, {
        name: channelName,
        isThread: () => channel.isThread(),
      }),
      historyText: history?.text || undefined,
      guildData: guildData ?? undefined,
      stickerList: stickerPrompt(stickers) ?? undefined,
      images,
    });
    if (!reply) return;
    const clean = sanitizeOutgoing(reply);
    const boss = identity.isOperator || identity.isServerOwner;
    const parsed = extractStickers(boss ? clean : stripNicknames(clean), stickers);
    if (parsed.text) {
      const content = parsed.text.slice(0, 1900);
      await channel
        .send({ content, allowedMentions: { parse: [] } })
        .catch(() => undefined);
    }
    const stickerId = parsed.stickerIds[0];
    if (stickerId) {
      await channel.send({ stickers: [stickerId] }).catch(() => undefined);
    }
  }

  private matchVerb(text: string): { kind: VerbKind; rest: string } | null {
    const patterns: Array<[RegExp, VerbKind]> = [
        [/^desmute(?:a|ar|alo|ala|ale)(?:\s+(?:a\s+)?([\s\S]*))?$/i, "desmutea"],
        [/^desbane(?:a|ar|alo|ala|ale)(?:\s+(?:a\s+)?([\s\S]*))?$/i, "desbanea"],
        [/^(?:para|deja)\s+de\s+molestar\s+a\s+([\s\S]+)$/i, "molestar-off"],
        [/^deja\s+(?:a\s+)?hablar\s+a\s+([\s\S]+)$/i, "hablar-off"],
        [/^deja\s+de\s+vigilar\s+a\s+([\s\S]+)$/i, "hablar-off"],
        [/^no\s+dejes\s+(?:a\s+)?hablar\s+a\s+([\s\S]+)$/i, "hablar-on"],
        [/^molesta\s+a\s+([\s\S]+)$/i, "molesta"],
        [/^sentencia(?:r|lo|la|le)?(?:\s+(?:a\s+)?([\s\S]*))?$/i, "sentencia"],
        [/^mute(?:a|ar|alo|ala|ale)(?:\s+(?:a\s+)?([\s\S]*))?$/i, "mutea"],
        [/^bane(?:a|ar|alo|ala|ale)(?:\s+(?:a\s+)?([\s\S]*))?$/i, "banea"],
      ];
    for (const [pattern, kind] of patterns) {
      const match = text.match(pattern);
      if (match) return { kind, rest: (match[1] ?? "").trim() };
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
      const forcedMute = kind === "sentencia";
      const parsed = this.parseRest(rest);
      const repliedId = await this.repliedUserId(message, client.user?.id);
      const wantsReplied = !parsed.targetToken || PRONOUN_TARGET.test(parsed.targetToken);
      if (kind === "desbanea") {
        await this.unbanUser(message, guild, parsed.targetToken, wantsReplied ? repliedId : null);
        return;
      }
      let target: GuildMember | null = null;
      if (wantsReplied) {
        target = repliedId ? await guild.members.fetch(repliedId).catch(() => null) : null;
      } else {
        target = await this.resolveTarget(guild, parsed.targetToken);
      }
      if (!target) {
        await this.replyResult(
          message,
          wantsReplied && !repliedId
            ? "Decime a quien: etiquetalo, pasame su ID o respondeme a su mensaje."
            : "No encontre a ese usuario. Etiquetalo, pasame su ID o respondeme a su mensaje.",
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
      case "sentencia":
        case "mutea": {
        const duration = parsed.durationMinutes && parsed.durationMinutes > 0
          ? parsed.durationMinutes
          : 60;
          if (!forcedMute) {
            if (!target.moderatable) {
              await this.replyResult(message, "No puedo mutear a ese usuario: tiene un rol por encima del mio.");
              return;
            }
            const minutes = Math.min(duration, 40320);
            const muted = await target
              .timeout(minutes * 60_000, "Orden directa del dueno por chat")
              .then(() => true)
              .catch(() => false);
            await this.replyResult(
              message,
              muted
                ? `<@${target.id}> muteado ${formatDuration(minutes)}.`
                : "No pude mutearlo. Revisa los permisos del bot.",
            );
            return;
          }
        const result = await this.deps.forcedMuteService.force(
          guild,
          message.author.id,
          target.id,
          duration,
          "Orden directa del dueno por chat",
        );
        await this.replyResult(
            message,
            result.ok ? `<@${target.id}> muteado ${formatDuration(duration)}.` : result.message,
          );
        return;
      }        case "desmutea": {
          const forced = await this.deps.forcedMuteService.getForcedMute(guild.id, target.id);
          const member = await guild.members.fetch(target.id).catch(() => null);
          const nativeUntil = member?.communicationDisabledUntilTimestamp ?? null;
          const hadNative = Boolean(nativeUntil && nativeUntil > Date.now());
          if (forced) {
            await this.deps.forcedMuteService.release(guild, message.author.id, target.id);
          } else if (hadNative && member) {
            await member
              .timeout(null, "Timeout de Discord retirado por el creador")
              .catch(() => undefined);
          }
          if (!forced && !hadNative) {
            await this.replyResult(
              message,
              `<@${target.id}> no tiene ningun mute activo: ni forzado ni timeout de Discord.`,
            );
            return;
          }
          const removed: string[] = [];
          if (forced) removed.push("el mute forzado");
          if (hadNative) removed.push("el timeout nativo de Discord");
          const remaining =
            hadNative && nativeUntil
              ? Math.max(1, Math.round((nativeUntil - Date.now()) / 60_000))
              : 0;
          await this.replyResult(
            message,
            `Listo: le saque ${removed.join(" y ")} a <@${target.id}>${
              remaining > 0 ? ` (le quedaban ${remaining} minutos)` : ""
            }.`,
          );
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
    const por = working.match(/\s+por\s+([0-9a-záéíóú.,\s]+)$/i);
    if (por && por.index !== undefined) {
      const parsed = parseDurationMinutes(por[1]);
      if (parsed !== null) {
        durationMinutes = parsed;
        working = working.slice(0, por.index).trim();
      }
    }
    return { targetToken: working.trim(), tail, durationMinutes };
  }

  private async repliedUserId(message: Message, botId: string | undefined): Promise<string | null> {
    if (!message.reference?.messageId) return null;
    const original = await message.fetchReference().catch(() => null);
    if (!original) return null;
    if (original.author.id !== botId) return original.author.id;
    const ids = [...original.content.matchAll(/<@!?(\d{17,20})>/g)].map((found) => found[1]);
    return ids.find((id) => id !== botId && id !== message.author.id) ?? null;
  }

  private async unbanUser(
    message: Message,
    guild: Guild,
    token: string,
    repliedId: string | null,
  ): Promise<void> {
    let userId: string | null = repliedId;
    if (!userId) {
      const direct = token.match(/<@!?(\d{17,20})>|\b(\d{17,20})\b/);
      if (direct) {
        userId = direct[1] ?? direct[2] ?? null;
      } else if (token) {
        const query = normalizeName(token);
        const bans = await guild.bans.fetch().catch(() => null);
        const namesOf = (ban: { user: { username: string; globalName: string | null } }) =>
          [ban.user.username, ban.user.globalName ?? ""].map(normalizeName).filter(Boolean);
        const found =
          bans?.find((ban) => namesOf(ban).includes(query)) ??
          (query.length >= 3
            ? bans?.find((ban) => namesOf(ban).some((name) => name.includes(query)))
            : undefined);
        userId = found?.user.id ?? null;
      }
    }
    if (!userId) {
      await this.replyResult(
        message,
        "No encontre a ese usuario entre los baneados. Pasame su ID o respondeme a su mensaje.",
      );
      return;
    }
    try {
      await guild.members.unban(userId, "Orden directa por chat");
      await this.replyResult(
        message,
        `<@${userId}> desbaneado. Comportate o volvemos en 5 minutos.`,
      );
    } catch {
      await this.replyResult(message, "Ese no estaba baneado. Ni para eso sirvio.");
    }
  }

  private async resolveTarget(
    guild: Guild,
    token: string,
  ): Promise<GuildMember | null> {
    const direct = token.match(/<@!?(\d{17,20})>|\b(\d{17,20})\b/);
    if (direct) {
      const id = direct[1] ?? direct[2];
      return id ? guild.members.fetch(id).catch(() => null) : null;
    }
    const query = normalizeName(token);
    if (!query) return null;
    await guild.members.fetch().catch(() => undefined);
    const cache = guild.members.cache;
    const namesOf = (member: GuildMember) =>
      [member.user.username, member.displayName, member.user.globalName ?? ""]
        .map(normalizeName)
        .filter(Boolean);
    const exact = cache.find((member) => namesOf(member).includes(query));
    if (exact) return exact;
    if (query.length < 3) return null;
    const partial = cache.filter((member) =>
      namesOf(member).some((name) => name.includes(query)),
    );
    return partial.size === 1 ? (partial.first() ?? null) : null;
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
