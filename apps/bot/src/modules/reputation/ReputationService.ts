import { prisma } from "@central-dev/db";
import { EmbedBuilder, type Guild, type GuildMember, type TextChannel } from "discord.js";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  REPUTATION_KIND_LABELS,
  REPUTATION_MAX_COMMUNITIES,
  REPUTATION_SEVERITY_LABELS,
  SUCCESS_COLOR,
  computeReputationScore,
  summarizeRatings,
  type PublicReputationDTO,
  type PublicReputationLogDTO,
  type PublicReputationEntryDTO,
  type PublicReputationVouchDTO,
  type RatingSummaryDTO,
  type ReputationEntryDTO,
  type ReputationEvidenceKindValue,
  type ReputationEntryKindValue,
  type ReputationEntryStatusValue,
  type ReputationLeaderboardDTO,
  type ReputationProfileDTO,
  type ReputationSeverityValue,
  type ReputationSettingsDTO,
  type VouchDTO,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import { config } from "../../env.js";
import { getClient } from "../../clientStore.js";

export interface ReputationEvidenceInput {
  kind?: ReputationEvidenceKindValue;
  label?: string | null;
  url?: string | null;
  content?: string | null;
}

export interface ReputationEntryInput {
  guildId: string;
  userId: string;
  actorId: string | null;
  kind?: ReputationEntryKindValue;
  severity?: ReputationSeverityValue;
  status?: ReputationEntryStatusValue;
  reason: string;
  publicSummary?: string | null;
  internalNote?: string | null;
  tags?: string[];
  expiresAt?: Date | null;
  evidence?: ReputationEvidenceInput[];
}

export interface ReputationEntryPatch {
  kind?: ReputationEntryKindValue;
  severity?: ReputationSeverityValue;
  status?: ReputationEntryStatusValue;
  reason?: string;
  publicSummary?: string | null;
  internalNote?: string | null;
  tags?: string[];
  expiresAt?: Date | null;
}

export interface ReputationSettingsInput {
  enabled?: boolean;
  networkEnabled?: boolean;
  alertOnTicket?: boolean;
  logChannelId?: string | null;
  roleIds?: string[];
  reviewRoleIds?: string[];
}

export interface VouchInput {
  guildId: string;
  fromUserId: string;
  toUserId: string;
  actorId: string | null;
  rating?: number;
  comment?: string | null;
  ticketId?: string | null;
  source?: "DISCORD" | "DASHBOARD" | "TICKET";
}

export interface ReputationUserProfile {
  username: string | null;
  avatar: string | null;
}

interface RawEvidence {
  id: string;
  kind: string;
  label: string | null;
  url: string | null;
  content: string | null;
  addedById: string | null;
  createdAt: Date;
}

interface RawEntry {
  id: string;
  guildId: string;
  userId: string;
  kind: string;
  status: string;
  severity: string;
  reason: string;
  publicSummary: string | null;
  internalNote: string | null;
  tags: string | null;
  addedById: string | null;
  reviewedById: string | null;
  reviewedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  evidence: RawEvidence[];
}

interface RawVouch {
  id: string;
  guildId: string;
  fromUserId: string;
  toUserId: string;
  ticketId: string | null;
  verified: boolean;
  verifiedAt: Date | null;
  rating: number;
  comment: string | null;
  source: string;
  revokedAt: Date | null;
  revokedById: string | null;
  createdAt: Date;
}

