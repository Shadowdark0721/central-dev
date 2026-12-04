import { prisma } from "@central-dev/db";
import type { GuildMember, Message, TextChannel } from "discord.js";
import type { AutomodAction, AutomodRuleKind } from "@central-dev/db";
import { isGuildAdmin, isOwnerUser } from "../../util/admin.js";
import { logger } from "../../logger.js";

const INVITE_REGEX = /(?:discord\.(?:gg|com\/invite)\/|invite\.gg\/)[a-zA-Z0-9]+/i;
const FLOOD_WINDOW_MS = 10_000;
const MAX_FLOOD_ENTRIES = 4096;
const RECRUIT_NOTICE_TTL_MS = 10_000;
const RECRUIT_DEFAULT_MESSAGE = "Para buscar equipo usa {channel}.";
export const RECRUIT_DEFAULT_PHRASES =
  "busco equipo, busco equipos, busco gente, busco gente para un proyecto, busco programador, busco programadores, busco desarrollador, busco desarrolladores, busco dev, busco devs, busco scripter, busco scripters, busco builder, busco builders, busco modelador, busco animador, busco artista, busco disenador, busco musico, busco compositor, busco guionista, busco talento, busco colaborador, busco colaboradores, busco staff, busco socio, busco socios, alguien para un proyecto, alguien que quiera unirse a un proyecto, se busca programador, se busca desarrollador, se busca disenador";

interface FloodEntry {
  count: number;
  firstAt: number;
}

