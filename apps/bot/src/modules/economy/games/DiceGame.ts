import { EmbedBuilder } from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";

interface DiceState {
  number?: number;
}

export const diceGame: Minigame = {
  id: "DICE",
  name: "Dado",
  description: "Adivina el dado. Numero exacto paga 6x; sin numero, arriba de 3 paga 2x.",
  async start(ctx: GameContext) {
    const state = (ctx.session.state ?? {}) as unknown as DiceState;
    const chosen = state.number ?? null;
    const roll = 1 + Math.floor(Math.random() * 6);
    const win = chosen !== null ? roll === chosen : roll >= 4;
    const payout = win ? (chosen !== null ? ctx.bet * 6 : ctx.bet * 2) : 0;
    const gif = await ctx.gif.getGif(win ? "lucky dice" : "dice roll");
    const embed = new EmbedBuilder()
      .setColor(win ? SUCCESS_COLOR : DANGER_COLOR)
      .setTitle(win ? "Ganaste" : "Perdiste")
      .setDescription(
        `Apostaste ${ctx.bet}. Salio: **${roll}**. ` +
          (win
            ? `Ganaste ${payout - ctx.bet} (total ${payout}).`
            : "La casa se queda con tu apuesta."),
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout, type: win ? "GAME_WIN" : "GAME_LOSS", embed });
    return { embeds: [embed], components: [] };
  },
  async handleButton() {},
  async onTimeout(_ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Dado cancelado")
      .setDescription("No se completo la tirada. Apuesta devuelta.");
  },
};
