import { prisma } from "@central-dev/db";
import type { EconomyItem } from "@central-dev/db";
import { PermissionFlagsBits, type Guild, type GuildMember } from "discord.js";
import { getClient } from "../../clientStore.js";
import { EconomyError } from "./EconomyService.js";
import type { EconomyService } from "./EconomyService.js";

interface BoostEntry {
  type: string;
  value: number;
  expiresAt: number;
}

export class ShopService {
  private boosters = new Map<string, BoostEntry[]>();

  constructor(private readonly economyService: EconomyService) {}

  async list(
    guildId: string,
  ): Promise<{ item: EconomyItem; owned: number }[]> {
    const items = await prisma.economyItem.findMany({
      where: { guildId, enabled: true },
      orderBy: [{ priceCoins: "asc" }, { priceGems: "asc" }],
    });
    const inventory = await prisma.economyInventory.findMany({
      where: { guildId },
      select: { itemId: true, quantity: true },
    });
    const ownedBy = new Map<string, number>();
    for (const entry of inventory) {
      ownedBy.set(entry.itemId, (ownedBy.get(entry.itemId) ?? 0) + entry.quantity);
    }
    return items.map((item) => ({
      item,
      owned: ownedBy.get(item.id) ?? 0,
    }));
  }

  async getInventory(
    guildId: string,
    userId: string,
  ): Promise<
    {
      itemId: string;
      name: string;
      description: string | null;
      rarity: string;
      category: string;
      sellPrice: number;
      maxOwned: number;
      quantity: number;
    }[]
  > {
    const rows = await prisma.economyInventory.findMany({
      where: { guildId, userId, quantity: { gt: 0 } },
      include: { item: true },
      orderBy: { item: { name: "asc" } },
    });
    return rows.map((row) => ({
      itemId: row.itemId,
      name: row.item.name,
      description: row.item.description,
      rarity: row.item.rarity,
      category: row.item.category,
      sellPrice: row.item.sellPrice,
      maxOwned: row.item.maxOwned,
      quantity: row.quantity,
    }));
  }

  private async loadItem(guildId: string, itemId: string): Promise<EconomyItem> {
    const item = await prisma.economyItem.findFirst({
      where: { id: itemId, guildId },
    });
    if (!item || !item.enabled) {
      throw new EconomyError("Ese item no existe o no esta a la venta.");
    }
    return item;
  }