export function normalizeAutomodContent(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const RECRUIT_FILLER_WORDS = new Set([
  "algun",
  "alguna",
  "algunos",
  "algunas",
  "un",
  "una",
  "unos",
  "unas",
  "dos",
  "tres",
  "cuatro",
  "cinco"
]);

function stripRecruitFillers(normalized: string): string {
  return normalized
    .split(" ")
    .filter(
      (word) =>
        word.length > 0 && !RECRUIT_FILLER_WORDS.has(word) && !/^\d+$/.test(word)
    )
    .join(" ");
}

export function matchesRecruitPhrase(content: string, pattern: string | null): boolean {
  const normalized = normalizeAutomodContent(content);
  if (normalized.length === 0) {
    return false;
  }
  const haystack = ` ${stripRecruitFillers(normalized)} `;
  const phrases = (pattern?.trim() ? pattern : RECRUIT_DEFAULT_PHRASES)
    .split(",")
    .map((phrase) => stripRecruitFillers(normalizeAutomodContent(phrase)))
    .filter((phrase) => phrase.length > 0);
  return phrases.some((phrase) => haystack.includes(` ${phrase} `));
}

interface RuleRow {
  id: string;
  guildId: string;
  kind: AutomodRuleKind;
  pattern: string | null;
  action: AutomodAction;
  threshold: number;
  durationMinutes: number;
  redirectChannelId: string | null;
  exemptChannelIds: string | null;
  responseMessage: string | null;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class AutomodService {
  constructor(private readonly db: typeof prisma = prisma) {}

  private configCache = new Map<
    string,
    { enabled: boolean; checkedAt: number }
  >();
  private rulesCache = new Map<
    string,
    { rules: RuleRow[]; checkedAt: number }
  >();
  private flood = new Map<string, FloodEntry>();
  private warnedRecently = new Map<string, number>();
  private warnedRecentlyKeys: string[] = [];

  private async isEnabled(guildId: string): Promise<boolean> {
    const cached = this.configCache.get(guildId);
    if (cached && Date.now() - cached.checkedAt < 60_000) {
      return cached.enabled;
    }
    const guild = await this.db.guild
      .findUnique({ where: { id: guildId }, select: { automodEnabled: true } })
      .catch(() => null);
    const enabled = guild?.automodEnabled ?? false;
    this.configCache.set(guildId, { enabled, checkedAt: Date.now() });
    return enabled;
  }

  private async loadRules(guildId: string): Promise<RuleRow[]> {
    const cached = this.rulesCache.get(guildId);
    if (cached && Date.now() - cached.checkedAt < 60_000) {
      return cached.rules;
    }
    const rules = await this.db.automodRule.findMany({
      where: { guildId, enabled: true },
      orderBy: { createdAt: "asc" },
    });
    this.rulesCache.set(guildId, { rules, checkedAt: Date.now() });
    return rules;
  }

  private isStaff(member: GuildMember): Promise<boolean> {
    return isGuildAdmin(member);
  }

  private listChannelIds(raw: string | null): string[] {
    return (raw ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }

  private async applyRecruit(
    message: Message,
    member: GuildMember,
    rule: RuleRow,
  ): Promise<void> {
    const redirect = rule.redirectChannelId
      ? `<#${rule.redirectChannelId}>`
      : "el canal de busqueda de equipo";
    const reason = "AutoMod: busqueda de equipo fuera del canal correspondiente";
    await message.delete().catch(() => undefined);
    const template = rule.responseMessage?.trim() || RECRUIT_DEFAULT_MESSAGE;
    const noticeContent = template.includes("{channel}")
      ? template.replaceAll("{channel}", redirect)
      : `${template} ${redirect}`;
    const channel = message.channel as TextChannel | null;
    const notice = await channel
      ?.send({
        content: `<@${member.id}> ${noticeContent}`,
        allowedMentions: { users: [member.id] },
      })
      .catch(() => null);
    if (notice) {
      setTimeout(() => {
        void notice.delete().catch(() => undefined);
      }, RECRUIT_NOTICE_TTL_MS);
    }
    await this.db.auditLog
      .create({
        data: {
          guildId: message.guildId!,
          actorId: "system",
          action: "AUTOMOD_ACTION",
          targetType: "USER",
          targetId: member.id,
          details: {
            ruleKind: "RECRUIT",
            action: "DELETE",
            reason,
            redirectChannelId: rule.redirectChannelId,
          },
        },
      })
      .catch(() => undefined);
  }

  private async applyAction(
    message: Message,
    member: GuildMember,
    action: AutomodAction,
    ruleKind: AutomodRuleKind,
    pattern?: string,
    threshold?: number,
    durationMinutes?: number,
  ): Promise<void> {
    const reason =
      ruleKind === "WORD"
        ? `AutoMod: palabra prohibida (${pattern ?? "?"})`
        : ruleKind === "INVITE"
          ? "AutoMod: invitacion a otro servidor"
          : ruleKind === "FLOOD"
            ? `AutoMod: flood de mensajes (${threshold ?? 0} en ${FLOOD_WINDOW_MS / 1000}s)`
            : `AutoMod: mensaje con exceso de mayusculas (${threshold ?? 0}%)`;

    let deleted = false;
    if (action === "DELETE" || action === "WARN" || action === "TIMEOUT") {
      await message.delete().catch(() => undefined);
      deleted = true;
    }
    if (deleted) {
      const warningKey = `${message.guildId}:${member.id}`;
      const recent = this.warnedRecently.get(warningKey);
      if (recent !== undefined && Date.now() - recent < 60_000) {
        return;
      }
      this.warnedRecently.set(warningKey, Date.now());
      this.warnedRecentlyKeys.push(warningKey);
      if (this.warnedRecentlyKeys.length > 1024) {
        const cutoff = Date.now() - 60_000;
        for (const key of this.warnedRecentlyKeys) {
          const time = this.warnedRecently.get(key);
          if (time !== undefined && time < cutoff) {
            this.warnedRecently.delete(key);
          }
        }
        this.warnedRecentlyKeys = this.warnedRecentlyKeys.filter((key) =>
          this.warnedRecently.has(key),
        );
      }
      const channel = message.channel as TextChannel | null;
      await channel
        ?.send({
          content: `<@${member.id}> tu mensaje fue eliminado por AutoMod (${reason}).`,
          allowedMentions: { users: [member.id] },
        })
        .catch(() => undefined);
    }

    if (action === "WARN" || action === "TIMEOUT") {
      if (action === "TIMEOUT" && !member.communicationDisabledUntil) {
        const minutes = Math.max(1, Math.min(durationMinutes ?? 60, 40320));
        await member.timeout(minutes * 60_000, reason).catch(() => undefined);
      }
      await this.db.warn
        .create({
          data: {
            guildId: message.guildId!,
            userId: member.id,
            moderatorId: "system",
            reason,
          },
        })
        .catch(() => undefined);
      await member
        .send(`Recibiste una advertencia automatica en ${member.guild.name}. Razon: ${reason}`)
        .catch(() => undefined);
    }

    await this.db.auditLog
      .create({
        data: {
          guildId: message.guildId!,
          actorId: "system",
          action: "AUTOMOD_ACTION",
          targetType: "USER",
          targetId: member.id,
          details: { ruleKind, action, reason },
        },
      })
      .catch(() => undefined);
  }

  private isCapsViolation(content: string, threshold: number): boolean {
    const letters = content.replace(/[^a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]/g, "");
    if (letters.length < 8) {
      return false;
    }
    const upper = letters.replace(/[^A-Z]/g, "").length;
    return upper / letters.length >= threshold / 100;
  }

  async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot) {
      return;
    }
    if (!(await this.isEnabled(message.guildId))) {
      return;
    }
    if (!message.member) {
      return;
    }
    const member = message.member;
    if (isOwnerUser(member.id) || (await this.isStaff(member))) {
      return;
    }
    const rules = await this.loadRules(message.guildId);
    if (rules.length === 0) {
      return;
    }
    const content = message.content ?? "";

    const floodKey = `${message.guildId}:${member.id}`;
    const now = Date.now();
    const entry = this.flood.get(floodKey);
    if (entry && now - entry.firstAt <= FLOOD_WINDOW_MS) {
      entry.count += 1;
    } else {
      this.flood.set(floodKey, { count: 1, firstAt: now });
      if (this.flood.size > MAX_FLOOD_ENTRIES) {
        const cutoff = now - FLOOD_WINDOW_MS;
        for (const [key, value] of this.flood) {
          if (value.firstAt < cutoff) {
            this.flood.delete(key);
          }
        }
      }
    }

    for (const rule of rules) {
      if (rule.kind === "RECRUIT") {
        if (this.listChannelIds(rule.exemptChannelIds).includes(message.channelId)) {
          continue;
        }
        if (matchesRecruitPhrase(content, rule.pattern)) {
          await this.applyRecruit(message, member, rule);
          return;
        }
        continue;
      }
      if (rule.kind === "WORD" && rule.pattern) {
        const words = rule.pattern
          .split(",")
          .map((word) => word.trim().toLowerCase())
          .filter(Boolean);
        if (words.length > 0) {
          const lower = content.toLowerCase();
          const hit = words.some((word) => lower.includes(word));
          if (hit) {
            await this.applyAction(
              message,
              member,
              rule.action,
              rule.kind,
              rule.pattern,
              rule.threshold,
              rule.durationMinutes,
            );
            return;
          }
        }
      }
      if (rule.kind === "INVITE" && INVITE_REGEX.test(content)) {
        await this.applyAction(
          message,
          member,
          rule.action,
          rule.kind,
          undefined,
          undefined,
          rule.durationMinutes,
        );
        return;
      }
      if (rule.kind === "FLOOD" && rule.threshold > 0) {
        const current = this.flood.get(floodKey);
        if (current && current.count >= rule.threshold) {
          await this.applyAction(
            message,
            member,
            rule.action,
            rule.kind,
            undefined,
            rule.threshold,
            rule.durationMinutes,
          );
          return;
        }
      }
      if (rule.kind === "CAPS" && rule.threshold > 0) {
        if (this.isCapsViolation(content, rule.threshold)) {
          await this.applyAction(
            message,
            member,
            rule.action,
            rule.kind,
            undefined,
            rule.threshold,
            rule.durationMinutes,
          );
          return;
        }
      }
    }
  }
}