export function parseTags(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function serializeTags(tags: string[] | undefined): string | null {
  if (!tags || tags.length === 0) return null;
  const cleaned = [...new Set(tags.map((tag) => tag.trim().toLowerCase()))].filter(
    Boolean,
  );
  return cleaned.length > 0 ? cleaned.join(",") : null;
}

export class ReputationService {
  private timer: NodeJS.Timeout | null = null;

  async ensureGuild(guildId: string) {
    return prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });
  }

  private async audit(
    guildId: string,
    actorId: string | null,
    action: string,
    targetId: string | null,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action,
          targetType: "USER",
          targetId,
          details: (details ?? undefined) as never,
        },
      })
      .catch(() => undefined);
  }

  private client(): ReturnType<typeof getClient> | null {
    try {
      return getClient();
    } catch {
      return null;
    }
  }

  async settingsFor(guildId: string): Promise<ReputationSettingsDTO> {
    const guild = await this.ensureGuild(guildId);
    const [roles, reviewRoles] = await Promise.all([
      prisma.reputationRole.findMany({ where: { guildId } }),
      prisma.reputationReviewRole.findMany({ where: { guildId } }),
    ]);
    return {
      guildId,
      enabled: guild.reputationEnabled,
      networkEnabled: guild.reputationNetworkEnabled,
      alertOnTicket: guild.reputationAlertOnTicket,
      logChannelId: guild.reputationLogChannelId,
      roleIds: roles.map((row) => row.roleId),
      reviewRoleIds: reviewRoles.map((row) => row.roleId),
    };
  }

  async updateSettings(
    guildId: string,
    input: ReputationSettingsInput,
    actorId: string | null,
  ): Promise<ReputationSettingsDTO> {
    await this.ensureGuild(guildId);
    await prisma.guild.update({
      where: { id: guildId },
      data: {
        reputationEnabled: input.enabled ?? undefined,
        reputationNetworkEnabled: input.networkEnabled ?? undefined,
        reputationAlertOnTicket: input.alertOnTicket ?? undefined,
        reputationLogChannelId:
          input.logChannelId === undefined ? undefined : input.logChannelId,
      },
    });
    if (input.roleIds) {
      await prisma.reputationRole.deleteMany({ where: { guildId } });
      if (input.roleIds.length > 0) {
        await prisma.reputationRole.createMany({
          data: [...new Set(input.roleIds)].map((roleId) => ({ guildId, roleId })),
        });
      }
    }
    if (input.reviewRoleIds) {
      await prisma.reputationReviewRole.deleteMany({ where: { guildId } });
      if (input.reviewRoleIds.length > 0) {
        await prisma.reputationReviewRole.createMany({
          data: [...new Set(input.reviewRoleIds)].map((roleId) => ({
            guildId,
            roleId,
          })),
        });
      }
    }
    await this.audit(guildId, actorId, "REPUTATION_SETTINGS_UPDATED", null, {
      fields: Object.keys(input),
    });
    return this.settingsFor(guildId);
  }

  async scopeGuildIds(guildId: string): Promise<string[]> {
    const guild = await this.ensureGuild(guildId);
    if (!guild.reputationNetworkEnabled) {
      return [guildId];
    }
    const partners = await prisma.guild.findMany({
      where: { reputationNetworkEnabled: true },
      select: { id: true },
    });
    const ids = new Set([guildId, ...partners.map((row) => row.id)]);
    return [...ids];
  }

  async networkGuildIds(): Promise<string[]> {
    const partners = await prisma.guild.findMany({
      where: { reputationEnabled: true, reputationNetworkEnabled: true },
      select: { id: true },
    });
    return partners.map((row) => row.id);
  }

  toEntryDTO(
    row: RawEntry,
    guildName: string | null,
    profiles?: Map<string, ReputationUserProfile>,
  ): ReputationEntryDTO {
    return {
      id: row.id,
      guildId: row.guildId,
      guildName,
      userId: row.userId,
      kind: row.kind as ReputationEntryKindValue,
      status: row.status as ReputationEntryStatusValue,
      severity: row.severity as ReputationSeverityValue,
      reason: row.reason,
      publicSummary: row.publicSummary,
      internalNote: row.internalNote,
      tags: parseTags(row.tags),
      addedById: row.addedById,
      addedBy: row.addedById
        ? (profiles?.get(row.addedById) ?? null)
        : null,
      reviewedById: row.reviewedById,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      evidence: row.evidence.map((item) => ({
        id: item.id,
        kind: item.kind as ReputationEvidenceKindValue,
        label: item.label,
        url: item.url,
        content: item.content,
        addedById: item.addedById,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  }

  toVouchDTO(
    row: RawVouch,
    guildName: string | null,
    profiles?: Map<string, ReputationUserProfile>,
  ): VouchDTO {
    return {
      id: row.id,
      guildId: row.guildId,
      guildName,
      fromUserId: row.fromUserId,
      fromUser: profiles?.get(row.fromUserId) ?? null,
      toUserId: row.toUserId,
      ticketId: row.ticketId,
      verified: row.verified,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      rating: row.rating,
      comment: row.comment,
      source: row.source as VouchDTO["source"],
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async resolveGuildNames(guildIds: string[]): Promise<Map<string, string | null>> {
    const names = new Map<string, string | null>();
    const client = this.client();
    for (const guildId of new Set(guildIds)) {
      const cached = client?.guilds?.cache?.get(guildId);
      names.set(guildId, cached?.name ?? null);
    }
    return names;
  }

  private avatarOf(member: GuildMember): string | null {
    try {
      const url = member.displayAvatarURL?.({ size: 64 });
      return typeof url === "string" ? url : null;
    } catch {
      return null;
    }
  }

  async resolveProfiles(
    guild: Guild | null,
    userIds: string[],
  ): Promise<Map<string, ReputationUserProfile>> {
    const profiles = new Map<string, ReputationUserProfile>();
    const unique = [...new Set(userIds.filter(Boolean))];
    if (unique.length === 0) {
      return profiles;
    }
    if (guild) {
      try {
        const members = await guild.members.fetch({ user: unique });
        for (const member of members.values()) {
          profiles.set(member.id, {
            username: member.displayName || member.user?.username || null,
            avatar: this.avatarOf(member),
          });
        }
      } catch {
        void 0;
      }
    }
    const missing = unique.filter((id) => !profiles.has(id));
    const client = this.client();
    if (client && missing.length > 0) {
      const results = await Promise.all(
        missing.map(async (id) => {
          const user = await client.users.fetch(id).catch(() => null);
          return { id, user };
        }),
      );
      for (const item of results) {
        if (!item.user) continue;
        let avatar: string | null = null;
        try {
          const url = item.user.displayAvatarURL?.({ size: 64 });
          avatar = typeof url === "string" ? url : null;
        } catch {
          avatar = null;
        }
        profiles.set(item.id, {
          username: item.user.username ?? null,
          avatar,
        });
      }
    }
    return profiles;
  }

  async listEntries(
    guildId: string,
    options: {
      userId?: string;
      query?: string;
      status?: ReputationEntryStatusValue;
      kind?: ReputationEntryKindValue;
      limit?: number;
      offset?: number;
      network?: boolean;
    } = {},
  ): Promise<{ items: ReputationEntryDTO[]; total: number }> {
    const scope = options.network
      ? await this.scopeGuildIds(guildId)
      : [guildId];
    const where = {
      guildId: { in: scope },
      userId: options.userId ?? undefined,
      status: options.status ?? undefined,
      kind: options.kind ?? undefined,
      ...(options.query
        ? {
            OR: [
              { userId: options.query },
              { reason: { contains: options.query } },
              { publicSummary: { contains: options.query } },
            ],
          }
        : {}),
    };
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const [rows, total] = await Promise.all([
      prisma.reputationEntry.findMany({
        where,
        orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
        include: { evidence: { orderBy: { createdAt: "asc" } } },
        take: limit,
        skip: Math.max(options.offset ?? 0, 0),
      }),
      prisma.reputationEntry.count({ where }),
    ]);
    const guildNames = await this.resolveGuildNames(rows.map((row) => row.guildId));
    const profiles = await this.resolveProfiles(
      null,
      rows.map((row) => row.addedById ?? "").filter(Boolean),
    );
    return {
      items: rows.map((row) =>
        this.toEntryDTO(row as unknown as RawEntry, guildNames.get(row.guildId) ?? null, profiles),
      ),
      total,
    };
  }

  async latestEntry(
    guildId: string,
    userId: string,
    kind?: ReputationEntryKindValue,
  ): Promise<{ id: string; kind: ReputationEntryKindValue } | null> {
    const row = await prisma.reputationEntry.findFirst({
      where: { guildId, userId, kind: kind ?? undefined },
      orderBy: { updatedAt: "desc" },
      select: { id: true, kind: true },
    });
    if (!row) return null;
    return { id: row.id, kind: row.kind as ReputationEntryKindValue };
  }

  async getEntry(guildId: string, entryId: string) {
    const row = await prisma.reputationEntry.findFirst({
      where: { id: entryId, guildId },
      include: { evidence: { orderBy: { createdAt: "asc" } } },
    });
    if (!row) return null;
    const guildNames = await this.resolveGuildNames([row.guildId]);
    const profiles = await this.resolveProfiles(
      null,
      [row.addedById ?? ""].filter(Boolean),
    );
    return this.toEntryDTO(
      row as unknown as RawEntry,
      guildNames.get(row.guildId) ?? null,
      profiles,
    );
  }

  async createEntry(
    input: ReputationEntryInput,
    guild: Guild | null,
  ): Promise<ReputationEntryDTO> {
    await this.ensureGuild(input.guildId);
    const kind = input.kind ?? "BLACKLIST";
    const tags = serializeTags(input.tags);
    const evidence = (input.evidence ?? []).filter(
      (item) => item.url?.trim() || item.content?.trim() || item.label?.trim(),
    );
    const row = await prisma.reputationEntry.upsert({
      where: {
        guildId_userId_kind: {
          guildId: input.guildId,
          userId: input.userId,
          kind,
        },
      },
      create: {
        guildId: input.guildId,
        userId: input.userId,
        kind,
        severity: input.severity ?? "MEDIUM",
        status: input.status ?? "ACTIVE",
        reason: input.reason,
        publicSummary: input.publicSummary?.trim() || null,
        internalNote: input.internalNote?.trim() || null,
        tags,
        addedById: input.actorId,
        expiresAt: input.expiresAt ?? null,
        evidence: {
          create: evidence.map((item) => ({
            kind: item.kind ?? "LINK",
            label: item.label?.trim() || null,
            url: item.url?.trim() || null,
            content: item.content?.trim() || null,
            addedById: input.actorId,
          })),
        },
      },
      update: {
        severity: input.severity ?? undefined,
        status: input.status ?? undefined,
        reason: input.reason,
        publicSummary:
          input.publicSummary === undefined
            ? undefined
            : input.publicSummary?.trim() || null,
        internalNote:
          input.internalNote === undefined
            ? undefined
            : input.internalNote?.trim() || null,
        tags: tags ?? undefined,
        addedById: input.actorId,
        expiresAt: input.expiresAt === undefined ? undefined : input.expiresAt,
      },
      include: { evidence: { orderBy: { createdAt: "asc" } } },
    });
    await this.audit(input.guildId, input.actorId, "REPUTATION_ENTRY_SAVED", input.userId, {
      entryId: row.id,
      kind,
      severity: row.severity,
      status: row.status,
    });
    if (evidence.length > 0) {
      await this.audit(
        input.guildId,
        input.actorId,
        "REPUTATION_EVIDENCE_ADDED",
        input.userId,
        { entryId: row.id, count: evidence.length },
      );
    }
    const guildNames = await this.resolveGuildNames([input.guildId]);
    const profiles = await this.resolveProfiles(
      guild,
      [input.actorId ?? ""].filter(Boolean),
    );
    return this.toEntryDTO(
      row as unknown as RawEntry,
      guildNames.get(input.guildId) ?? null,
      profiles,
    );
  }

  async updateEntry(
    guildId: string,
    entryId: string,
    patch: ReputationEntryPatch,
    actorId: string | null,
    guild: Guild | null,
  ): Promise<ReputationEntryDTO | null> {
    const existing = await prisma.reputationEntry.findFirst({
      where: { id: entryId, guildId },
    });
    if (!existing) return null;
    const reviewed =
      patch.status === "ACTIVE" && existing.status === "PENDING" ? true : false;
    await prisma.reputationEntry.update({
      where: { id: entryId },
      data: {
        kind: patch.kind ?? undefined,
        severity: patch.severity ?? undefined,
        status: patch.status ?? undefined,
        reason: patch.reason ?? undefined,
        publicSummary:
          patch.publicSummary === undefined
            ? undefined
            : patch.publicSummary?.trim() || null,
        internalNote:
          patch.internalNote === undefined
            ? undefined
            : patch.internalNote?.trim() || null,
        tags: patch.tags === undefined ? undefined : serializeTags(patch.tags),
        expiresAt: patch.expiresAt === undefined ? undefined : patch.expiresAt,
        reviewedById: reviewed ? actorId : undefined,
        reviewedAt: reviewed ? new Date() : undefined,
      },
    });
    await this.audit(guildId, actorId, "REPUTATION_ENTRY_UPDATED", existing.userId, {
      entryId,
      fields: Object.keys(patch),
    });
    return this.getEntry(guildId, entryId);
  }

  async revokeEntry(
    guildId: string,
    entryId: string,
    actorId: string | null,
  ): Promise<boolean> {
    const existing = await prisma.reputationEntry.findFirst({
      where: { id: entryId, guildId },
    });
    if (!existing) return false;
    await prisma.reputationEntry.update({
      where: { id: entryId },
      data: { status: "REVOKED", reviewedById: actorId, reviewedAt: new Date() },
    });
    await this.audit(guildId, actorId, "REPUTATION_ENTRY_REVOKED", existing.userId, {
      entryId,
    });
    return true;
  }

  async deleteEntry(
    guildId: string,
    entryId: string,
    actorId: string | null,
  ): Promise<boolean> {
    const existing = await prisma.reputationEntry.findFirst({
      where: { id: entryId, guildId },
    });
    if (!existing) return false;
    await prisma.reputationEntry.delete({ where: { id: entryId } });
    await this.audit(guildId, actorId, "REPUTATION_ENTRY_DELETED", existing.userId, {
      entryId,
      kind: existing.kind,
    });
    return true;
  }

  async addEvidence(
    guildId: string,
    entryId: string,
    evidence: ReputationEvidenceInput,
    actorId: string | null,
  ): Promise<boolean> {
    const entry = await prisma.reputationEntry.findFirst({
      where: { id: entryId, guildId },
    });
    if (!entry) return false;
    await prisma.reputationEvidence.create({
      data: {
        entryId,
        kind: evidence.kind ?? "LINK",
        label: evidence.label?.trim() || null,
        url: evidence.url?.trim() || null,
        content: evidence.content?.trim() || null,
        addedById: actorId,
      },
    });
    await this.audit(guildId, actorId, "REPUTATION_EVIDENCE_ADDED", entry.userId, {
      entryId,
    });
    return true;
  }

  async deleteEvidence(
    guildId: string,
    evidenceId: string,
    actorId: string | null,
  ): Promise<boolean> {
    const evidence = await prisma.reputationEvidence.findUnique({
      where: { id: evidenceId },
      include: { entry: true },
    });
    if (!evidence || evidence.entry.guildId !== guildId) return false;
    await prisma.reputationEvidence.delete({ where: { id: evidenceId } });
    await this.audit(
      guildId,
      actorId,
      "REPUTATION_EVIDENCE_REMOVED",
      evidence.entry.userId,
      { entryId: evidence.entryId, evidenceId },
    );
    return true;
  }

  async listVouches(
    guildId: string,
    options: {
      userId?: string;
      fromUserId?: string;
      network?: boolean;
      limit?: number;
      offset?: number;
      includeRevoked?: boolean;
    } = {},
  ): Promise<{ items: VouchDTO[]; total: number }> {
    const scope = options.network ? await this.scopeGuildIds(guildId) : [guildId];
    const where = {
      guildId: { in: scope },
      toUserId: options.userId ?? undefined,
      fromUserId: options.fromUserId ?? undefined,
      revokedAt: options.includeRevoked ? undefined : null,
    };
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const [rows, total] = await Promise.all([
      prisma.vouch.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: Math.max(options.offset ?? 0, 0),
      }),
      prisma.vouch.count({ where }),
    ]);
    const guildNames = await this.resolveGuildNames(rows.map((row) => row.guildId));
    const profiles = await this.resolveProfiles(
      null,
      rows.map((row) => row.fromUserId),
    );
    return {
      items: rows.map((row) =>
        this.toVouchDTO(row as unknown as RawVouch, guildNames.get(row.guildId) ?? null, profiles),
      ),
      total,
    };
  }

  async createVouch(
    input: VouchInput,
    guild: Guild | null,
  ): Promise<{ ok: boolean; message: string; vouch?: VouchDTO }> {
    if (input.fromUserId === input.toUserId) {
      return { ok: false, message: "No podes dejar un vouch a tu propio usuario." };
    }
    await this.ensureGuild(input.guildId);
    const rating = Math.min(Math.max(input.rating ?? 5, 1), 5);
    const verified = await this.verifyVouchProof(
      input.guildId,
      input.ticketId,
      input.fromUserId,
      input.toUserId,
    );
    const verifiedAt = verified ? new Date() : null;
    const row = await prisma.vouch.upsert({
      where: {
        guildId_fromUserId_toUserId: {
          guildId: input.guildId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
        },
      },
      create: {
        guildId: input.guildId,
        fromUserId: input.fromUserId,
        toUserId: input.toUserId,
        ticketId: input.ticketId ?? null,
        verified,
        verifiedAt,
        rating,
        comment: input.comment?.trim() || null,
        source: input.source ?? "DISCORD",
      },
      update: {
        ticketId: input.ticketId ?? null,
        verified,
        verifiedAt,
        rating,
        comment: input.comment?.trim() || null,
        revokedAt: null,
        revokedById: null,
      },
    });
    await this.audit(input.guildId, input.actorId, "VOUCH_SAVED", input.toUserId, {
      vouchId: row.id,
      rating,
      verified,
    });
    const guildNames = await this.resolveGuildNames([input.guildId]);
    const profiles = await this.resolveProfiles(guild, [input.fromUserId]);
    return {
      ok: true,
      message: verified
        ? "Vouch guardado y verificado con un ticket cerrado."
        : "Vouch guardado sin prueba: no suma al puntaje hasta que adjuntes el ticket cerrado de la operacion.",
      vouch: this.toVouchDTO(
        row as unknown as RawVouch,
        guildNames.get(input.guildId) ?? null,
        profiles,
      ),
    };
  }

  async verifyVouchProof(
    guildId: string,
    ticketId: string | null | undefined,
    fromUserId: string,
    toUserId: string,
  ): Promise<boolean> {
    if (!ticketId) {
      return false;
    }
    const ticket = await prisma.ticket.findFirst({
      where: { id: ticketId, guildId },
      select: { status: true, openerId: true, claimedById: true },
    });
    if (!ticket || ticket.status !== "CLOSED") {
      return false;
    }
    const participants = [ticket.openerId, ticket.claimedById].filter(
      (value): value is string => Boolean(value),
    );
    return (
      participants.includes(fromUserId) && participants.includes(toUserId)
    );
  }

  async revokeVouch(
    guildId: string,
    vouchId: string,
    actorId: string | null,
  ): Promise<boolean> {
    const existing = await prisma.vouch.findFirst({
      where: { id: vouchId, guildId },
    });
    if (!existing) return false;
    await prisma.vouch.update({
      where: { id: vouchId },
      data: { revokedAt: new Date(), revokedById: actorId },
    });
    await this.audit(guildId, actorId, "VOUCH_REVOKED", existing.toUserId, {
      vouchId,
    });
    return true;
  }

  async deleteVouch(
    guildId: string,
    vouchId: string,
    actorId: string | null,
  ): Promise<boolean> {
    const existing = await prisma.vouch.findFirst({
      where: { id: vouchId, guildId },
    });
    if (!existing) return false;
    await prisma.vouch.delete({ where: { id: vouchId } });
    await this.audit(guildId, actorId, "VOUCH_DELETED", existing.toUserId, {
      vouchId,
    });
    return true;
  }

  private async summaries(
    scope: string[],
    userId: string,
  ): Promise<{
    reviews: RatingSummaryDTO;
    reviewRatings: number[];
    attended: number;
    opened: number;
    warnings: number;
    activeWarnings: number;
    messages: number;
  }> {
    const [reviews, attended, opened, warnings, activeWarnings, stats] =
      await Promise.all([
        prisma.ticketReview.findMany({
          where: { staffId: userId, guildId: { in: scope } },
          select: { rating: true },
        }),
        prisma.ticket.count({
          where: { claimedById: userId, guildId: { in: scope } },
        }),
        prisma.ticket.count({
          where: { openerId: userId, guildId: { in: scope } },
        }),
        prisma.warn.count({ where: { userId, guildId: { in: scope } } }),
        prisma.warn.count({
          where: { userId, guildId: { in: scope }, revokedAt: null },
        }),
        prisma.memberStats.findFirst({
          where: { userId, guildId: { in: scope } },
          select: { totalMessages: true },
        }),
      ]);
    return {
      reviews: summarizeRatings(reviews.map((row) => row.rating)),
      reviewRatings: reviews.map((row) => row.rating),
      attended,
      opened,
      warnings,
      activeWarnings,
      messages: stats?.totalMessages ?? 0,
    };
  }

  async profileForGuild(
    guildId: string,
    userId: string,
    guild: Guild | null,
  ): Promise<ReputationProfileDTO> {
    const guildRow = await this.ensureGuild(guildId);
    const scope = await this.scopeGuildIds(guildId);
    const [entries, vouches, summary] = await Promise.all([
      prisma.reputationEntry.findMany({
        where: { userId, guildId: { in: scope } },
        orderBy: { updatedAt: "desc" },
        include: { evidence: { orderBy: { createdAt: "asc" } } },
        take: 100,
      }),
      prisma.vouch.findMany({
        where: { toUserId: userId, guildId: { in: scope } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      this.summaries(scope, userId),
    ]);

    const activeEntries = entries.filter((row) => row.status === "ACTIVE");
    const activeVouches = vouches.filter((row) => !row.revokedAt);
    const score = computeReputationScore({
      entries: activeEntries.map((row) => ({
        kind: row.kind as ReputationEntryKindValue,
        severity: row.severity as ReputationSeverityValue,
        status: row.status as ReputationEntryStatusValue,
      })),
      vouches: activeVouches.map((row) => ({
        rating: row.rating,
        verified: row.verified,
      })),
      ticketReviews: summary.reviewRatings.map((rating) => ({ rating })),
    });

    const counts = {
      blacklist: activeEntries.filter((row) => row.kind === "BLACKLIST").length,
      watchlist: activeEntries.filter((row) => row.kind === "WATCHLIST").length,
      scam: activeEntries.filter((row) => row.kind === "SCAM").length,
      revoked: entries.filter((row) => row.status === "REVOKED").length,
      pending: entries.filter((row) => row.status === "PENDING").length,
    };

    const guildNames = await this.resolveGuildNames([
      ...entries.map((row) => row.guildId),
      ...vouches.map((row) => row.guildId),
    ]);
    const profiles = await this.resolveProfiles(guild, [
      userId,
      ...entries.map((row) => row.addedById ?? ""),
      ...vouches.map((row) => row.fromUserId),
    ]);

    const communitiesMap = new Map<string, { id: string; name: string | null; entries: number }>();
    for (const row of [...entries, ...vouches]) {
      const current = communitiesMap.get(row.guildId);
      if (current) {
        if ("kind" in row) current.entries += 1;
      } else {
        communitiesMap.set(row.guildId, {
          id: row.guildId,
          name: guildNames.get(row.guildId) ?? null,
          entries: "kind" in row ? 1 : 0,
        });
      }
    }

    return {
      userId,
      scope: guildRow.reputationNetworkEnabled ? "network" : "guild",
      score: score.score,
      tier: score.tier.key,
      tierLabel: score.tier.label,
      hasData:
        score.hasData || summary.reviews.total > 0 || summary.warnings > 0,
      positivePoints: score.positivePoints,
      negativePoints: score.negativePoints,
      counts,
      entries: entries.map((row) =>
        this.toEntryDTO(
          row as unknown as RawEntry,
          guildNames.get(row.guildId) ?? null,
          profiles,
        ),
      ),
      vouches: vouches.map((row) =>
        this.toVouchDTO(
          row as unknown as RawVouch,
          guildNames.get(row.guildId) ?? null,
          profiles,
        ),
      ),
      vouchSummary: summarizeRatings(activeVouches.map((row) => row.rating)),
      verifiedVouches: activeVouches.filter((row) => row.verified).length,
      unverifiedVouches: activeVouches.filter((row) => !row.verified).length,
      reviewSummary: summary.reviews,
      sanctions: {
        warnings: summary.warnings,
        activeWarnings: summary.activeWarnings,
        ticketsOpened: summary.opened,
        ticketsAttended: summary.attended,
        messages: summary.messages,
      },
      communities: [...communitiesMap.values()]
        .sort((a, b) => b.entries - a.entries)
        .slice(0, REPUTATION_MAX_COMMUNITIES),
      user: profiles.get(userId) ?? null,
    };
  }

  async publicProfile(userId: string): Promise<PublicReputationDTO> {
    const scope = await this.networkGuildIds();
    const [entries, vouches, summary] = await Promise.all([
      prisma.reputationEntry.findMany({
        where: { userId, status: "ACTIVE", guildId: { in: scope } },
        orderBy: { createdAt: "desc" },
        include: { evidence: { orderBy: { createdAt: "asc" } } },
        take: 100,
      }),
      prisma.vouch.findMany({
        where: { toUserId: userId, guildId: { in: scope }, revokedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      this.summaries(scope, userId),
    ]);

    const score = computeReputationScore({
      entries: entries.map((row) => ({
        kind: row.kind as ReputationEntryKindValue,
        severity: row.severity as ReputationSeverityValue,
        status: row.status as ReputationEntryStatusValue,
      })),
      vouches: vouches.map((row) => ({
        rating: row.rating,
        verified: row.verified,
      })),
      ticketReviews: summary.reviewRatings.map((rating) => ({ rating })),
    });

    const guildNames = await this.resolveGuildNames([
      ...entries.map((row) => row.guildId),
      ...vouches.map((row) => row.guildId),
    ]);
    const profiles = await this.resolveProfiles(null, [userId]);

    const communitiesMap = new Map<
      string,
      { id: string; name: string | null; entries: number }
    >();
    for (const row of entries) {
      const current = communitiesMap.get(row.guildId);
      if (current) {
        current.entries += 1;
      } else {
        communitiesMap.set(row.guildId, {
          id: row.guildId,
          name: guildNames.get(row.guildId) ?? null,
          entries: 1,
        });
      }
    }

    const publicEntries: PublicReputationEntryDTO[] = entries.map((row) => ({
      id: row.id,
      userId: row.userId,
      kind: row.kind as ReputationEntryKindValue,
      severity: row.severity as ReputationSeverityValue,
      summary: row.publicSummary?.trim() || row.reason,
      tags: parseTags(row.tags),
      evidence: row.evidence
        .filter((item) => item.kind !== "TEXT" && Boolean(item.url))
        .map((item) => ({
          kind: item.kind as "LINK" | "IMAGE",
          label: item.label,
          url: item.url,
        })),
      createdAt: row.createdAt.toISOString(),
      guildId: row.guildId,
      guildName: guildNames.get(row.guildId) ?? null,
    }));

    const publicVouches: PublicReputationVouchDTO[] = vouches.map((row) => ({
      id: row.id,
      verified: row.verified,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.createdAt.toISOString(),
      guildId: row.guildId,
      guildName: guildNames.get(row.guildId) ?? null,
      fromUserId: row.fromUserId,
    }));

    return {
      userId,
      user: profiles.get(userId) ?? null,
      score: score.score,
      tier: score.tier.key,
      tierLabel: score.tier.label,
      hasData: score.hasData || summary.reviews.total > 0,
      counts: {
        blacklist: entries.filter((row) => row.kind === "BLACKLIST").length,
        watchlist: entries.filter((row) => row.kind === "WATCHLIST").length,
        scam: entries.filter((row) => row.kind === "SCAM").length,
        revoked: 0,
        pending: 0,
      },
      vouchSummary: summarizeRatings(vouches.map((row) => row.rating)),
      verifiedVouches: vouches.filter((row) => row.verified).length,
      unverifiedVouches: vouches.filter((row) => !row.verified).length,
      reviewSummary: summary.reviews,
      communities: [...communitiesMap.values()].sort(
        (a, b) => b.entries - a.entries,
      ),
      entries: publicEntries,
      vouches: publicVouches,
    };
  }

  async publicLog(
    options: {
      query?: string;
      kind?: ReputationEntryKindValue;
      guildId?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<PublicReputationLogDTO> {
    const networkIds = await this.networkGuildIds();
    const scope =
      options.guildId && networkIds.includes(options.guildId)
        ? [options.guildId]
        : networkIds;
    const where = {
      guildId: { in: scope },
      status: "ACTIVE" as ReputationEntryStatusValue,
      userId: options.query && SNOWFLAKE_RE.test(options.query.trim())
        ? options.query.trim()
        : undefined,
      kind: options.kind ?? undefined,
      ...(options.query && !SNOWFLAKE_RE.test(options.query.trim())
        ? {
            OR: [
              { reason: { contains: options.query } },
              { publicSummary: { contains: options.query } },
            ],
          }
        : {}),
    };
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
    const [rows, total] = await Promise.all([
      prisma.reputationEntry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { evidence: { where: { url: { not: null } } } },
        take: limit,
        skip: Math.max(options.offset ?? 0, 0),
      }),
      prisma.reputationEntry.count({ where }),
    ]);
    const guildNameById = await this.resolveGuildNames(scope);
    const publicEntries: PublicReputationEntryDTO[] = (
      rows as unknown as RawEntry[]
    ).map((row) => ({
      id: row.id, userId: row.userId,
      kind: row.kind as ReputationEntryKindValue,
      severity: row.severity as ReputationSeverityValue,
      summary: row.publicSummary?.trim() || row.reason,
      tags: parseTags(row.tags),
      evidence: row.evidence
        .filter((item) => item.kind !== "TEXT" && Boolean(item.url))
        .map((item) => ({
          kind: item.kind as "LINK" | "IMAGE",
          label: item.label,
          url: item.url,
        })),
      createdAt: row.createdAt.toISOString(),
      guildId: row.guildId,
      guildName: guildNameById.get(row.guildId) ?? null,
    }));
    const countsByGuild = new Map<string, number>();
    for (const row of rows) {
      countsByGuild.set(row.guildId, (countsByGuild.get(row.guildId) ?? 0) + 1);
    }
    return {
      total,
      items: publicEntries,
      communities: scope.map((id) => ({
        id,
        name: guildNameById.get(id) ?? null,
        count: countsByGuild.get(id) ?? 0,
      })),
    };
  }

  async leaderboard(
    guildId: string,
    limit = 25,
    network = false,
  ): Promise<ReputationLeaderboardDTO> {
    const scope = network ? await this.scopeGuildIds(guildId) : [guildId];
    const grouped = await prisma.vouch.groupBy({
      by: ["toUserId"],
      where: { guildId: { in: scope }, revokedAt: null, verified: true },
      _count: { _all: true },
      _avg: { rating: true },
      orderBy: { _count: { toUserId: "desc" } },
      take: Math.min(Math.max(limit, 1), 100),
    });
    if (grouped.length === 0) {
      return { items: [] };
    }
    const userIds = grouped.map((row) => row.toUserId);
    const entries = await prisma.reputationEntry.findMany({
      where: { userId: { in: userIds }, guildId: { in: scope } },
      select: { userId: true, kind: true, severity: true, status: true },
    });
    const profiles = await this.resolveProfiles(null, userIds);
    const items = grouped.map((row, index) => {
      const own = entries.filter((entry) => entry.userId === row.toUserId);
      const score = computeReputationScore({
        entries: own.map((entry) => ({
          kind: entry.kind as ReputationEntryKindValue,
          severity: entry.severity as ReputationSeverityValue,
          status: entry.status as ReputationEntryStatusValue,
        })),
        vouches: [],
      });
      const profile = profiles.get(row.toUserId);
      return {
        userId: row.toUserId,
        userName: profile?.username ?? null,
        userAvatarUrl: profile?.avatar ?? null,
        vouchCount: row._count._all,
        average:
          row._avg.rating === null
            ? null
            : Math.round(row._avg.rating * 100) / 100,
        score: score.score,
        tier: score.tier.key,
        rank: index + 1,
      };
    });
    return { items };
  }

  buildProfileEmbed(profile: ReputationProfileDTO, title?: string): EmbedBuilder {
    const tier = REPUTATION_TIER_COLOR(profile.tier);
    const name = profile.user?.username ?? profile.userId;
    const lines: string[] = [];
    for (const entry of profile.entries.slice(0, 8)) {
      lines.push(
        `- ${REPUTATION_KIND_LABELS[entry.kind]} (${REPUTATION_SEVERITY_LABELS[entry.severity]}, ${entry.status}) ${entry.reason.slice(0, 120)}${entry.guildName ? ` en ${entry.guildName}` : ""}`,
      );
    }
    const vouchLine =
      profile.vouchSummary.total > 0
        ? `${profile.vouchSummary.total} vouches, promedio ${profile.vouchSummary.average}`
        : "Sin vouches";
    const reviewLine =
      profile.reviewSummary.total > 0
        ? `${profile.reviewSummary.total} reseñas, promedio ${profile.reviewSummary.average}`
        : "Sin reseñas de tickets";
    const embed = new EmbedBuilder()
      .setColor(tier)
      .setTitle(title ?? `Reputacion de ${name}`)
      .setDescription(
        `Puntaje **${profile.score}/100** · ${profile.tierLabel}${profile.hasData ? "" : " (sin historial)"}`,
      )
      .addFields(
        {
          name: "Registros",
          value: `${profile.counts.blacklist} blacklist · ${profile.counts.watchlist} vigilancia · ${profile.counts.scam} estafa`,
          inline: false,
        },
        { name: "Vouches", value: vouchLine, inline: true },
        { name: "Reseñas", value: reviewLine, inline: true },
        {
          name: "Historial",
          value: `${profile.sanctions.warnings} advertencias (${profile.sanctions.activeWarnings} activas) · ${profile.sanctions.ticketsOpened} tickets abiertos · ${profile.sanctions.ticketsAttended} atendidos`,
          inline: false,
        },
      );
    if (lines.length > 0) {
      embed.addFields({
        name: "Detalle de registros",
        value: lines.join("\n").slice(0, 1020),
        inline: false,
      });
    }
    if (profile.communities.length > 0) {
      embed.addFields({
        name: "Comunidades con historial",
        value: profile.communities
          .map((row) => row.name ?? row.id)
          .join(", ")
          .slice(0, 1020),
        inline: false,
      });
    }
    if (config.publicUrl) {
      embed.setFooter({ text: `${config.publicUrl.replace(/\/$/, "")}/r/${profile.userId}` });
    }
    return embed;
  }

  async notifyEntry(
    guild: Guild,
    userId: string,
    actorName: string,
    kind: ReputationEntryKindValue,
  ): Promise<void> {
    const settings = await this.settingsFor(guild.id);
    if (!settings.enabled || !settings.logChannelId) {
      return;
    }
    const channel = await guild.channels
      .fetch(settings.logChannelId)
      .catch(() => null);
    if (!channel || !channel.isTextBased()) {
      return;
    }
    const embed = new EmbedBuilder()
      .setColor(kind === "SCAM" ? DANGER_COLOR : EMBED_COLOR)
      .setTitle(`${REPUTATION_KIND_LABELS[kind]} registrada`)
      .setDescription(
        `Se registro un registro de tipo **${REPUTATION_KIND_LABELS[kind]}** sobre <@${userId}>.`,
      )
      .addFields(
        { name: "Registrado por", value: actorName, inline: true },
        {
          name: "Perfil",
          value: config.publicUrl
            ? `${config.publicUrl.replace(/\/$/, "")}/r/${userId}`
            : `ID ${userId}`,
          inline: false,
        },
      );
    await (channel as TextChannel)
      .send({ embeds: [embed], allowedMentions: { parse: [] } })
      .catch(() => undefined);
  }

  async alertOnTicketOpen(
    guild: Guild,
    channel: TextChannel,
    openerId: string,
  ): Promise<void> {
    const configRow = await prisma.guild.findUnique({ where: { id: guild.id } });
    if (!configRow?.reputationEnabled || !configRow.reputationAlertOnTicket) {
      return;
    }
    const scope = await this.scopeGuildIds(guild.id);
    const entries = await prisma.reputationEntry.findMany({
      where: { userId: openerId, guildId: { in: scope }, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    if (entries.length === 0) {
      return;
    }
    const vouches = await prisma.vouch.findMany({
      where: {
        toUserId: openerId,
        guildId: { in: scope },
        revokedAt: null,
        verified: true,
      },
      select: { rating: true, verified: true },
    });
    const score = computeReputationScore({
      entries: entries.map((row) => ({
        kind: row.kind as ReputationEntryKindValue,
        severity: row.severity as ReputationSeverityValue,
        status: row.status as ReputationEntryStatusValue,
      })),
      vouches: vouches.map((row) => ({
        rating: row.rating,
        verified: row.verified,
      })),
    });
    const guildNames = await this.resolveGuildNames(entries.map((row) => row.guildId));
    const embed = new EmbedBuilder()
      .setColor(score.score < 40 ? DANGER_COLOR : EMBED_COLOR)
      .setTitle("Aviso de reputacion")
      .setDescription(
        `<@${openerId}> tiene historial activo en la red: puntaje **${score.score}/100** (${score.tier.label}).`,
      )
      .addFields({
        name: "Registros activos",
        value: entries
          .map(
            (row) =>
              `- ${REPUTATION_KIND_LABELS[row.kind as ReputationEntryKindValue]} (${REPUTATION_SEVERITY_LABELS[row.severity as ReputationSeverityValue]}) ${row.publicSummary?.trim() || row.reason.slice(0, 140)}${guildNames.get(row.guildId) ? ` · ${guildNames.get(row.guildId)}` : ""}`,
          )
          .join("\n")
          .slice(0, 1020),
        inline: false,
      });
    if (config.publicUrl) {
      embed.setFooter({
        text: `${config.publicUrl.replace(/\/$/, "")}/r/${openerId}`,
      });
    }
    await channel
      .send({ embeds: [embed], allowedMentions: { parse: [] } })
      .catch(() => undefined);
  }

  async searchMembers(
    guild: Guild,
    query: string,
    limit = 25,
  ): Promise<Array<{ id: string; username: string | null; avatar: string | null }>> {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    const matches: Array<{
      id: string;
      username: string | null;
      avatar: string | null;
    }> = [];
    if (/^\d{17,20}$/.test(trimmed)) {
      const member = await guild.members.fetch(trimmed).catch(() => null);
      if (member && member.id) {
        matches.push({
          id: member.id,
          username: member.displayName ?? null,
          avatar: this.avatarOf(member),
        });
      }
      return matches;
    }
    const members = await guild.members.fetch().catch(() => null);
    const source: Iterable<GuildMember> = members
      ? members.values()
      : guild.members.cache.values();
    for (const member of source) {
      if (member.user?.bot) continue;
      const display = (member.displayName ?? member.user?.username ?? "").toLowerCase();
      const username = (member.user?.username ?? "").toLowerCase();
      if (display.includes(trimmed) || username.includes(trimmed)) {
        matches.push({
          id: member.id,
          username: member.displayName ?? null,
          avatar: this.avatarOf(member),
        });
      }
      if (matches.length >= limit) break;
    }
    return matches;
  }

  async expireDue(): Promise<number> {
    const result = await prisma.reputationEntry.updateMany({
      where: { status: "ACTIVE", expiresAt: { lt: new Date() } },
      data: { status: "REVOKED", reviewedAt: new Date() },
    });
    return result.count;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.expireDue().catch((err) =>
        logger.error(err, "Fallo el sweep de reputacion"),
      );
    }, 60000);
    this.timer.unref();
  }
}

const SNOWFLAKE_RE = /^\d{17,20}$/;

function REPUTATION_TIER_COLOR(key: string): number {
  switch (key) {
    case "EXCELENTE":
      return SUCCESS_COLOR;
    case "BLOQUEADO":
    case "RIESGO":
      return DANGER_COLOR;
    default:
      return EMBED_COLOR;
  }
}
