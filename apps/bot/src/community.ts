import { prisma } from "@central-dev/db";
import {
  appealService,
  pollService,
  tagService,
  voiceCounterService,
  xpService,
} from "./services.js";
import { getClient } from "./clientStore.js";

export async function communityXpConfig(guildId: string) {
  const guild = await prisma.guild.upsert({
    where: { id: guildId },
    update: {},
    create: { id: guildId },
  });
  const roles = await prisma.levelRole.findMany({
    where: { guildId },
    orderBy: { level: "asc" },
  });
  return {
    enabled: guild.xpEnabled,
    cooldownSec: guild.xpCooldownSec,
    announceChannelId: guild.xpAnnounceChannelId,
    roles,
  };
}

export async function communityXpUpdate(
  guildId: string,
  patch: {
    enabled?: boolean;
    cooldownSec?: number;
    announceChannelId?: string | null;
  },
): Promise<{ ok: boolean; error?: string }> {
  const data: Record<string, unknown> = {};
  if (patch.enabled !== undefined) data.xpEnabled = patch.enabled;
  if (patch.cooldownSec !== undefined) {
    const cooldown = Math.max(1, Math.min(patch.cooldownSec, 3600));
    data.xpCooldownSec = cooldown;
  }
  if (patch.announceChannelId !== undefined) {
    data.xpAnnounceChannelId = patch.announceChannelId;
  }
  await prisma.guild
    .update({ where: { id: guildId }, data })
    .catch(() => undefined);
  return { ok: true };
}

export async function communityLevelRoleUpsert(
  guildId: string,
  level: number,
  roleId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (level < 1) {
    return { ok: false, error: "El nivel debe ser mayor a 0." };
  }
  await prisma.levelRole.upsert({
    where: { guildId_level: { guildId, level } },
    update: { roleId },
    create: { guildId, roleId, level },
  });
  return { ok: true };
}

export async function communityLevelRoleDelete(
  guildId: string,
  level: number,
): Promise<{ ok: boolean }> {
  await prisma.levelRole.deleteMany({ where: { guildId, level } });
  return { ok: true };
}

export async function communityXpTop(guildId: string, limit = 10) {
  return xpService.leaderboard(guildId, limit);
}

export async function communityAutomodRules(guildId: string) {
  const guild = await prisma.guild
    .findUnique({ where: { id: guildId }, select: { automodEnabled: true } })
    .catch(() => null);
  const rules = await prisma.automodRule.findMany({
    where: { guildId },
    orderBy: { createdAt: "asc" },
  });
  return { enabled: guild?.automodEnabled ?? false, rules };
}

export async function communityAutomodToggle(
  guildId: string,
  enabled: boolean,
): Promise<{ ok: boolean }> {
  await prisma.guild
    .update({ where: { id: guildId }, data: { automodEnabled: enabled } })
    .catch(() => undefined);
  return { ok: true };
}

export async function communityAutomodUpsert(
  guildId: string,
  input: {
    id?: string;
    kind: "WORD" | "INVITE" | "FLOOD" | "CAPS" | "RECRUIT";
    pattern?: string;
    action: "DELETE" | "WARN" | "TIMEOUT";
    threshold?: number;
    durationMinutes?: number;
    redirectChannelId?: string;
    exemptChannelIds?: string;
    responseMessage?: string;
    enabled?: boolean;
  },
): Promise<{ ok: boolean; error?: string }> {
  const data = {
    kind: input.kind,
    pattern: input.pattern?.trim() || null,
    action: input.action,
    threshold: input.threshold ?? 0,
    durationMinutes: input.durationMinutes ?? 60,
    redirectChannelId: input.redirectChannelId?.trim() || null,
    exemptChannelIds: input.exemptChannelIds?.trim() || null,
    responseMessage: input.responseMessage?.trim() || null,
    enabled: input.enabled ?? true,
  };
  if (input.kind === "WORD" && !data.pattern) {
    return { ok: false, error: "Las reglas de palabra necesitan un patron." };
  }
  if ((input.kind === "FLOOD" || input.kind === "CAPS") && !input.threshold) {
    return { ok: false, error: "Faltan los parametros de la regla." };
  }
  if (input.kind === "RECRUIT" && !data.redirectChannelId) {
    return { ok: false, error: "Las reglas de reclutamiento necesitan un canal de destino." };
  }
  if (input.id) {
    const updated = await prisma.automodRule.updateMany({
      where: { id: input.id, guildId },
      data,
    });
    if (updated.count === 0) {
      return { ok: false, error: "Esa regla no existe." };
    }
  } else {
    await prisma.automodRule.create({ data: { guildId, ...data } });
  }
  return { ok: true };
}

