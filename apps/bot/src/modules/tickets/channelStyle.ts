import { prisma } from "@central-dev/db";
import {
  ACTIVITY_ANNOUNCE_CHANNEL_NAME,
  inferTicketNameTemplate,
  MODERATION_LOGS_CHANNEL_NAME,
  PANEL_CHANNEL_NAME,
  SUGGESTIONS_CHANNEL_NAME,
  SUGGESTIONS_PANEL_CHANNEL_NAME,
  SUGGESTIONS_REVIEW_CHANNEL_NAME,
  TICKETS_CATEGORY_NAME,
  TRANSCRIPTS_CHANNEL_NAME,
  type ChannelOverwriteSnapshot,
  type GuildChannelStyle,
} from "@central-dev/shared";
import {
  ChannelType,
  OverwriteType,
  type Guild,
  type GuildChannel,
  type OverwriteResolvable,
} from "discord.js";

const OPENER_TOKEN = "__OPENER__";
const BOT_TOKEN = "__BOT__";

export function parseChannelStyle(value: unknown): GuildChannelStyle | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  return value as GuildChannelStyle;
}

export function snapshotOverwrites(
  channel: GuildChannel,
): ChannelOverwriteSnapshot[] {
  if (!("permissionOverwrites" in channel)) {
    return [];
  }
  return [...channel.permissionOverwrites.cache.values()].map((overwrite) => ({
    id: overwrite.id,
    type: overwrite.type,
    allow: overwrite.allow.bitfield.toString(),
    deny: overwrite.deny.bitfield.toString(),
  }));
}

export function snapshotsToOverwrites(
  snaps: ChannelOverwriteSnapshot[],
): OverwriteResolvable[] {
  return snaps.map((snap) => ({
    id: snap.id,
    type: snap.type as OverwriteType,
    allow: BigInt(snap.allow),
    deny: BigInt(snap.deny),
  }));
}

export function snapshotTicketOverwrites(
  channel: GuildChannel,
  openerId: string,
  botId: string | null,
): ChannelOverwriteSnapshot[] {
  return snapshotOverwrites(channel).map((snap) => {
    if (snap.id === openerId) {
      return { ...snap, id: OPENER_TOKEN };
    }
    if (botId && snap.id === botId) {
      return { ...snap, id: BOT_TOKEN };
    }
    return snap;
  });
}

export function materializeTicketOverwrites(
  snaps: ChannelOverwriteSnapshot[],
  guild: Guild,
  openerId: string,
): OverwriteResolvable[] {
  const botId = guild.members.me?.id ?? null;
  const result: OverwriteResolvable[] = [];
  for (const snap of snaps) {
    let id = snap.id;
    if (id === OPENER_TOKEN) {
      id = openerId;
    } else if (id === BOT_TOKEN) {
      if (!botId) {
        continue;
      }
      id = botId;
    } else if (
      snap.type === OverwriteType.Role &&
      id !== guild.roles.everyone.id &&
      !guild.roles.cache.has(id)
    ) {
      continue;
    }
    result.push({
      id,
      type: snap.type as OverwriteType,
      allow: BigInt(snap.allow),
      deny: BigInt(snap.deny),
    });
  }
  return result;
}

