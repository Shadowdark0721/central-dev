import {
  ApplicationCommandPermissionType,
  REST,
  Routes,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { config } from "./env.js";
import { logger } from "./logger.js";
import { CENTRAL_DISCORD_API } from "./client.js";

const REVIEW_CONTEXT_NAMES = new Set([
  "Aprobar postulacion",
  "Rechazar postulacion",
  "Postulacion recibida",
]);

const SUGGESTION_REVIEW_CONTEXT_NAMES = new Set([
  "Aprobar sugerencia",
  "Rechazar sugerencia",
]);

const DASHBOARD_ONLY_COMMAND_NAMES = new Set([
  "molestar",
  "monitor",
  "purge",
  "limpiar",
  "foro-aviso",
]);

const MOD_STAFF_COMMAND_NAMES = new Set([
  "mod",
  "Moderar",
  "Advertencias",
  "voto-ban",
]);

const REPUTATION_COMMAND_NAMES = new Set(["reputacion", "Ver reputacion"]);

type CommandPermission = {
  id: string;
  type: ApplicationCommandPermissionType;
  permission: boolean;
};

function uniquePermissions(
  permissions: CommandPermission[],
): CommandPermission[] {
  const seen = new Set<string>();
  return permissions.filter((permission) => {
    const key = `${permission.type}:${permission.id}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function rolePerms(roleIds: string[]): CommandPermission[] {
  return roleIds.map((roleId) => ({
    id: roleId,
    type: ApplicationCommandPermissionType.Role,
    permission: true,
  }));
}

function userPerms(userIds: readonly string[]): CommandPermission[] {
  return userIds.map((userId) => ({
    id: userId,
    type: ApplicationCommandPermissionType.User,
    permission: true,
  }));
}

export async function syncApplicationCommandPermissions(
  guildId: string,
  userAccessToken: string,
): Promise<{ ok: boolean; reason?: string; updated?: number }> {
  if (!config.clientId) {
    return { ok: false, reason: "Falta DISCORD_CLIENT_ID" };
  }

  const botRest = new REST({ api: CENTRAL_DISCORD_API }).setToken(config.token);
  const commands = (await botRest.get(
    Routes.applicationGuildCommands(config.clientId, guildId),
  )) as Array<{ id: string; name: string }>;

  const [
    reviewRoles,
    announceRoles,
    middlemanReviewRoles,
    middlemanAnnounceRoles,
    suggestionReviewRoles,
    banRoles,
    kickRoles,
    muteRoles,
    warnRoles,
    adminRoles,
    reputationRoles,
    reputationReviewRoles,
    dashboardGrants,
  ] = await Promise.all([
    prisma.applicationReviewRole.findMany({ where: { guildId } }),
    prisma.applicationAnnounceRole.findMany({ where: { guildId } }),
    prisma.middlemanApplicationReviewRole.findMany({ where: { guildId } }),
    prisma.middlemanApplicationAnnounceRole.findMany({ where: { guildId } }),
    prisma.suggestionReviewRole.findMany({ where: { guildId } }),
    prisma.banRole.findMany({ where: { guildId } }),
    prisma.kickRole.findMany({ where: { guildId } }),
    prisma.muteRole.findMany({ where: { guildId } }),
    prisma.warnRole.findMany({ where: { guildId } }),
    prisma.adminRole.findMany({ where: { guildId } }),
    prisma.reputationRole.findMany({ where: { guildId } }),
    prisma.reputationReviewRole.findMany({ where: { guildId } }),
    prisma.dashboardAccess.findMany({
      where: { guildId, level: "FULL" },
      select: { userId: true },
    }),
  ]);

  const ownerPerms = userPerms(OWNER_DISCORD_USER_IDS);
  const dashboardUserPerms = userPerms(
    dashboardGrants.map((grant) => grant.userId),
  );

  const reviewPerms = uniquePermissions([
    ...ownerPerms,
    ...rolePerms(reviewRoles.map((role) => role.roleId)),
    ...rolePerms(middlemanReviewRoles.map((role) => role.roleId)),
  ]);

  const slashPerms = uniquePermissions([
    ...ownerPerms,
    ...rolePerms(reviewRoles.map((role) => role.roleId)),
    ...rolePerms(announceRoles.map((role) => role.roleId)),
    ...rolePerms(middlemanReviewRoles.map((role) => role.roleId)),
    ...rolePerms(middlemanAnnounceRoles.map((role) => role.roleId)),
  ]);

  const suggestionReviewPerms = uniquePermissions([
    ...ownerPerms,
    ...rolePerms(suggestionReviewRoles.map((role) => role.roleId)),
  ]);

  const dashboardOnlyPerms = uniquePermissions([
    ...ownerPerms,
    ...dashboardUserPerms,
  ]);

  const reputationPerms = uniquePermissions([
    ...ownerPerms,
    ...dashboardUserPerms,
    ...rolePerms(reputationRoles.map((role) => role.roleId)),
    ...rolePerms(reputationReviewRoles.map((role) => role.roleId)),
  ]);

  const modStaffPerms = uniquePermissions([
    ...ownerPerms,
    ...dashboardUserPerms,
    ...rolePerms(adminRoles.map((role) => role.roleId)),
    ...rolePerms(banRoles.map((role) => role.roleId)),
    ...rolePerms(kickRoles.map((role) => role.roleId)),
    ...rolePerms(muteRoles.map((role) => role.roleId)),
    ...rolePerms(warnRoles.map((role) => role.roleId)),
  ]);

  const userRest = new REST({
    authPrefix: "Bearer",
    api: CENTRAL_DISCORD_API,
  }).setToken(userAccessToken);

  let updated = 0;
  for (const command of commands) {
    let permissions: CommandPermission[] | null = null;
    if (command.name === "postulacion") {
      permissions = slashPerms;
    } else if (REVIEW_CONTEXT_NAMES.has(command.name)) {
      permissions = reviewPerms;
    } else if (SUGGESTION_REVIEW_CONTEXT_NAMES.has(command.name)) {
      permissions = suggestionReviewPerms;
    } else if (DASHBOARD_ONLY_COMMAND_NAMES.has(command.name)) {
      permissions = dashboardOnlyPerms;
    } else if (MOD_STAFF_COMMAND_NAMES.has(command.name)) {
      permissions = modStaffPerms;
    } else if (REPUTATION_COMMAND_NAMES.has(command.name)) {
      permissions = reputationPerms;
    }
    if (!permissions) {
      continue;
    }
    try {
      await userRest.put(
        Routes.applicationCommandPermissions(
          config.clientId,
          guildId,
          command.id,
        ),
        { body: { permissions } },
      );
      updated += 1;
    } catch (err) {
      logger.warn(
        { err, command: command.name, guildId },
        "No se pudo sincronizar permisos del comando",
      );
      return {
        ok: false,
        reason:
          err instanceof Error
            ? err.message
            : "Fallo al sincronizar permisos de comandos",
        updated,
      };
    }
  }

  return { ok: true, updated };
}
