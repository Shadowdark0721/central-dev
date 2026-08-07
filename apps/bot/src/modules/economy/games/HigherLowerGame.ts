import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const CARD_LABELS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const MAX_GUESSES = 10;

interface HigherLowerState {
  card: number;
  guesses: number;
}

function cardLabel(index: number): string {
  return CARD_LABELS[index] ?? "?";
}

function drawCard(): number {
  return Math.floor(Math.random() * 13);
}

function multiplierFor(guesses: number, edgePercent: number): number {
  const edge = Math.max(0, Math.min(25, edgePercent)) / 100;
  return Math.pow(2 * (1 - edge), guesses);
}

function buildEmbed(
  ctx: GameContext,
  state: HigherLowerState,
  mult: number,
): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("Mas alto o mas bajo")
    .setDescription(
      `Carta actual: **${cardLabel(state.card)}**\n` +
        `Aciertos: ${state.guesses} de ${MAX_GUESSES}\n` +
        `Multiplicador: **${mult.toFixed(2)}x**\n\n` +
        "Adivina si la proxima carta es Mayor o Menor que la actual.",
    );
}

function buildComponents(
  ctx: GameContext,
  state: HigherLowerState,
  mult: number,
) {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "higher"))
      .setLabel("Mayor")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "lower"))
      .setLabel("Menor")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "cashout"))
      .setLabel(`Cobrar ${mult.toFixed(2)}x`)
      .setStyle(ButtonStyle.Success),
  );
  return [row];
}

export const higherLowerGame: Minigame = {
  id: "HIGHERLOWER",
  name: "Mas alto o mas bajo",
  description: "Adivina cartas seguidas y cobra antes de fallar.",
  async start(ctx: GameContext) {
    const state: HigherLowerState = { card: drawCard(), guesses: 0 };
    await ctx.setState(state);
    return {
      embeds: [buildEmbed(ctx, state, multiplierFor(0, ctx.config.houseEdgePercent))],
      components: buildComponents(
        ctx,
        state,
        multiplierFor(0, ctx.config.houseEdgePercent),
      ),
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    const state = (ctx.session.state ?? {}) as unknown as HigherLowerState;
    const edge = ctx.config.houseEdgePercent;
    const mult = multiplierFor(state.guesses ?? 0, edge);

    if (action === "cashout") {
      const payout = Math.round(ctx.bet * mult);
      const gif = await ctx.gif.getGif("trophy celebration");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Cobraste")
        .setDescription(
          `Cobraste **${payout}** (${mult.toFixed(2)}x) tras ${state.guesses ?? 0} aciertos. Apuesta: ${ctx.bet}.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({ payout, type: "GAME_WIN", embed });
      return;
    }

    if (action !== "higher" && action !== "lower") {
      return;
    }

    let next = drawCard();
    let redraws = 0;
    while (next === state.card && redraws < 5) {
      next = drawCard();
      redraws += 1;
    }

    if (next === state.card) {
      const embed = buildEmbed(ctx, state, mult).setDescription(
        `Empate. Se reparte de nuevo.\nCarta actual: **${cardLabel(state.card)}**`,
      );
      await ctx.edit({
        embeds: [embed],
        components: buildComponents(ctx, state, mult),
      });
      return;
    }

    const guessedHigher = next > state.card;
    const guessedLower = next < state.card;
    const correct = action === "higher" ? guessedHigher : guessedLower;
    if (!correct) {
      const gif = await ctx.gif.getGif("card game lost");
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("Fallaste")
        .setDescription(
          `Tenias ${cardLabel(state.card)} y salio **${cardLabel(next)}**. Perdiste tu apuesta de ${ctx.bet}.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
      return;
    }

    const newGuesses = (state.guesses ?? 0) + 1;
    const nextState: HigherLowerState = { card: next, guesses: newGuesses };
    await ctx.setState(nextState);
    const newMult = multiplierFor(newGuesses, edge);

    if (newGuesses >= MAX_GUESSES) {
      const payout = Math.round(ctx.bet * newMult);
      const gif = await ctx.gif.getGif("jackpot");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Racha maxima")
        .setDescription(
          `Llegaste a ${MAX_GUESSES} aciertos. Cobras **${payout}** (${newMult.toFixed(2)}x).`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({ payout, type: "GAME_WIN", embed });
      return;
    }

    const embed = buildEmbed(ctx, nextState, newMult);
    await ctx.edit({
      embeds: [embed],
      components: buildComponents(ctx, nextState, newMult),
    });
  },
  async onTimeout(ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Mas alto o mas bajo expirado")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