export async function captureChannelStyle(
  guild: Guild,
): Promise<{ ok: true; style: GuildChannelStyle } | { ok: false; reason: string }> {
  await guild.channels.fetch();
  await guild.roles.fetch().catch(() => undefined);

  const guildRow = await prisma.guild.findUnique({ where: { id: guild.id } });
  if (!guildRow) {
    return { ok: false, reason: "El servidor no esta configurado" };
  }

  const category =
    (guildRow.ticketCategoryId
      ? await guild.channels.fetch(guildRow.ticketCategoryId).catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildCategory &&
        channel.name.toLowerCase() === TICKETS_CATEGORY_NAME.toLowerCase(),
    );
  if (!category || category.type !== ChannelType.GuildCategory) {
    return { ok: false, reason: "No hay categoria de tickets configurada" };
  }

  const panel =
    (guildRow.panelChannelId
      ? await guild.channels.fetch(guildRow.panelChannelId).catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === PANEL_CHANNEL_NAME.toLowerCase(),
    );
  if (!panel || panel.type !== ChannelType.GuildText) {
    return { ok: false, reason: "No hay canal de panel configurado" };
  }

  const transcript =
    (guildRow.transcriptChannelId
      ? await guild.channels.fetch(guildRow.transcriptChannelId).catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === TRANSCRIPTS_CHANNEL_NAME.toLowerCase(),
    );
  if (!transcript || transcript.type !== ChannelType.GuildText) {
    return { ok: false, reason: "No hay canal de transcripciones configurado" };
  }

  const openTicket = await prisma.ticket.findFirst({
    where: {
      guildId: guild.id,
      status: { in: ["OPEN", "CLAIMED"] },
    },
    orderBy: { createdAt: "desc" },
  });

  let ticketNameTemplate: string | null = null;
  let ticketOverwrites: ChannelOverwriteSnapshot[] | null = null;

  if (openTicket) {
    const ticketChannel = await guild.channels
      .fetch(openTicket.channelId)
      .catch(() => null);
    if (ticketChannel && ticketChannel.type === ChannelType.GuildText) {
      const reason = openTicket.reasonId
        ? await prisma.ticketReason.findUnique({
            where: { id: openTicket.reasonId },
          })
        : null;
      ticketNameTemplate = inferTicketNameTemplate({
        channelName: ticketChannel.name,
        label: reason?.label ?? openTicket.reason ?? "ticket",
        number: openTicket.number,
        emoji: reason?.emoji,
      });
      ticketOverwrites = snapshotTicketOverwrites(
        ticketChannel as GuildChannel,
        openTicket.openerId,
        guild.members.me?.id ?? null,
      );
    }
  }

  const suggestionPanel =
    (guildRow.suggestionPanelChannelId
      ? await guild.channels
          .fetch(guildRow.suggestionPanelChannelId)
          .catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() ===
          SUGGESTIONS_PANEL_CHANNEL_NAME.toLowerCase(),
    );
  const suggestionChannel =
    (guildRow.suggestionChannelId
      ? await guild.channels
          .fetch(guildRow.suggestionChannelId)
          .catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === SUGGESTIONS_CHANNEL_NAME.toLowerCase(),
    );
  const suggestionReviewChannel =
    (guildRow.suggestionReviewChannelId
      ? await guild.channels
          .fetch(guildRow.suggestionReviewChannelId)
          .catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() ===
          SUGGESTIONS_REVIEW_CHANNEL_NAME.toLowerCase(),
    );

  const suggestionCategoryName =
    suggestionPanel && suggestionPanel.type === ChannelType.GuildText
      ? suggestionPanel.parentId
        ? guild.channels.cache.get(suggestionPanel.parentId)?.name ?? null
        : null
      : null;

  const logs =
    (guildRow.moderationLogChannelId
      ? await guild.channels
          .fetch(guildRow.moderationLogChannelId)
          .catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() === MODERATION_LOGS_CHANNEL_NAME.toLowerCase(),
    );
  const activityAnnounce =
    (guildRow.activityAnnounceChannelId
      ? await guild.channels
          .fetch(guildRow.activityAnnounceChannelId)
          .catch(() => null)
      : null) ??
    guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildText &&
        channel.name.toLowerCase() ===
          ACTIVITY_ANNOUNCE_CHANNEL_NAME.toLowerCase(),
    );

  const style: GuildChannelStyle = {
    categoryName: category.name,
    panelName: panel.name,
    panelTopic: panel.topic,
    panelOverwrites: snapshotOverwrites(panel as GuildChannel),
    transcriptName: transcript.name,
    transcriptTopic: transcript.topic,
    transcriptOverwrites: snapshotOverwrites(transcript as GuildChannel),
    ticketNameTemplate,
    ticketOverwrites,
    suggestionCategoryName: suggestionCategoryName ?? undefined,
    ...(suggestionPanel && suggestionPanel.type === ChannelType.GuildText
      ? {
          suggestionPanelName: suggestionPanel.name,
          suggestionPanelTopic: suggestionPanel.topic,
          suggestionPanelOverwrites: snapshotOverwrites(
            suggestionPanel as GuildChannel,
          ),
        }
      : {}),
    ...(suggestionChannel && suggestionChannel.type === ChannelType.GuildText
      ? {
          suggestionName: suggestionChannel.name,
          suggestionTopic: suggestionChannel.topic,
          suggestionOverwrites: snapshotOverwrites(
            suggestionChannel as GuildChannel,
          ),
        }
      : {}),
    ...(suggestionReviewChannel &&
    suggestionReviewChannel.type === ChannelType.GuildText
      ? {
          suggestionReviewName: suggestionReviewChannel.name,
          suggestionReviewTopic: suggestionReviewChannel.topic,
          suggestionReviewOverwrites: snapshotOverwrites(
            suggestionReviewChannel as GuildChannel,
          ),
        }
      : {}),
    ...(logs && logs.type === ChannelType.GuildText
      ? {
          logsName: logs.name,
          logsTopic: logs.topic,
          logsOverwrites: snapshotOverwrites(logs as GuildChannel),
        }
      : {}),
    ...(activityAnnounce && activityAnnounce.type === ChannelType.GuildText
      ? {
          activityAnnounceName: activityAnnounce.name,
          activityAnnounceTopic: activityAnnounce.topic,
          activityAnnounceOverwrites: snapshotOverwrites(
            activityAnnounce as GuildChannel,
          ),
        }
      : {}),
    capturedAt: new Date().toISOString(),
  };

  await prisma.guild.update({
    where: { id: guild.id },
    data: {
      channelStyle: style as object,
      panelChannelId: panel.id,
      ticketCategoryId: category.id,
      transcriptChannelId: transcript.id,
      ...(logs && logs.type === ChannelType.GuildText
        ? { moderationLogChannelId: logs.id }
        : {}),
      ...(activityAnnounce && activityAnnounce.type === ChannelType.GuildText
        ? { activityAnnounceChannelId: activityAnnounce.id }
        : {}),
    },
  });

  return { ok: true, style };
}
