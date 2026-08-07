import type { FastifyInstance } from "fastify";
import { prisma, Prisma } from "@central-dev/db";
import {
  configUpdateSchema,
  resolveApplicationImageUrls,
  type GuildChannelStyle,
} from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";
import { getDiscordAccessToken } from "../services/discordTokenStore.js";

async function loadConfig(guildId: string) {
  const guild = await prisma.guild.upsert({
    where: { id: guildId },
    update: {},
    create: { id: guildId },
  });
  const [adminRoles, staffRoles, closeRoles, applicationReviewRoles, applicationAnnounceRoles] =
    await Promise.all([
      prisma.adminRole.findMany({ where: { guildId } }),
      prisma.staffRole.findMany({ where: { guildId } }),
      prisma.closeRole.findMany({ where: { guildId } }),
      prisma.applicationReviewRole.findMany({ where: { guildId } }),
      prisma.applicationAnnounceRole.findMany({ where: { guildId } }),
    ]);
  const images = resolveApplicationImageUrls(guild);
  return {
    ...guild,
    applicationAcceptImageUrl: images.accept,
    applicationRejectImageUrl: images.reject,
    applicationReceivedImageUrl: images.received,
    applicationWelcomeImageUrl: images.welcome,
    channelStyle:
      guild.channelStyle && typeof guild.channelStyle === "object"
        ? (guild.channelStyle as unknown as GuildChannelStyle)
        : null,
    adminRoleIds: adminRoles.map((role) => role.roleId),
    staffRoleIds: staffRoles.map((role) => role.roleId),
    closeRoleIds: closeRoles.map((role) => role.roleId),
    applicationReviewRoleIds: applicationReviewRoles.map((role) => role.roleId),
    applicationAnnounceRoleIds: applicationAnnounceRoles.map(
      (role) => role.roleId,
    ),
  };
}

async function syncRoleTable(
  kind: "admin" | "staff" | "close" | "applicationReview" | "applicationAnnounce",
  guildId: string,
  roleIds: string[],
) {
  const uniqueRoleIds = [...new Set(roleIds)].filter(Boolean);
  if (kind === "admin") {
    await prisma.$transaction([
      prisma.adminRole.deleteMany({ where: { guildId } }),
      prisma.adminRole.createMany({
        data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
      }),
    ]);
    return;
  }
  if (kind === "staff") {
    await prisma.$transaction([
      prisma.staffRole.deleteMany({ where: { guildId } }),
      prisma.staffRole.createMany({
        data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
      }),
    ]);
    return;
  }
  if (kind === "close") {
    await prisma.$transaction([
      prisma.closeRole.deleteMany({ where: { guildId } }),
      prisma.closeRole.createMany({
        data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
      }),
    ]);
    return;
  }
  if (kind === "applicationReview") {
    await prisma.$transaction([
      prisma.applicationReviewRole.deleteMany({ where: { guildId } }),
      prisma.applicationReviewRole.createMany({
        data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
      }),
    ]);
    return;
  }
  await prisma.$transaction([
    prisma.applicationAnnounceRole.deleteMany({ where: { guildId } }),
    prisma.applicationAnnounceRole.createMany({
      data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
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
        ...fields
      } = data;

      if (adminRoleIds) await syncRoleTable("admin", guildId, adminRoleIds);
      if (staffRoleIds) await syncRoleTable("staff", guildId, staffRoleIds);
      if (closeRoleIds) await syncRoleTable("close", guildId, closeRoleIds);
      if (applicationReviewRoleIds)
        await syncRoleTable("applicationReview", guildId, applicationReviewRoleIds);
      if (applicationAnnounceRoleIds)
        await syncRoleTable("applicationAnnounce", guildId, applicationAnnounceRoleIds);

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
        await prisma.guild.update({
          where: { id: guildId },
          data: updateData,
        });
      }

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

      if (applicationReviewRoleIds || applicationAnnounceRoleIds) {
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
                "Config guardada pero no se sincronizaron permisos de comandos de postulacion",
              );
            }
          } catch (err) {
            request.log.warn(
              { err, guildId },
              "Config guardada pero fallo el sync de comandos de postulacion",
            );
          }
        } else {
          request.log.warn(
            { guildId },
            "Sin token OAuth fresco: vuelve a iniciar sesion para sincronizar quien ve los comandos de postulacion",
          );
        }
      }

      return loadConfig(guildId);
    },
  );
}