export async function communityAutomodDelete(
  guildId: string,
  ruleId: string,
): Promise<{ ok: boolean }> {
  await prisma.automodRule.deleteMany({ where: { id: ruleId, guildId } });
  return { ok: true };
}

export async function communityTags(guildId: string) {
  return tagService.list(guildId);
}

export async function communityTagUpsert(
  guildId: string,
  input: { id?: string; name: string; content: string },
): Promise<{ ok: boolean; error?: string }> {
  const name = input.name.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(name)) {
    return { ok: false, error: "Nombre invalido (letras, numeros y guiones, max 32)." };
  }
  if (!input.content.trim() || input.content.length > 2000) {
    return { ok: false, error: "El contenido debe tener entre 1 y 2000 caracteres." };
  }
  if (input.id) {
    const updated = await prisma.guildTag.updateMany({
      where: { id: input.id, guildId },
      data: { content: input.content },
    });
    if (updated.count === 0) {
      return { ok: false, error: "Ese tag no existe." };
    }
  } else {
    const existing = await prisma.guildTag.findUnique({
      where: { guildId_name: { guildId, name } },
    });
    if (existing) {
      return { ok: false, error: "Ese tag ya existe." };
    }
    await prisma.guildTag.create({
      data: { guildId, name, content: input.content, createdById: "dashboard" },
    });
  }
  return { ok: true };
}

export async function communityTagDelete(
  guildId: string,
  tagId: string,
): Promise<{ ok: boolean }> {
  await prisma.guildTag.deleteMany({ where: { id: tagId, guildId } });
  return { ok: true };
}

export async function communityPolls(guildId: string) {
  const polls = await pollService.list(guildId);
  const votes = await prisma.pollVote.groupBy({
    by: ["pollId"],
    where: { poll: { guildId } },
    _count: { _all: true },
  });
  const voteCounts = new Map(
    votes.map((row) => [row.pollId, row._count._all]),
  );
  return polls.map((poll) => ({
    id: poll.id,
    guildId: poll.guildId,
    channelId: poll.channelId,
    messageId: poll.messageId,
    question: poll.question,
    options: poll.options,
    endsAt: poll.endsAt,
    status: poll.status,
    createdById: poll.createdById,
    createdAt: poll.createdAt,
    voteCount: voteCounts.get(poll.id) ?? 0,
  }));
}

export async function communityAppeals(guildId: string) {
  return appealService.list(guildId);
}

export async function communityAppealDecide(
  guildId: string,
  appealId: string,
  actorId: string,
  decision: "APPROVED" | "REJECTED",
): Promise<{ ok: boolean; error?: string }> {
  return appealService.decide(guildId, appealId, actorId, decision);
}

export async function communityVoiceCounters(guildId: string) {
  return voiceCounterService.list(guildId);
}

export async function communityVoiceCounterSetup(
  guildId: string,
  counters: Array<{ label: string; counterType: string; roleId?: string }>,
) {
  return voiceCounterService.setup(guildId, counters);
}

export async function communityVoiceCounterDelete(
  guildId: string,
  channelId: string,
): Promise<{ ok: boolean }> {
  return voiceCounterService.remove(guildId, channelId);
}

export async function communityVoiceCounterToggle(
  guildId: string,
  channelId: string,
  enabled: boolean,
): Promise<{ ok: boolean }> {
  return voiceCounterService.toggle(guildId, channelId, enabled);
}
