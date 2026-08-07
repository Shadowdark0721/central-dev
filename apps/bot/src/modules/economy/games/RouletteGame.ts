import { EmbedBuilder } from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

interface RouletteState {
  tipo: string;
  numero?: number;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function numberColor(number: number): string {
  if (number === 0) {
    return "VERDE";
  }
  return RED_NUMBERS.has(number) ? "ROJO" : "NEGRO";
}

function winFor(state: RouletteState, number: number): boolean {
  const tipo = state.tipo;
  if (tipo === "ROJO") {
    return number !== 0 && RED_NUMBERS.has(number);
  }
  if (tipo === "NEGRO") {
    return number !== 0 && !RED_NUMBERS.has(number);
  }
  if (tipo === "PAR") {
    return number !== 0 && number % 2 === 0;
  }
  if (tipo === "IMPAR") {
    return number !== 0 && number % 2 === 1;
  }
  if (tipo === "BAJA") {
    return number >= 1 && number <= 18;
  }
  if (tipo === "ALTA") {
    return number >= 19 && number <= 36;
  }
  if (tipo === "NUMERO") {
    return number === state.numero;
  }
  return false;
}

function betLabel(state: RouletteState): string {
  if (state.tipo === "NUMERO") {
    return `al numero ${state.numero}`;
  }
  const labels: Record<string, string> = {
    ROJO: "al rojo",
    NEGRO: "al negro",
    PAR: "a par",
    IMPAR: "a impar",
    BAJA: "a la mitad baja (1-18)",
    ALTA: "a la mitad alta (19-36)",
  };
  return labels[state.tipo] ?? "invalida";
}

export const rouletteGame: Minigame = {
  id: "ROULETTE",
  name: "Ruleta",
  description: "Aposta a color, paridad, mitad o numero. La ruleta tiene un solo cero.",
  async start(ctx: GameContext) {
    const state = (ctx.session.state ?? {}) as unknown as RouletteState;
    const bet = ctx.session.betCoins;
    const number = Math.floor(Math.random() * 37);
    const color = numberColor(number);
    const win = winFor(state, number);
    const payout = win ? (state.tipo === "NUMERO" ? bet * 36 : bet * 2) : 0;
    const spinningGif = await ctx.gif.getGif("roulette wheel spinning");

    const spinning = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("La ruleta gira")
      .setDescription(
        `Apostaste ${bet} ${betLabel(state)}.\nLa bola esta girando...`,
      );
    if (spinningGif) {
      spinning.setImage(spinningGif);
    }
    await ctx.edit({ embeds: [spinning], components: [] });
    await wait(650);
    spinning.setDescription(
      `Apostaste ${bet} ${betLabel(state)}.\nLa bola sigue girando...`,
    );
    await ctx.edit({ embeds: [spinning], components: [] });
    await wait(650);

    const resultGif = await ctx.gif.getGif(
      win ? "casino win" : "roulette wheel",
    );
    const embed = new EmbedBuilder()
      .setColor(win ? SUCCESS_COLOR : DANGER_COLOR)
      .setTitle(win ? "Ganaste" : "Perdiste")
      .setDescription(
        `Salio: **${number} ${color}**\n` +
          `Apostaste ${bet} ${betLabel(state)}.\n` +
          (win
            ? `Ganaste ${payout - bet} (total ${payout}).`
            : "La casa gana."),
      );
    if (resultGif) {
      embed.setImage(resultGif);
    }
    await ctx.finish({
      payout,
      type: win ? "GAME_WIN" : "GAME_LOSS",
      embed,
    });
    return { embeds: [embed], components: [] };
  },
  async handleButton() {},
  async onTimeout(_ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Ruleta cancelada")
      .setDescription("No se completo la tirada. Apuesta devuelta.");
  },
};
