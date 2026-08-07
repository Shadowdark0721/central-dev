import {
  ApplicationCommandPermissionType,
  REST,
  Routes,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { OWNER_DISCORD_USER_IDS } from "@central-dev/shared";
import { config } from "./env.js";
import { logger } from "./logger.js";

const REVIEW_CONTEXT_NAMES = new Set([
  "Aprobar postulacion",
  "Rechazar postulacion",
  "Postulacion recibida",
  "Convertir a postulacion",
]);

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

export async function syncApplicationCommandPermissions(
  guildId: string,
  userAccessToken: string,
): Promise<{ ok: boolean; reason?: string; updated?: number }> {
  if (!config.clientId) {
    return { ok: false, reason: "Falta DISCORD_CLIENT_ID" };
  }

  const botRest = new REST().setToken(config.token);
  const commands = (await botRest.get(
    Routes.applicationGuildCommands(config.clientId, guildId),
  )) as Array<{ id: string; name: string }>;

  const [reviewRoles, announceRoles] = await Promise.all([
    prisma.applicationReviewRole.findMany({ where: { guildId } }),
    prisma.applicationAnnounceRole.findMany({ where: { guildId } }),
  ]);

  const ownerPerms: CommandPermission[] = OWNER_DISCORD_USER_IDS.map(
    (userId) => ({
      id: userId,
      type: ApplicationCommandPermissionType.User,
      permission: true,
    }),
  );

  const reviewPerms = uniquePermissions([
    ...ownerPerms,
    ...reviewRoles.map((role) => ({
      id: role.roleId,
      type: ApplicationCommandPermissionType.Role,
      permission: true,
    })),
  ]);

  const slashPerms = uniquePermissions([
    ...ownerPerms,
    ...reviewRoles.map((role) => ({
      id: role.roleId,
      type: ApplicationCommandPermissionType.Role,
      permission: true,
    })),
    ...announceRoles.map((role) => ({
      id: role.roleId,
      type: ApplicationCommandPermissionType.Role,
      permission: true,
    })),
  ]);

  const userRest = new REST({ authPrefix: "Bearer" }).setToken(
    userAccessToken,
  );

  let updated = 0;
  for (const command of commands) {
    let permissions: CommandPermission[] | null = null;
    if (command.name === "postulacion") {
      permissions = slashPerms;
    } else if (REVIEW_CONTEXT_NAMES.has(command.name)) {
      permissions = reviewPerms;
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
        "No se pudo sincronizar permisos del comando de postulacion",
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
