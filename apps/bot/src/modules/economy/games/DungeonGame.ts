import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const MAX_STAGE = 5;
const ENEMY_NAMES = [
  "Esqueleto",
  "Goblin",
  "Lobo sombrio",
  "Golem de piedra",
  "Guardian del abismo",
];

interface DungeonState {
  stage: number;
  maxStage: number;
  level: number;
  playerHp: number;
  playerMaxHp: number;
  enemyName: string;
  enemyHp: number;
  enemyPower: number;
  defending: boolean;
  loot: number;
  message: string;
}

function enemyHp(stage: number, level: number): number {
  const scale = 1 + (stage - 1) * 0.15;
  const bossMultiplier = stage >= MAX_STAGE ? 1.5 : 1;
  return Math.round((50 + level * 20) * scale * bossMultiplier);
}

function enemyPower(stage: number, level: number): number {
  const scale = 1 + (stage - 1) * 0.15;
  const bossMultiplier = stage >= MAX_STAGE ? 1.3 : 1;
  return Math.round((8 + level * 4) * scale * bossMultiplier);
}

function stageLoot(ctx: GameContext, state: DungeonState): number {
  return Math.max(5, Math.round(ctx.bet * (0.3 + Math.random() * 0.2)) + state.level * 5);
}

function applyEvent(ctx: GameContext, state: DungeonState): string {
  const roll = Math.random();
  if (roll < 0.25) {
    const bonus = Math.max(5, Math.round(ctx.bet * (0.2 + Math.random() * 0.2)));
    state.loot += bonus;
    return `Encontraste un cofre con **${bonus}** extra.`;
  }
  if (roll < 0.4) {
    const lost = Math.min(state.loot, Math.round(ctx.bet * (0.15 + Math.random() * 0.15)));
    state.loot -= lost;
    return `Una trampa te robo **${lost}** del botin.`;
  }
  if (roll < 0.55) {
    const damage = Math.round(state.playerHp * 0.15);
    state.playerHp = Math.max(1, state.playerHp - damage);
    return `Una herida te costo **${damage}** de vida.`;
  }
  return "La etapa quedo limpia y sin sorpresas.";
}

function buildEmbed(ctx: GameContext, state: DungeonState): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`Mazmorra - Etapa ${state.stage}/${state.maxStage}`)
    .setDescription(
      `${state.message}\n\n` +
        `Tu HP: **${state.playerHp}/${state.playerMaxHp}**\n` +
        `Enemigo: **${state.enemyName}** (HP ${state.enemyHp}, poder ${state.enemyPower})\n` +
        `Botin acumulado: **${state.loot}**`,
    );
}

function buildComponents(ctx: GameContext): ActionRowBuilder<ButtonBuilder>[] {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "attack"))
      .setLabel("Atacar")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "defend"))
      .setLabel("Defender")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "key"))
      .setLabel("Usar llave")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "flee"))
      .setLabel("Huir")
      .setStyle(ButtonStyle.Secondary),
  );
  return [row];
}

async function enemyTurn(
  ctx: GameContext,
  state: DungeonState,
  intro: string,
): Promise<void> {
  let damage = state.enemyPower + Math.floor(Math.random() * 5) - 2;
  if (state.defending) {
    damage = Math.max(1, Math.floor(damage / 2));
  }
  state.playerHp -= damage;
  state.defending = false;
  if (state.playerHp <= 0) {
    const gif = await ctx.gif.getGif("skeleton bones");
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle("Moriste")
      .setDescription(
        `${intro} El **${state.enemyName}** te golpeo por ${damage} y caiste. Perdiste tu apuesta y el botin.`,
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
    return;
  }
  state.message = `${intro} El **${state.enemyName}** te golpeo por ${damage}.`;
  await ctx.setState(state);
  await ctx.edit({
    embeds: [buildEmbed(ctx, state)],
    components: buildComponents(ctx),
  });
}

async function winStage(
  ctx: GameContext,
  state: DungeonState,
  damage: number,
): Promise<void> {
  const loot = stageLoot(ctx, state);
  state.loot += loot;
  const event = applyEvent(ctx, state);
  state.message = `Atacaste y causaste ${damage} de danio. Venciste al **${state.enemyName}**. Loot de la etapa: ${loot}. ${event}`;

  if (state.stage >= state.maxStage) {
    const gems = 3 + state.level;
    await ctx.economy
      .grant(ctx.guildId, ctx.userId, gems, "GEMS", "GEM_REWARD", {
        game: "DUNGEON",
        boss: true,
      })
      .catch(() => undefined);
    await prisma.economyUser
      .update({
        where: { guildId_userId: { guildId: ctx.guildId, userId: ctx.userId } },
        data: { dungeonLevel: { increment: 1 } },
      })
      .catch(() => undefined);
    const gif = await ctx.gif.getGif("dragon boss defeated");
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle("Guardian derrotado")
      .setDescription(
        `${state.message}\n\nDerrotaste al boss de la mazmorra. Subiste de nivel de mazmorra y ganaste **${gems} gemas**.\nBotin total: **${state.loot}**.`,
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout: state.loot, type: "GAME_WIN", embed });
    return;
  }

  state.stage += 1;
  state.enemyName = ENEMY_NAMES[state.stage - 1] ?? "Enemigo";
  state.enemyHp = enemyHp(state.stage, state.level);
  state.enemyPower = enemyPower(state.stage, state.level);
  await ctx.setState(state);
  await ctx.edit({
    embeds: [buildEmbed(ctx, state)],
    components: buildComponents(ctx),
  });
}

