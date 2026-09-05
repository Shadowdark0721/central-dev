import { prisma } from "@central-dev/db";
import { TICKETS_CATEGORY_NAME } from "@central-dev/shared";
import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
  type GuildChannel,
  type OverwriteResolvable,
} from "discord.js";

export async function loadAccessRoleIds(guildId: string): Promise<string[]> {
  const [adminRoles, staffRoles, closeRoles] = await Promise.all([
    prisma.adminRole.findMany({ where: { guildId } }),
    prisma.staffRole.findMany({ where: { guildId } }),
    prisma.closeRole.findMany({ where: { guildId } }),
  ]);
  return [
    ...new Set([
      ...adminRoles.map((role) => role.roleId),
      ...staffRoles.map((role) => role.roleId),
      ...closeRoles.map((role) => role.roleId),
    ]),
  ];
}

export function filterExistingRoleIds(
  guild: Guild,
  roleIds: string[],
): string[] {
  return roleIds.filter((roleId) => guild.roles.cache.has(roleId));
}

export function panelOverwrites(guild: Guild): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
      ],
      deny: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.SendMessagesInThreads,
      ],
    },
  ];
  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }
  return overwrites;
}

export function transcriptOverwrites(
  guild: Guild,
  accessRoleIds: string[],
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    ...accessRoleIds.map((roleId) => ({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
      ],
      deny: [PermissionFlagsBits.SendMessages],
    })),
  ];
  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    });
  }
  return overwrites;
}

export function ticketOverwrites(
  guild: Guild,
  openerId: string,
  accessRoleIds: string[],
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: openerId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    },
    ...accessRoleIds.map((roleId) => ({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    })),
  ];
  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    });
  }
  return overwrites;
}

export function ticketRoleOverwrite(roleId: string): OverwriteResolvable {
  return {
    id: roleId,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.AttachFiles,
      PermissionFlagsBits.EmbedLinks,
    ],
  };
}

function upsertTicketRoleOverwrite(
  overwrites: OverwriteResolvable[],
  guild: Guild,
  roleId: string,
): void {
  if (roleId === guild.roles.everyone.id || !guild.roles.cache.has(roleId)) {
    return;
  }
  const desired = ticketRoleOverwrite(roleId);
  const index = overwrites.findIndex((overwrite) => overwrite.id === roleId);
  if (index === -1) {
    overwrites.push(desired);
  } else {
    overwrites[index] = desired;
  }
}

export function ensureAccessRoleOverwrites(
  overwrites: OverwriteResolvable[],
  guild: Guild,
  accessRoleIds: string[],
): void {
  for (const roleId of accessRoleIds) {
    upsertTicketRoleOverwrite(overwrites, guild, roleId);
  }
}

export function ensureTicketRoleOverwrite(
  overwrites: OverwriteResolvable[],
  guild: Guild,
  roleId: string | null | undefined,
): void {
  if (roleId) {
    upsertTicketRoleOverwrite(overwrites, guild, roleId);
  }
}

export function suggestionChannelOverwrites(guild: Guild): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
      ],
      deny: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.SendMessagesInThreads,
      ],
    },
  ];
  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }
  return overwrites;
}

export async function resolveTicketCategoryId(
  guild: Guild,
  reasonCategoryId: string | null | undefined,
  guildCategoryId: string | null | undefined,
): Promise<{
  parentId: string | null;
  staleReason: boolean;
  staleGuild: boolean;
}> {
  const tryId = async (id: string | null | undefined) => {
    if (!id) {
      return null;
    }
    const channel = await guild.channels.fetch(id).catch(() => null);
    return channel?.type === ChannelType.GuildCategory ? channel.id : null;
  };

  const reasonOk = await tryId(reasonCategoryId);
  if (reasonOk) {
    return { parentId: reasonOk, staleReason: false, staleGuild: false };
  }

  const guildOk = await tryId(guildCategoryId);
  if (guildOk) {
    return {
      parentId: guildOk,
      staleReason: Boolean(reasonCategoryId),
      staleGuild: false,
    };
  }

  await guild.channels.fetch().catch(() => undefined);
  const byName = guild.channels.cache.find(
    (channel) =>
      channel.type === ChannelType.GuildCategory &&
      channel.name.toLowerCase() === TICKETS_CATEGORY_NAME.toLowerCase(),
  );

  return {
    parentId: byName?.id ?? null,
    staleReason: Boolean(reasonCategoryId),
    staleGuild: Boolean(guildCategoryId),
  };
}

export function ticketMemberAllow() {
  return {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true,
    EmbedLinks: true,
  } as const;
}

export function ticketMemberDeny() {
  return {
    ViewChannel: false,
    SendMessages: false,
    ReadMessageHistory: false,
    AttachFiles: false,
    EmbedLinks: false,
  } as const;
}

export function suggestionReviewOverwrites(
  guild: Guild,
  accessRoleIds: string[],
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    ...accessRoleIds.map((roleId) => ({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
      ],
    })),
  ];
  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    });
  }
  return overwrites;
}

export async function setChannelOverwrites(
  channel: GuildChannel,
  overwrites: OverwriteResolvable[],
): Promise<void> {
  if (!("permissionOverwrites" in channel)) {
    return;
  }
  await channel.permissionOverwrites.set(overwrites);
}
