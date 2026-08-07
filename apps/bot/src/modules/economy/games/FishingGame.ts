import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { prisma } from "@central-dev/db";
import type { EconomyFish } from "@central-dev/db";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  RARITY_COLORS,
  SUCCESS_COLOR,
  type Rarity,
} from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const FISH_WINDOW_MS = 3000;
const BITE_DELAY_MIN_MS = 2000;
const BITE_DELAY_MAX_MS = 6000;

const RARITY_WEIGHTS: [Rarity, number][] = [
  ["COMMON", 45],
  ["UNCOMMON", 30],
  ["RARE", 15],
  ["EPIC", 7],
  ["LEGENDARY", 2.5],
  ["MYTHIC", 0.5],
];

interface FishingCatch {
  fishId: string;
  name: string;
  rarity: Rarity;
  length: number;
  weight: number;
  baseValue: number;
}

interface FishingState {
  phase: "waiting" | "bitten" | "caught";
  biteAt: number;
  windowEndsAt: number;
  catch?: FishingCatch;
}

function pickFish(fishes: EconomyFish[]): EconomyFish {
  const pool = fishes.filter((fish) => fish.enabled);
  const byRarity = new Map<Rarity, EconomyFish[]>();
  for (const fish of pool) {
    const rarity = fish.rarity as Rarity;
    const list = byRarity.get(rarity) ?? [];
    list.push(fish);
    byRarity.set(rarity, list);
  }
  let total = 0;
  for (const [, weight] of RARITY_WEIGHTS) {
    total += weight;
  }
  let roll = Math.random() * total;
  for (const [rarity, weight] of RARITY_WEIGHTS) {
    roll -= weight;
    if (roll <= 0) {
      const candidates = byRarity.get(rarity);
      if (candidates && candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
    }
  }
  for (const [rarity] of RARITY_WEIGHTS) {
    const candidates = byRarity.get(rarity);
    if (candidates && candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }
  return pool[0];
}

function buildEmbed(ctx: GameContext, state: FishingState): EmbedBuilder {
  const color =
    state.phase === "caught" && state.catch
      ? RARITY_COLORS[state.catch.rarity] ?? EMBED_COLOR
      : EMBED_COLOR;
  let description = "";
  if (state.phase === "waiting") {
    description =
      "El agua esta en calma. Espera la picada y atrapa el pez a tiempo.";
  } else if (state.phase === "bitten") {
    description = "Algo pico el anzuelo. Apreta **Atrapalo** ahora mismo.";
  } else if (state.phase === "caught" && state.catch) {
    const c = state.catch;
    description =
      `Atrapaste un **${c.name}** (${c.rarity.toLowerCase()}).\n` +
      `Longitud: ${c.length} cm. Peso: ${c.weight.toFixed(2)} kg.\n` +
      `Elegi si lo vendes por **${c.baseValue}** o lo conservas para tu coleccion.`;
  }
  return new EmbedBuilder()
    .setColor(color)
    .setTitle("Pesca")
    .setDescription(description);
}

function buildWaitRow(ctx: GameContext): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "wait"))
      .setLabel("Esperando picada")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
  );
}

function buildCatchRow(ctx: GameContext): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "catch"))
      .setLabel("Atrapalo")
      .setStyle(ButtonStyle.Success),
  );
}

function buildKeepRow(
  ctx: GameContext,
  state: FishingState,
): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "keep"))
      .setLabel("Conservar")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "sell"))
      .setLabel(`Vender ${state.catch?.baseValue ?? 0}`)
      .setStyle(ButtonStyle.Success),
  );
}