async function doAttack(ctx: GameContext, state: DungeonState): Promise<void> {
  const damage = 10 + state.level * 2 + Math.floor(Math.random() * 9);
  state.enemyHp -= damage;
  state.defending = false;
  if (state.enemyHp <= 0) {
    await winStage(ctx, state, damage);
    return;
  }
  await enemyTurn(ctx, state, `Atacaste y causaste ${damage} de danio.`);
}

async function doDefend(ctx: GameContext, state: DungeonState): Promise<void> {
  state.defending = true;
  await enemyTurn(ctx, state, "Levantaste la guardia. El proximo golpe se reduce a la mitad.");
}

async function doFlee(ctx: GameContext, state: DungeonState): Promise<void> {
  const gif = await ctx.gif.getGif("running away");
  const embed = new EmbedBuilder()
    .setColor(DANGER_COLOR)
    .setTitle("Huiste")
    .setDescription(
      "Escapaste de la mazmorra con vida, pero perdiste tu apuesta.",
    );
  if (gif) {
    embed.setImage(gif);
  }
  await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
}

async function doKey(ctx: GameContext, state: DungeonState): Promise<void> {
  const inventory = await prisma.economyInventory.findFirst({
    where: {
      guildId: ctx.guildId,
      userId: ctx.userId,
      quantity: { gt: 0 },
      item: { category: "CONSUMABLE", name: "Llave de cofre" },
    },
  });
  if (!inventory) {
    await ctx.reply("No tenes una Llave de cofre en el inventario.");
    return;
  }
  await prisma.economyInventory
    .updateMany({
      where: { id: inventory.id, quantity: { gt: 0 } },
      data: { quantity: { decrement: 1 } },
    })
    .catch(() => undefined);
  const healed = state.playerMaxHp - state.playerHp;
  state.playerHp = state.playerMaxHp;
  const bonus = Math.max(5, Math.round(ctx.bet * 0.4));
  state.loot += bonus;
  state.message =
    `Abriste un cofre con la llave: recuperaste **${healed}** de vida y sumaste **${bonus}** al botin.`;
  await ctx.setState(state);
  await ctx.edit({
    embeds: [buildEmbed(ctx, state)],
    components: buildComponents(ctx),
  });
}

export const dungeonGame: Minigame = {
  id: "DUNGEON",
  name: "Mazmorra",
  description:
    "Cinco etapas de combate por turnos. El boss da gemas y sube tu nivel de mazmorra.",
  async start(ctx: GameContext) {
    const { user } = await ctx.economy.getProfile(ctx.guildId, ctx.userId);
    const level = Math.max(1, user.dungeonLevel);
    const state: DungeonState = {
      stage: 1,
      maxStage: MAX_STAGE,
      level,
      playerHp: 100 + level * 10,
      playerMaxHp: 100 + level * 10,
      enemyName: ENEMY_NAMES[0] ?? "Enemigo",
      enemyHp: enemyHp(1, level),
      enemyPower: enemyPower(1, level),
      defending: false,
      loot: 0,
      message: "Bienvenido a la mazmorra. La dificultad escala con tu nivel.",
    };
    await ctx.setState(state);
    return {
      embeds: [buildEmbed(ctx, state)],
      components: buildComponents(ctx),
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    const state = (ctx.session.state ?? {}) as unknown as DungeonState;
    if (action === "attack") {
      await doAttack(ctx, state);
      return;
    }
    if (action === "defend") {
      await doDefend(ctx, state);
      return;
    }
    if (action === "flee") {
      await doFlee(ctx, state);
      return;
    }
    if (action === "key") {
      await doKey(ctx, state);
    }
  },
  async onTimeout(ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Mazmorra expirada")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
