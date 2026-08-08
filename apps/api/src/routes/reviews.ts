import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type { StaffProfileDTO, StaffProfileListDTO } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

interface MemberProfile {
  userName: string | null;
  userAvatarUrl: string | null;
  badges: string[];
}

function collectBadges(
  roles: Iterable<{ id: string }>,
  roleKind: Map<string, string>,
): string[] {
  const badges = new Set<string>();
  for (const role of roles) {
    const kind = roleKind.get(role.id);
    if (kind) {
      badges.add(kind);
    }
  }
  return [...badges];
}

export async function reviewRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/staff",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const [reviews, tickets, adminRoles, staffRoles, closeRoles] =
        await Promise.all([
          prisma.ticketReview.findMany({
            where: { guildId },
            orderBy: { createdAt: "desc" },
          }),
          prisma.ticket.findMany({
            where: { guildId },
            select: { id: true, claimedById: true, reason: true, number: true },
          }),
          prisma.adminRole.findMany({
            where: { guildId },
            select: { roleId: true },
          }),
          prisma.staffRole.findMany({
            where: { guildId },
            select: { roleId: true },
          }),
          prisma.closeRole.findMany({
            where: { guildId },
            select: { roleId: true },
          }),
        ]);

      const roleKind = new Map<string, string>();
      for (const row of adminRoles) roleKind.set(row.roleId, "Admin");
      for (const row of staffRoles) roleKind.set(row.roleId, "Staff");
      for (const row of closeRoles) roleKind.set(row.roleId, "Cierre");
      const configuredRoleIds = new Set(roleKind.keys());

      const candidateIds = new Set<string>([
        ...reviews.map((review) => review.staffId),
        ...tickets
          .map((ticket) => ticket.claimedById)
          .filter((id): id is string => Boolean(id)),
      ]);

      const ticketLabels = new Map<string, string>();
      for (const ticket of tickets) {
        ticketLabels.set(
          ticket.id,
          `${ticket.reason ?? "Ticket"} #${ticket.number}`,
        );
      }

      const profiles = new Map<string, MemberProfile>();
      let botAvailable = false;
      try {
        const { getClient } = await import("@central-dev/bot/clientStore");
        const client = getClient();
        const guild = await client.guilds.fetch(guildId);
        botAvailable = true;
        if (configuredRoleIds.size > 0) {
          try {
            const members = await guild.members.fetch();
            for (const member of members.values()) {
              const badges = collectBadges(member.roles.cache.values(), roleKind);
              if (badges.length > 0) {
                candidateIds.add(member.id);
              }
              profiles.set(member.id, {
                userName: member.displayName,
                userAvatarUrl: member.displayAvatarURL({ size: 64 }),
                badges,
              });
            }
          } catch {
            for (const member of guild.members.cache.values()) {
              if (collectBadges(member.roles.cache.values(), roleKind).length > 0) {
                candidateIds.add(member.id);
              }
            }
          }
        }
      } catch {
        void 0;
      }

      if (candidateIds.size === 0) {
        return { items: [] } as StaffProfileListDTO;
      }

      const missing = [...candidateIds].filter((id) => !profiles.has(id));
      if (botAvailable && missing.length > 0) {
        try {
          const { getClient } = await import("@central-dev/bot/clientStore");
          const client = getClient();
          const guild = await client.guilds.fetch(guildId);
          const fetched = await guild.members.fetch({ user: missing });
          for (const member of fetched.values()) {
            profiles.set(member.id, {
              userName: member.displayName,
              userAvatarUrl: member.displayAvatarURL({ size: 64 }),
              badges: collectBadges(member.roles.cache.values(), roleKind),
            });
          }
        } catch {
          void 0;
        }
      }

      const ticketIds = tickets.map((ticket) => ticket.id);
      const authors = await prisma.ticketMessage.findMany({
        where: { ticketId: { in: ticketIds } },
        select: { ticketId: true, authorId: true },
        distinct: ["ticketId", "authorId"],
      });

      const attended = new Map<string, Set<string>>();
      for (const ticket of tickets) {
        if (!ticket.claimedById || !candidateIds.has(ticket.claimedById)) {
          continue;
        }
        const set = attended.get(ticket.claimedById) ?? new Set<string>();
        set.add(ticket.id);
        attended.set(ticket.claimedById, set);
      }
      for (const message of authors) {
        if (!candidateIds.has(message.authorId)) {
          continue;
        }
        const set = attended.get(message.authorId) ?? new Set<string>();
        set.add(message.ticketId);
        attended.set(message.authorId, set);
      }

      const items: StaffProfileDTO[] = [];
      for (const staffId of candidateIds) {
        const staffReviews = reviews.filter(
          (review) => review.staffId === staffId,
        );
        const distribution: Record<string, number> = {
          "1": 0,
          "2": 0,
          "3": 0,
          "4": 0,
          "5": 0,
        };
        for (const review of staffReviews) {
          distribution[String(review.rating)] =
            (distribution[String(review.rating)] ?? 0) + 1;
        }
        const average =
          staffReviews.length > 0
            ? staffReviews.reduce((sum, review) => sum + review.rating, 0) /
              staffReviews.length
            : null;
        const profile = profiles.get(staffId);
        items.push({
          staffId,
          userName: profile?.userName ?? null,
          userAvatarUrl: profile?.userAvatarUrl ?? null,
          badges: profile?.badges ?? [],
          ticketsAttended: attended.get(staffId)?.size ?? 0,
          reviewCount: staffReviews.length,
          average: average === null ? null : Math.round(average * 100) / 100,
          distribution,
          recentReviews: staffReviews.slice(0, 10).map((review) => ({
            id: review.id,
            ticketId: review.ticketId,
            ticketLabel: ticketLabels.get(review.ticketId) ?? null,
            rating: review.rating,
            comment: review.comment,
            createdAt: review.createdAt.toISOString(),
          })),
        });
      }
      items.sort(
        (a, b) =>
          b.ticketsAttended - a.ticketsAttended ||
          (b.average ?? 0) - (a.average ?? 0),
      );
      return { items } as StaffProfileListDTO;
    },
  );
}
