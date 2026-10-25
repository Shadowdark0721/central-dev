import { prisma } from "@central-dev/db";
import type { AiCapability } from "./AiPermissions.js";

function shortDate(date: Date): string {
  return date.toISOString().slice(0, 16).replace("T", " ");
}

export async function buildGuildData(
  guildId: string,
  capabilities: Iterable<AiCapability>,
): Promise<string | null> {
  const caps = new Set(capabilities);
  const sections: string[] = [];

  if (caps.has("tickets")) {
    const [open, claimed, latest] = await Promise.all([
      prisma.ticket.count({ where: { guildId, status: "OPEN" } }).catch(() => 0),
      prisma.ticket.count({ where: { guildId, status: "CLAIMED" } }).catch(() => 0),
      prisma.ticket
        .findMany({
          where: { guildId },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            number: true,
            status: true,
            reason: true,
            openerId: true,
            claimedById: true,
            createdAt: true,
          },
        })
        .catch(() => []),
    ]);
    const lines = latest.map(
      (ticket) =>
        `- #${ticket.number} ${ticket.status} | ${ticket.reason ?? "sin razon"} | abierto por <@${ticket.openerId}>${
          ticket.claimedById ? ` | lo atiende <@${ticket.claimedById}>` : ""
        } | ${shortDate(ticket.createdAt)}`,
    );
    sections.push(
      `Tickets: ${open} abiertos, ${claimed} reclamados.\nUltimos:${lines.length ? `\n${lines.join("\n")}` : " ninguno"}`,
    );
  }

  if (caps.has("economia")) {
    const [config, players, top] = await Promise.all([
      prisma.economyConfig.findUnique({ where: { guildId } }).catch(() => null),
      prisma.economyUser.count({ where: { guildId } }).catch(() => 0),
      prisma.economyUser
        .findMany({
          where: { guildId },
          orderBy: { wallet: "desc" },
          take: 5,
          select: { userId: true, wallet: true, bank: true, gems: true },
        })
        .catch(() => []),
    ]);
    const currency = config?.currencyName ?? "monedas";
    const gems = config?.gemName ?? "gemas";
    const lines = top.map(
      (row, index) =>
        `${index + 1}. <@${row.userId}>: ${row.wallet + row.bank} ${currency} (${row.wallet} en mano), ${row.gems} ${gems}`,
    );
    sections.push(
      `Economia: ${players} jugadores registrados. Top por saldo total:${lines.length ? `\n${lines.join("\n")}` : " sin datos"}`,
    );
  }

  if (caps.has("postulaciones")) {
    const [pending, counts] = await Promise.all([
      prisma.application
        .findMany({
          where: { guildId, status: "PENDING" },
          orderBy: { createdAt: "asc" },
          take: 5,
          select: { userId: true, reasonLabel: true, createdAt: true },
        })
        .catch(() => []),
      prisma.application
        .groupBy({ by: ["status"], where: { guildId }, _count: { _all: true } })
        .catch(() => []),
    ]);
    const totals = counts
      .map((row) => `${row.status}: ${row._count._all}`)
      .join(", ");
    const lines = pending.map(
      (row) =>
        `- <@${row.userId}> | ${row.reasonLabel} | ${shortDate(row.createdAt)}`,
    );
    sections.push(
      `Postulaciones: ${totals || "sin datos"}.\nPendientes mas viejas:${lines.length ? `\n${lines.join("\n")}` : " ninguna"}`,
    );
  }

  if (sections.length === 0) return null;
  return sections.join("\n\n");
}

const DATA_HINT =
  /\b(ticket|tickets|resumen|econom|moneda|coins|gemas|plata|saldo|balance|ranking|postulaci|postulante|staff|abierto|cerrado)\b/i;

export function looksLikeDataQuestion(text: string): boolean {
  return DATA_HINT.test(text);
}
