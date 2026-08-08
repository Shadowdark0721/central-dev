import { prisma } from "@central-dev/db";
import type { Appeal, AppealSanctionType } from "@central-dev/db";
import type { Guild, GuildMember } from "discord.js";
import type { TicketService } from "../tickets/TicketService.js";
import { logger } from "../../logger.js";

const APPEAL_REASON_LABEL = "Apelacion";

export class AppealService {
  constructor(private readonly ticketService: TicketService) {}

  private async ensureAppealReason(guildId: string): Promise<string | null> {
    const existing = await prisma.ticketReason.findFirst({
      where: { guildId, label: APPEAL_REASON_LABEL },
    });
    if (existing) {
      return existing.id;
    }
    try {
      const created = await prisma.ticketReason.create({
        data: {
          guildId,
          label: APPEAL_REASON_LABEL,
          description:
            "Apelacion de una sancion. El staff revisara el caso en este ticket.",
          enabled: true,
        },
      });
      return created.id;
    } catch (err) {
      logger.error(err, "No se pudo crear la razon de apelacion");
      const retry = await prisma.ticketReason.findFirst({
        where: { guildId, label: APPEAL_REASON_LABEL },
      });
      return retry?.id ?? null;
    }
  }

  async openAppeal(
    guild: Guild,
    member: GuildMember,
    sanctionType: AppealSanctionType,
    sanctionId: string | null,
    reason: string,
  ): Promise<{ ok: boolean; message: string; appealId?: string }> {
    const appeal = await prisma.appeal.create({
      data: {
        guildId: guild.id,
        userId: member.id,
        sanctionType,
        sanctionId,
        reason: reason.slice(0, 1500),
        status: "PENDING",
      },
    });
    const reasonId = await this.ensureAppealReason(guild.id);
    if (!reasonId) {
      await prisma.appeal
        .update({
          where: { id: appeal.id },
          data: { status: "REJECTED", decidedById: "system" },
        })
        .catch(() => undefined);
      return {
        ok: false,
        message: "No se pudo preparar el canal de apelacion. Avisa al staff.",
      };
    }
    let opened = false;
    try {
      await this.ticketService.open(guild, member, reasonId, async () => undefined);
      opened = true;
    } catch (err) {
      logger.error(err, "No se pudo abrir el ticket de apelacion");
    }
    if (!opened) {
      await prisma.appeal
        .update({
          where: { id: appeal.id },
          data: { status: "REJECTED", decidedById: "system" },
        })
        .catch(() => undefined);
      return {
        ok: false,
        message: "No se pudo abrir el ticket de apelacion. Avisa al staff.",
      };
    }
    await prisma.auditLog
      .create({
        data: {
          guildId: guild.id,
          actorId: member.id,
          action: "APPEAL_OPENED",
          targetType: "APPEAL",
          targetId: appeal.id,
          details: { sanctionType, reason },
        },
      })
      .catch(() => undefined);
    return { ok: true, message: "Tu apelacion se registro y se abrio un ticket.", appealId: appeal.id };
  }

  async hasPending(guildId: string, userId: string): Promise<boolean> {
    const count = await prisma.appeal.count({
      where: { guildId, userId, status: "PENDING" },
    });
    return count > 0;
  }

  async decide(
    guildId: string,
    appealId: string,
    actorId: string,
    decision: "APPROVED" | "REJECTED",
  ): Promise<{ ok: boolean; error?: string }> {
    const updated = await prisma.appeal.updateMany({
      where: { id: appealId, guildId, status: "PENDING" },
      data: { status: decision, decidedById: actorId, decidedAt: new Date() },
    });
    if (updated.count === 0) {
      return { ok: false, error: "Esa apelacion no esta pendiente." };
    }
    await prisma.auditLog
      .create({
        data: {
          guildId,
          actorId,
          action: decision === "APPROVED" ? "APPEAL_APPROVED" : "APPEAL_REJECTED",
          targetType: "APPEAL",
          targetId: appealId,
        },
      })
      .catch(() => undefined);
    return { ok: true };
  }

  async list(guildId: string): Promise<Appeal[]> {
    return prisma.appeal.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
    });
  }
}