  private async canAssignRole(
    guild: Guild,
    member: GuildMember,
    roleId: string,
  ): Promise<boolean> {
    const botMember = guild.members.me;
    if (!botMember) {
      return false;
    }
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return false;
    }
    const targetRole = guild.roles.cache.get(roleId) ?? (await guild.roles.fetch(roleId).catch(() => null));
    if (!targetRole) {
      return false;
    }
    if (targetRole.managed) {
      return false;
    }
    if (member.roles.cache.has(roleId)) {
      return true;
    }
    return targetRole.position < botMember.roles.highest.position;
  }

  private randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  private async openBox(
    guildId: string,
    userId: string,
    box: EconomyItem,
  ): Promise<{ message: string }> {
    const roll = Math.random();
    if (roll < 0.55) {
      const coins = this.randomInt(150, 900);
      const result = await this.economyService.credit(
        guildId,
        userId,
        coins,
        "GAME_WIN",
        { source: "LUCKY_BOX", box: box.name },
      );
      return {
        message: `La caja se abrio y encontraste ${coins} monedas (saldo: ${result.balance}).`,
      };
    }
    if (roll < 0.85) {
      const catalog = await prisma.economyItem.findMany({
        where: { guildId, enabled: true },
      });
      const prize = catalog[this.randomInt(0, Math.max(0, catalog.length - 1))];
      if (prize) {
        await this.grantItem(guildId, userId, prize.id, 1);
        return {
          message: `La caja se abrio y dentro habia un item: ${prize.name}.`,
        };
      }
    }
    const gems = this.randomInt(10, 60);
    const result = await this.economyService.grant(
      guildId,
      userId,
      gems,
      "GEMS",
      "GEM_REWARD",
      { source: "LUCKY_BOX", box: box.name },
    );
    return {
      message: `La caja se abrio y encontraste ${gems} gemas (saldo: ${result.balance}).`,
    };
  }

  async buy(
    guild: Guild,
    member: GuildMember,
    itemId: string,
    qty = 1,
  ): Promise<{ ok: boolean; message: string }> {
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, message: "Cantidad invalida (1-99)." };
    }
    const guildId = guild.id;
    const userId = member.id;
    const item = await this.loadItem(guildId, itemId);
    if (qty > 1 && (item.category === "ROLE" || item.category === "LUCKY_BOX")) {
      return {
        ok: false,
        message: `${item.name} solo se puede comprar de a uno.`,
      };
    }

    const current = await prisma.economyInventory.findUnique({
      where: { guildId_userId_itemId: { guildId, userId, itemId } },
    });
    const owned = current?.quantity ?? 0;
    if (owned + qty > item.maxOwned) {
      return {
        ok: false,
        message: `No podes tener mas de ${item.maxOwned} de ${item.name}.`,
      };
    }
    if (item.stock !== null && item.stock < qty) {
      return { ok: false, message: `${item.name} esta agotado en el shop.` };
    }
    if (item.category === "ROLE" && item.roleId) {
      if (!(await this.canAssignRole(guild, member, item.roleId))) {
        return {
          ok: false,
          message:
            "El bot no puede asignar ese rol: falta ManageRoles o el rol del bot esta por debajo.",
        };
      }
    }

    const totalCoins = item.priceCoins * qty;
    const totalGems = item.priceGems * qty;
    try {
      if (totalCoins > 0) {
        await this.economyService.spend(
          guildId,
          userId,
          totalCoins,
          "COINS",
          "SHOP_BUY",
          { itemId, name: item.name, qty },
        );
      }
      if (totalGems > 0) {
        await this.economyService.spend(
          guildId,
          userId,
          totalGems,
          "GEMS",
          "SHOP_BUY",
          { itemId, name: item.name, qty },
        );
      }
    } catch (err) {
      if (err instanceof EconomyError) {
        return { ok: false, message: err.message };
      }
      throw err;
    }

    try {
      if (item.category === "ROLE" && item.roleId) {
        await member.roles.add(item.roleId).catch(async () => {
          if (totalCoins > 0) {
            await this.economyService.credit(
              guildId,
              userId,
              totalCoins,
              "REFUND",
              { itemId, reason: "rol_no_asignable" },
            ).catch(() => undefined);
          }
          if (totalGems > 0) {
            await this.economyService.grant(
              guildId,
              userId,
              totalGems,
              "GEMS",
              "REFUND",
              { itemId, reason: "rol_no_asignable" },
            ).catch(() => undefined);
          }
          throw new EconomyError("No se pudo asignar el rol. Se devolvio el pago.");
        });
        return { ok: true, message: `Compraste ${item.name} y se te asigno el rol.` };
      }
      if (item.category === "LUCKY_BOX") {
        const boxResult = await this.openBox(guildId, userId, item);
        if (item.stock !== null) {
          await prisma.economyItem
            .update({
              where: { id: item.id },
              data: { stock: { decrement: qty } },
            })
            .catch(() => undefined);
        }
        return { ok: true, message: boxResult.message };
      }
      await prisma.economyInventory.upsert({
        where: { guildId_userId_itemId: { guildId, userId, itemId } },
        update: { quantity: { increment: qty } },
        create: { guildId, userId, itemId, quantity: qty },
      });
      if (item.stock !== null) {
        await prisma.economyItem
          .update({ where: { id: item.id }, data: { stock: { decrement: qty } } })
          .catch(() => undefined);
      }
      return {
        ok: true,
        message: `Compraste ${qty}x ${item.name} por ${totalCoins} monedas${totalGems > 0 ? ` y ${totalGems} gemas` : ""}.`,
      };
    } catch (err) {
      if (err instanceof EconomyError) {
        return { ok: false, message: err.message };
      }
      throw err;
    }
  }

  async sell(
    guildId: string,
    userId: string,
    itemId: string,
    qty = 1,
  ): Promise<{ ok: boolean; message: string }> {
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, message: "Cantidad invalida (1-99)." };
    }
    const item = await this.loadItem(guildId, itemId);
    if (item.sellPrice <= 0) {
      return { ok: false, message: `${item.name} no se puede vender.` };
    }
    const row = await prisma.economyInventory.findUnique({
      where: { guildId_userId_itemId: { guildId, userId, itemId } },
    });
    if (!row || row.quantity < qty) {
      return { ok: false, message: `No tenes ${qty}x ${item.name} para vender.` };
    }
    await prisma.economyInventory
      .update({
        where: { id: row.id },
        data: { quantity: { decrement: qty } },
      })
      .catch(() => undefined);
    const total = item.sellPrice * qty;
    const result = await this.economyService.credit(
      guildId,
      userId,
      total,
      "SHOP_SELL",
      { itemId, name: item.name, qty },
    );
    return {
      ok: true,
      message: `Vendiste ${qty}x ${item.name} por ${total} monedas (saldo: ${result.balance}).`,
    };
  }

  async use(
    guildId: string,
    userId: string,
    itemId: string,
  ): Promise<{ ok: boolean; message: string }> {
    const item = await this.loadItem(guildId, itemId);
    const row = await prisma.economyInventory.findUnique({
      where: { guildId_userId_itemId: { guildId, userId, itemId } },
    });
    if (!row || row.quantity < 1) {
      return { ok: false, message: `No tenes ${item.name} en tu inventario.` };
    }
    await prisma.economyInventory
      .update({
        where: { id: row.id },
        data: { quantity: { decrement: 1 } },
      })
      .catch(() => undefined);

    const effect = (item.effect ?? null) as {
      type?: string;
      value?: number;
      durationMs?: number;
    } | null;
    if (effect?.type === "COINS" && typeof effect.value === "number") {
      const result = await this.economyService.credit(
        guildId,
        userId,
        effect.value,
        "ITEM_USE",
        { itemId, name: item.name, effect: effect.type },
      );
      return {
        ok: true,
        message: `Usaste ${item.name} y ganaste ${effect.value} monedas (saldo: ${result.balance}).`,
      };
    }
    if (
      effect?.type === "LUCK_BOOST" ||
      effect?.type === "XP_BOOST" ||
      effect?.type === "FISHING_BOOST"
    ) {
      const key = `${guildId}:${userId}`;
      const boost: BoostEntry = {
        type: effect.type,
        value: effect.value ?? 0,
        expiresAt: Date.now() + (effect.durationMs ?? 3600_000),
      };
      const list = (this.boosters.get(key) ?? []).filter(
        (entry) => entry.expiresAt > Date.now(),
      );
      list.push(boost);
      this.boosters.set(key, list);
      const minutes = Math.round((effect.durationMs ?? 3600_000) / 60_000);
      return {
        ok: true,
        message: `Usaste ${item.name}: boost de ${effect.type} activo por ${minutes} min.`,
      };
    }
    await this.logUse(guildId, userId, itemId, item.name);
    return { ok: true, message: `Usaste ${item.name}.` };
  }

  private async logUse(
    guildId: string,
    userId: string,
    itemId: string,
    name: string,
    effect?: string,
  ): Promise<void> {
    const user = await prisma.economyUser
      .findUnique({
        where: { guildId_userId: { guildId, userId } },
      })
      .catch(() => null);
    await prisma.economyTransaction
      .create({
        data: {
          guildId,
          userId,
          type: "ITEM_USE",
          currency: "COINS",
          amount: 0,
          balanceAfter: user?.wallet ?? 0,
          meta: effect ? { itemId, name, effect } : { itemId, name },
        },
      })
      .catch(() => undefined);
  }

  getActiveBoost(
    guildId: string,
    userId: string,
    type: string,
  ): number | null {
    const list = this.boosters.get(`${guildId}:${userId}`);
    if (!list) {
      return null;
    }
    const now = Date.now();
    const entry = list.find(
      (boost) => boost.type === type && boost.expiresAt > now,
    );
    return entry ? entry.value : null;
  }

  async grantItem(
    guildId: string,
    userId: string,
    itemId: string,
    qty = 1,
  ): Promise<{ ok: boolean; message: string }> {
    const item = await this.loadItem(guildId, itemId);
    await prisma.economyInventory.upsert({
      where: { guildId_userId_itemId: { guildId, userId, itemId } },
      update: { quantity: { increment: qty } },
      create: { guildId, userId, itemId, quantity: qty },
    });
    return { ok: true, message: `Te dieron ${qty}x ${item.name}.` };
  }

  async takeItem(
    guildId: string,
    userId: string,
    itemId: string,
    qty = 1,
  ): Promise<{ ok: boolean; message: string }> {
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, message: "Cantidad invalida (1-99)." };
    }
    const item = await prisma.economyItem.findFirst({
      where: { id: itemId, guildId },
    });
    if (!item) {
      return { ok: false, message: "Ese item no existe en este servidor." };
    }
    const row = await prisma.economyInventory.findUnique({
      where: { guildId_userId_itemId: { guildId, userId, itemId } },
    });
    if (!row || row.quantity < qty) {
      return {
        ok: false,
        message: `No tiene ${qty}x ${item.name} en el inventario.`,
      };
    }
    await prisma.economyInventory
      .update({
        where: { id: row.id },
        data: { quantity: { decrement: qty } },
      })
      .catch(() => undefined);
    await prisma.economyTransaction
      .create({
        data: {
          guildId,
          userId,
          type: "ADMIN_REVOKE",
          currency: "COINS",
          amount: 0,
          balanceAfter: 0,
          meta: { itemId, name: item.name, qty, action: "item_take" },
        },
      })
      .catch(() => undefined);
    return { ok: true, message: `Le quitaste ${qty}x ${item.name}.` };
  }
}