async function runTick(ctx: GameContext): Promise<void> {
  const state = (ctx.session.state ?? {}) as unknown as FishingState;
  if (state.phase === "waiting" && Date.now() >= state.biteAt) {
    state.phase = "bitten";
    state.windowEndsAt = Date.now() + FISH_WINDOW_MS;
    await ctx.setState(state);
    await ctx.edit({
      embeds: [buildEmbed(ctx, state)],
      components: [buildCatchRow(ctx)],
    });
    return;
  }
  if (state.phase === "bitten" && Date.now() >= state.windowEndsAt) {
    const gif = await ctx.gif.getGif("fish swimming away");
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle("Se te escapo")
      .setDescription(
        "El pez mordio el anzuelo pero se solto a tiempo. Perdiste tu apuesta.",
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
  }
}

export const fishingGame: Minigame = {
  id: "FISHING",
  name: "Pesca",
  description: "Atrapa el pez cuando pique y vendelo o conservalo.",
  async start(ctx: GameContext) {
    let fishes = await prisma.economyFish.findMany({
      where: { guildId: ctx.guildId, enabled: true },
    });
    if (fishes.length === 0) {
      await ctx.economy.seedDefaults(ctx.guildId);
      fishes = await prisma.economyFish.findMany({
        where: { guildId: ctx.guildId, enabled: true },
      });
    }
    if (fishes.length === 0) {
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("Sin peces")
        .setDescription(
          "No hay peces configurados en este servidor. Tu apuesta fue devuelta.",
        );
      await ctx.finish({ payout: ctx.bet, type: "REFUND", embed });
      return { embeds: [embed], components: [] };
    }
    const state: FishingState = {
      phase: "waiting",
      biteAt:
        Date.now() +
        BITE_DELAY_MIN_MS +
        Math.floor(Math.random() * (BITE_DELAY_MAX_MS - BITE_DELAY_MIN_MS)),
      windowEndsAt: 0,
    };
    await ctx.setState(state);
    ctx.tick(() => runTick(ctx), 500);
    return {
      embeds: [buildEmbed(ctx, state)],
      components: [buildWaitRow(ctx)],
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    const state = (ctx.session.state ?? {}) as unknown as FishingState;

    if (action === "catch") {
      if (state.phase !== "bitten") {
        return;
      }
      const fishes = await prisma.economyFish.findMany({
        where: { guildId: ctx.guildId, enabled: true },
      });
      if (fishes.length === 0) {
        const embed = new EmbedBuilder()
          .setColor(DANGER_COLOR)
          .setTitle("Sin peces")
          .setDescription(
            "No hay peces configurados en este servidor. Tu apuesta fue devuelta.",
          );
        await ctx.finish({ payout: ctx.bet, type: "REFUND", embed });
        return;
      }
      const fish = pickFish(fishes);
      const length =
        fish.minLength + Math.floor(Math.random() * (fish.maxLength - fish.minLength + 1));
      const weightRange = (fish.weight as { min: number; max: number } | null) ?? {
        min: 0.1,
        max: 1,
      };
      const weight =
        Math.round(
          (weightRange.min + Math.random() * (weightRange.max - weightRange.min)) * 100,
        ) / 100;
      const { user } = await ctx.economy.getProfile(ctx.guildId, ctx.userId);
      await prisma.fishCatch
        .create({
          data: {
            guildId: ctx.guildId,
            userId: user.id,
            fishId: fish.id,
            length,
            weight,
            soldFor: null,
          },
        })
        .catch(() => undefined);
      state.phase = "caught";
      state.catch = {
        fishId: fish.id,
        name: fish.name,
        rarity: fish.rarity as Rarity,
        length,
        weight,
        baseValue: fish.baseValue,
      };
      await ctx.setState(state);
      ctx.tick(() => Promise.resolve(), 60_000);
      const gif = await ctx.gif.getGif(`${fish.name} fish`);
      const embed = buildEmbed(ctx, state);
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.edit({
        embeds: [embed],
        components: [buildKeepRow(ctx, state)],
      });
      return;
    }

    if (action === "keep") {
      if (state.phase !== "caught" || !state.catch) {
        return;
      }
      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle("Conservaste el pez")
        .setDescription(
          `El **${state.catch.name}** quedo en tu coleccion. Perdiste la apuesta de ${ctx.bet}, pero te quedaste el pez.`,
        );
      await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
      return;
    }

    if (action === "sell") {
      if (state.phase !== "caught" || !state.catch) {
        return;
      }
      const { user } = await ctx.economy.getProfile(ctx.guildId, ctx.userId);
      await prisma.fishCatch
        .updateMany({
          where: { guildId: ctx.guildId, userId: user.id, soldFor: null },
          data: { soldFor: state.catch.baseValue },
        })
        .catch(() => undefined);
      const gif = await ctx.gif.getGif("fish market");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Vendiste el pez")
        .setDescription(
          `Vendiste el **${state.catch.name}** por **${state.catch.baseValue}**.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({
        payout: state.catch.baseValue,
        type: "GAME_WIN",
        embed,
      });
    }
  },
  async onTimeout(ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Pesca expirada")
      .setDescription("Se acabo el tiempo de pesca. Tu apuesta fue devuelta.");
  },
};
