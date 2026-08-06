import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { configUpdateSchema } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

async function loadConfig(guildId: string) {
  const guild = await prisma.guild.upsert({
    where: { id: guildId },
    update: {},
    create: { id: guildId },
  });
  const [adminRoles, staffRoles, closeRoles] = await Promise.all([
    prisma.adminRole.findMany({ where: { guildId } }),
    prisma.staffRole.findMany({ where: { guildId } }),
    prisma.closeRole.findMany({ where: { guildId } }),
  ]);
  return {
    ...guild,
    adminRoleIds: adminRoles.map((role) => role.roleId),
    staffRoleIds: staffRoles.map((role) => role.roleId),
    closeRoleIds: closeRoles.map((role) => role.roleId),
  };
}

async function syncRoleTable(
  kind: "admin" | "staff" | "close",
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
  await prisma.$transaction([
    prisma.closeRole.deleteMany({ where: { guildId } }),
    prisma.closeRole.createMany({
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
      const { adminRoleIds, staffRoleIds, closeRoleIds, ...fields } = data;

      if (adminRoleIds) await syncRoleTable("admin", guildId, adminRoleIds);
      if (staffRoleIds) await syncRoleTable("staff", guildId, staffRoleIds);
      if (closeRoleIds) await syncRoleTable("close", guildId, closeRoleIds);

      if (Object.keys(fields).length > 0) {
        await prisma.guild.update({
          where: { id: guildId },
          data: fields,
        });
      }

      return loadConfig(guildId);
    },
  );
}
