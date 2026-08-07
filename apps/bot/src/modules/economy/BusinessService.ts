import { prisma } from "@central-dev/db";
import type {
  EconomyBusiness,
  EconomyBusinessDefinition,
} from "@central-dev/db";
import { EconomyError } from "./EconomyService.js";
import type { EconomyService } from "./EconomyService.js";

export interface BusinessListResult {
  definitions: (EconomyBusinessDefinition & {
    owned?: {
      level: number;
      nextPayoutAt: Date | null;
    } | null;
  })[];
  owned: (EconomyBusiness & { definition: EconomyBusinessDefinition })[];
}

export class BusinessService {
  constructor(private readonly economy: EconomyService) {}

  private async ownerId(guildId: string, userId: string): Promise<string> {
    const user = await this.economy.ensureUser(guildId, userId);
    return user.id;
  }

  async sweep(
    guildId: string,
    userId: string,
  ): Promise<{ businesses: number; total: number }> {
    const ownerId = await this.ownerId(guildId, userId);
    const now = Date.now();
    const pending = await prisma.economyBusiness.findMany({
      where: {
        guildId,
        ownerId,
        nextPayoutAt: { lte: new Date(now) },
      },
      include: { definition: true },
    });
    let total = 0;
    for (const business of pending) {
      const interval = business.definition.payoutIntervalMs;
      const basePayout = business.definition.basePayout * business.level;
      const next = business.nextPayoutAt?.getTime() ?? now;
      const cycles = Math.max(1, Math.floor((now - next) / interval) + 1);
      const amount = basePayout * cycles;
      if (amount > 0) {
        await this.economy
          .grant(guildId, userId, amount, "COINS", "BUSINESS_PAYOUT", {
            business: business.definition.name,
            level: business.level,
            cycles,
          })
          .catch(() => undefined);
        total += amount;
      }
      await prisma.economyBusiness
        .update({
          where: { id: business.id },
          data: {
            lastPayoutAt: new Date(now),
            nextPayoutAt: new Date(next + interval * cycles),
          },
        })
        .catch(() => undefined);
    }
    return { businesses: pending.length, total };
  }

  async list(guildId: string, userId: string): Promise<BusinessListResult> {
    await this.sweep(guildId, userId);
    const ownerId = await this.ownerId(guildId, userId);
    const [definitions, owned] = await Promise.all([
      prisma.economyBusinessDefinition.findMany({
        where: { guildId, enabled: true },
        orderBy: { baseCost: "asc" },
      }),
      prisma.economyBusiness.findMany({
        where: { guildId, ownerId },
        include: { definition: true },
      }),
    ]);
    const ownedByDefinition = new Map(
      owned.map((entry) => [entry.definitionId, entry]),
    );
    return {
      definitions: definitions.map((definition) => ({
        ...definition,
        owned: ownedByDefinition.get(definition.id)
          ? {
              level: ownedByDefinition.get(definition.id)!.level,
              nextPayoutAt: ownedByDefinition.get(definition.id)!.nextPayoutAt,
            }
          : null,
      })),
      owned,
    };
  }

  async buy(guildId: string, userId: string, definitionId: string): Promise<string> {
    const definition = await prisma.economyBusinessDefinition.findUnique({
      where: { id: definitionId },
    });
    if (!definition || !definition.enabled) {
      throw new EconomyError("Ese negocio no existe o esta desactivado.");
    }
    const ownerId = await this.ownerId(guildId, userId);
    const existing = await prisma.economyBusiness.findUnique({
      where: {
        guildId_ownerId_definitionId: { guildId, ownerId, definitionId },
      },
    });
    if (existing) {
      throw new EconomyError("Ya tenes ese negocio. Usa upgrade para mejorarlo.");
    }
    await this.economy.debit(guildId, userId, definition.baseCost, "SHOP_BUY", {
      business: definition.name,
    });
    await prisma.economyBusiness.create({
      data: {
        guildId,
        ownerId,
        definitionId,
        level: 1,
        nextPayoutAt: new Date(Date.now() + definition.payoutIntervalMs),
      },
    });
    return `Compraste **${definition.name}** por ${definition.baseCost}. Genera ${definition.basePayout} por ciclo.`;
  }

  async upgrade(
    guildId: string,
    userId: string,
    definitionId: string,
  ): Promise<string> {
    const ownerId = await this.ownerId(guildId, userId);
    const owned = await prisma.economyBusiness.findUnique({
      where: {
        guildId_ownerId_definitionId: { guildId, ownerId, definitionId },
      },
      include: { definition: true },
    });
    if (!owned) {
      throw new EconomyError("No tenes ese negocio. Compralo primero.");
    }
    if (owned.level >= owned.definition.maxLevel) {
      throw new EconomyError("Ese negocio ya esta en nivel maximo.");
    }
    const cost = owned.definition.baseCost * owned.level;
    await this.economy.debit(guildId, userId, cost, "SHOP_BUY", {
      business: owned.definition.name,
      upgrade: true,
    });
    await prisma.economyBusiness.update({
      where: { id: owned.id },
      data: { level: { increment: 1 } },
    });
    return `**${owned.definition.name}** subio a nivel ${owned.level + 1} por ${cost}.`;
  }
}
