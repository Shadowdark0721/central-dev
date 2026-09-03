import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import {
  configUpdateSchema,
  resolveApplicationImageUrls,
  resolveCardStyle,
  resolveEmbedStyle,
  resolveModerationRateLimits,
  type GuildChannelStyle,
  type ModerationRateLimits,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";
import { getDiscordAccessToken } from "../services/discordTokenStore.js";

async function loadConfig(guildId: string) {
  const guild = await prisma.guild.upsert({
    where: { id: guildId },
    update: {},
    create: { id: guildId },
  });
  const [
    adminRoles,
    staffRoles,
    closeRoles,
    applicationReviewRoles,
    applicationAnnounceRoles,
    middlemanApplicationReviewRoles,
    middlemanApplicationAnnounceRoles,
    suggestionReviewRoles,
    banRoles,
    kickRoles,
    muteRoles,
    warnRoles,
    banVoteJudgeRoles,
    banVoteJudgeUsers,
  ] = await Promise.all([
    prisma.adminRole.findMany({ where: { guildId } }),
    prisma.staffRole.findMany({ where: { guildId } }),
    prisma.closeRole.findMany({ where: { guildId } }),
    prisma.applicationReviewRole.findMany({ where: { guildId } }),
    prisma.applicationAnnounceRole.findMany({ where: { guildId } }),
    prisma.middlemanApplicationReviewRole.findMany({ where: { guildId } }),
    prisma.middlemanApplicationAnnounceRole.findMany({ where: { guildId } }),
    prisma.suggestionReviewRole.findMany({ where: { guildId } }),
    prisma.banRole.findMany({ where: { guildId } }),
    prisma.kickRole.findMany({ where: { guildId } }),
    prisma.muteRole.findMany({ where: { guildId } }),
    prisma.warnRole.findMany({ where: { guildId } }),
    prisma.banVoteJudgeRole.findMany({ where: { guildId } }),
    prisma.banVoteJudgeUser.findMany({ where: { guildId } }),
  ]);
  const images = resolveApplicationImageUrls(guild);
  const ignoreChannels =
    guild.messageLogIgnoreChannels &&
    typeof guild.messageLogIgnoreChannels === "object" &&
    Array.isArray(guild.messageLogIgnoreChannels)
      ? (guild.messageLogIgnoreChannels as string[])
      : null;
  const activityIgnoreChannels =
    guild.activityIgnoreChannels &&
    typeof guild.activityIgnoreChannels === "object" &&
    Array.isArray(guild.activityIgnoreChannels)
      ? (guild.activityIgnoreChannels as string[])
      : null;
  const {
    welcomeEmbedJson,
    welcomeCardJson,
    goodbyeEmbedJson,
    goodbyeCardJson,
    boostEmbedJson,
    boostCardJson,
    ...baseGuild
  } = guild;
  return {
    ...baseGuild,
    applicationAcceptImageUrl: images.accept,
    applicationRejectImageUrl: images.reject,
    applicationReceivedImageUrl: images.received,
    applicationWelcomeImageUrl: images.welcome,
    channelStyle:
      guild.channelStyle && typeof guild.channelStyle === "object"
        ? (guild.channelStyle as unknown as GuildChannelStyle)
        : null,
    welcomeEmbed: resolveEmbedStyle(welcomeEmbedJson),
    welcomeCard: resolveCardStyle(welcomeCardJson),
    goodbyeEmbed: resolveEmbedStyle(goodbyeEmbedJson),
    goodbyeCard: resolveCardStyle(goodbyeCardJson),
    boostEmbed: resolveEmbedStyle(boostEmbedJson),
    boostCard: resolveCardStyle(boostCardJson),
    adminRoleIds: adminRoles.map((role) => role.roleId),
    staffRoleIds: staffRoles.map((role) => role.roleId),
    closeRoleIds: closeRoles.map((role) => role.roleId),
    applicationReviewRoleIds: applicationReviewRoles.map((role) => role.roleId),
    applicationAnnounceRoleIds: applicationAnnounceRoles.map(
      (role) => role.roleId,
    ),
    middlemanApplicationReviewRoleIds: middlemanApplicationReviewRoles.map(
      (role) => role.roleId,
    ),
    middlemanApplicationAnnounceRoleIds: middlemanApplicationAnnounceRoles.map(
      (role) => role.roleId,
    ),
    suggestionReviewRoleIds: suggestionReviewRoles.map((role) => role.roleId),
    banRoleIds: banRoles.map((role) => role.roleId),
    kickRoleIds: kickRoles.map((role) => role.roleId),
    muteRoleIds: muteRoles.map((role) => role.roleId),
    warnRoleIds: warnRoles.map((role) => role.roleId),
    banVoteJudgeRoleIds: banVoteJudgeRoles.map((role) => role.roleId),
    banVoteJudgeUserIds: banVoteJudgeUsers.map((row) => row.userId),
    moderationRateLimits: resolveModerationRateLimits(
      guild.moderationRateLimits,
    ) as ModerationRateLimits,
    messageLogIgnoreChannels: ignoreChannels,
    activityIgnoreChannels,
  };
}

interface RoleTableDelegate {
  deleteMany: (args: {
    where: { guildId: string };
  }) => Prisma.PrismaPromise<{ count: number }>;
  createMany: (args: {
    data: Array<{ guildId: string; roleId: string }>;
  }) => Prisma.PrismaPromise<{ count: number }>;
}

const ROLE_TABLES = {
  admin: prisma.adminRole,
  staff: prisma.staffRole,
  close: prisma.closeRole,
  applicationReview: prisma.applicationReviewRole,
  applicationAnnounce: prisma.applicationAnnounceRole,
  middlemanReview: prisma.middlemanApplicationReviewRole,
  middlemanAnnounce: prisma.middlemanApplicationAnnounceRole,
  suggestionReview: prisma.suggestionReviewRole,
  ban: prisma.banRole,
  kick: prisma.kickRole,
  mute: prisma.muteRole,
  warn: prisma.warnRole,
  banVoteJudge: prisma.banVoteJudgeRole,
} as unknown as Record<
  | "admin"
  | "staff"
  | "close"
  | "applicationReview"
  | "applicationAnnounce"
  | "middlemanReview"
  | "middlemanAnnounce"
  | "suggestionReview"
  | "ban"
  | "kick"
  | "mute"
  | "warn"
  | "banVoteJudge",
  RoleTableDelegate
>;

type RoleTableKind = keyof typeof ROLE_TABLES;

async function syncRoleTable(
  kind: RoleTableKind,
  guildId: string,
  roleIds: string[],
) {
  const uniqueRoleIds = [...new Set(roleIds)].filter(Boolean);
  const table = ROLE_TABLES[kind];
  await prisma.$transaction([
    table.deleteMany({ where: { guildId } }),
    table.createMany({
      data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
    }),
  ]);
}

async function syncBanVoteJudgeUsers(guildId: string, userIds: string[]) {
  const uniqueUserIds = [...new Set(userIds)].filter(Boolean);
  await prisma.$transaction([
    prisma.banVoteJudgeUser.deleteMany({ where: { guildId } }),
    prisma.banVoteJudgeUser.createMany({
      data: uniqueUserIds.map((userId) => ({ guildId, userId })),
    }),
  ]);
}

export async function guildRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/config",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      return loadConfig(guildId);
    },
  );

  app.put(
    "/guilds/:guildId/config",
    { preHandler: [requireGuildAdmin] },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const parsed = configUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message ?? "Datos invalidos" });
      }
      const data = parsed.data;
      const {
        adminRoleIds,
        staffRoleIds,
        closeRoleIds,
        applicationReviewRoleIds,
        applicationAnnounceRoleIds,
        middlemanApplicationReviewRoleIds,
        middlemanApplicationAnnounceRoleIds,
        suggestionReviewRoleIds,
        banRoleIds,
        kickRoleIds,
        muteRoleIds,
        warnRoleIds,
        banVoteJudgeRoleIds,
        banVoteJudgeUserIds,
        ...fields
      } = data;

      if (adminRoleIds) await syncRoleTable("admin", guildId, adminRoleIds);
      if (staffRoleIds) await syncRoleTable("staff", guildId, staffRoleIds);
      if (closeRoleIds) await syncRoleTable("close", guildId, closeRoleIds);
      if (applicationReviewRoleIds)
        await syncRoleTable(
          "applicationReview",
          guildId,
          applicationReviewRoleIds,
        );
      if (applicationAnnounceRoleIds)
        await syncRoleTable(
          "applicationAnnounce",
          guildId,
          applicationAnnounceRoleIds,
        );
      if (middlemanApplicationReviewRoleIds)
        await syncRoleTable(
          "middlemanReview",
          guildId,
          middlemanApplicationReviewRoleIds,
        );
      if (middlemanApplicationAnnounceRoleIds)
        await syncRoleTable(
          "middlemanAnnounce",
          guildId,
          middlemanApplicationAnnounceRoleIds,
        );
      if (suggestionReviewRoleIds)
        await syncRoleTable(
          "suggestionReview",
          guildId,
          suggestionReviewRoleIds,
        );
      if (banRoleIds) await syncRoleTable("ban", guildId, banRoleIds);
      if (kickRoleIds) await syncRoleTable("kick", guildId, kickRoleIds);
      if (muteRoleIds) await syncRoleTable("mute", guildId, muteRoleIds);
      if (warnRoleIds) await syncRoleTable("warn", guildId, warnRoleIds);
      if (banVoteJudgeRoleIds)
        await syncRoleTable("banVoteJudge", guildId, banVoteJudgeRoleIds);
      if (banVoteJudgeUserIds)
        await syncBanVoteJudgeUsers(guildId, banVoteJudgeUserIds);

      if (Object.keys(fields).length > 0) {
        const updateData: Record<string, unknown> = { ...fields };
        if ("applicationQuestions" in updateData) {
          updateData.applicationQuestions =
            updateData.applicationQuestions === null
              ? Prisma.DbNull
              : (updateData.applicationQuestions as unknown[]);
        }
        if ("channelStyle" in updateData) {
          updateData.channelStyle =
            updateData.channelStyle === null
              ? Prisma.DbNull
              : updateData.channelStyle;
        }
        if ("messageLogIgnoreChannels" in updateData) {
          updateData.messageLogIgnoreChannels =
            updateData.messageLogIgnoreChannels === null
              ? Prisma.DbNull
              : updateData.messageLogIgnoreChannels;
        }
        if ("activityIgnoreChannels" in updateData) {
          updateData.activityIgnoreChannels =
            updateData.activityIgnoreChannels === null
              ? Prisma.DbNull
              : updateData.activityIgnoreChannels;
        }
        if ("moderationRateLimits" in updateData) {
          updateData.moderationRateLimits =
            updateData.moderationRateLimits === null
              ? Prisma.DbNull
              : updateData.moderationRateLimits;
        }
        if ("welcomeEmbed" in updateData) {
          updateData.welcomeEmbedJson = updateData.welcomeEmbed;
          delete updateData.welcomeEmbed;
        }
        if ("welcomeCard" in updateData) {
          updateData.welcomeCardJson = updateData.welcomeCard;
          delete updateData.welcomeCard;
        }
        if ("goodbyeEmbed" in updateData) {
          updateData.goodbyeEmbedJson = updateData.goodbyeEmbed;
          delete updateData.goodbyeEmbed;
        }
        if ("goodbyeCard" in updateData) {
          updateData.goodbyeCardJson = updateData.goodbyeCard;
          delete updateData.goodbyeCard;
        }
        if ("boostEmbed" in updateData) {
          updateData.boostEmbedJson = updateData.boostEmbed;
          delete updateData.boostEmbed;
        }
        if ("boostCard" in updateData) {
          updateData.boostCardJson = updateData.boostCard;
          delete updateData.boostCard;
        }
        await prisma.guild.update({
          where: { id: guildId },
          data: updateData,
        });
      }

      await prisma.auditLog
        .create({
          data: {
            guildId,
            actorId: request.session?.sub ?? null,
            action: "CONFIG_UPDATED",
            targetType: "GUILD",
            targetId: guildId,
            details: { fields: Object.keys(data) },
          },
        })
        .catch(() => undefined);

      const shouldApplyPermissions =
        Boolean(adminRoleIds) ||
        Boolean(staffRoleIds) ||
        Boolean(closeRoleIds) ||
        "panelChannelId" in fields ||
        "ticketCategoryId" in fields ||
        "transcriptChannelId" in fields;

      if (shouldApplyPermissions) {
        try {
          const { applyGuildPermissions } = await import(
            "@central-dev/bot/setup"
          );
          await applyGuildPermissions(guildId);
        } catch (err) {
          request.log.warn(
            { err, guildId },
            "Config guardada pero no se pudieron aplicar permisos en Discord",
          );
        }
      }

      {
        const accessToken = getDiscordAccessToken(request.session?.sub ?? "");
        if (accessToken) {
          try {
            const { syncApplicationCommandPermissions } = await import(
              "@central-dev/bot/commandPermissions"
            );
            const sync = await syncApplicationCommandPermissions(
              guildId,
              accessToken,
            );
            if (!sync.ok) {
              request.log.warn(
                { guildId, reason: sync.reason },
                "Config guardada pero no se sincronizaron permisos de comandos",
              );
            }
          } catch (err) {
            request.log.warn(
              { err, guildId },
              "Config guardada pero fallo el sync de permisos de comandos",
            );
          }
        } else {
          request.log.warn(
            { guildId },
            "Sin token OAuth fresco: vuelve a iniciar sesion para sincronizar quien ve los comandos",
          );
        }
      }

      return loadConfig(guildId);
    },
  );
}
