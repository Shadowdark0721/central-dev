import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import { configUpdateSchema } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function guildRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/config",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const guild = await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      });
      const adminRoles = await prisma.adminRole.findMany({
        where: { guildId },
      });
      return { ...guild, adminRoleIds: adminRoles.map((role) => role.roleId) };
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
      const { adminRoleIds, ...fields } = data;

      if (adminRoleIds) {
        const uniqueRoleIds = [...new Set(adminRoleIds)].filter(Boolean);
        await prisma.$transaction([
          prisma.adminRole.deleteMany({ where: { guildId } }),
          prisma.adminRole.createMany({
            data: uniqueRoleIds.map((roleId) => ({ guildId, roleId })),
          }),
        ]);
      }

      const guild = await prisma.guild.update({
        where: { id: guildId },
        data: fields,
      });
      const adminRoles = await prisma.adminRole.findMany({
        where: { guildId },
      });
      return { ...guild, adminRoleIds: adminRoles.map((role) => role.roleId) };
    },
  );
}
