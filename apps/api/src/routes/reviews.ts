import type { FastifyInstance } from "fastify";
import { prisma } from "@central-dev/db";
import type { StaffProfileDTO, StaffProfileListDTO } from "@central-dev/shared";
import { requireGuildAdmin } from "../plugins/auth.js";

export async function reviewRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/guilds/:guildId/staff",
    { preHandler: [requireGuildAdmin] },
    async (request) => {
      const { guildId } = request.params as { guildId: string };
      const [reviews, tickets] = await Promise.all([
        prisma.ticketReview.findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
        }),
        prisma.ticket.findMany({
          where: { guildId },
          select: { id: true, claimedById: true },
        }),
      ]);
      const ticketIds = tickets.map((ticket) => ticket.id);
      const authors = await prisma.ticketMessage.findMany({
        where: { ticketId: { in: ticketIds } },
        select: { ticketId: true, authorId: true },
        distinct: ["ticketId", "authorId"],
      });

      const attended = new Map<string, Set<string>>();
      for (const ticket of tickets) {
        if (!ticket.claimedById) continue;
        const set = attended.get(ticket.claimedById) ?? new Set<string>();
        set.add(ticket.id);
        attended.set(ticket.claimedById, set);
      }
      for (const message of authors) {
        const set = attended.get(message.authorId) ?? new Set<string>();
        set.add(message.ticketId);
        attended.set(message.authorId, set);
      }

      const staffIds = new Set<string>([
        ...reviews.map((review) => review.staffId),
        ...attended.keys(),
      ]);
      const items: StaffProfileDTO[] = [];
      for (const staffId of staffIds) {
        const staffReviews = reviews.filter(
          (review) => review.staffId === staffId,
        );
        const distribution: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
        for (const review of staffReviews) {
          distribution[String(review.rating)] =
            (distribution[String(review.rating)] ?? 0) + 1;
        }
        const average =
          staffReviews.length > 0
            ? staffReviews.reduce((sum, review) => sum + review.rating, 0) /
              staffReviews.length
            : null;
        items.push({
          staffId,
          ticketsAttended: attended.get(staffId)?.size ?? 0,
          reviewCount: staffReviews.length,
          average: average === null ? null : Math.round(average * 100) / 100,
          distribution,
          recentReviews: staffReviews.slice(0, 10).map((review) => ({
            id: review.id,
            ticketId: review.ticketId,
            rating: review.rating,
            comment: review.comment,
            createdAt: review.createdAt.toISOString(),
          })),
        });
      }
      items.sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
      return { items } as StaffProfileListDTO;
    },
  );
}
