import { EmbedBuilder } from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";

interface CoinflipState {
  side?: string;
}

export const coinflipGame: Minigame = {
  id: "COINFLIP",
  name: "Cara o cruz",
  description: "Aposta y adivina la moneda. Pago 2x sin ventaja de la casa.",
  async start(ctx: GameContext) {
    const state = (ctx.session.state ?? {}) as unknown as CoinflipState;
    const chosen = state.side ?? null;
    const flip = Math.random() < 0.5 ? "CARA" : "CRUZ";
    const win = !chosen || chosen === flip;
    const payout = win ? ctx.bet * 2 : 0;
    const gif = await ctx.gif.getGif(win ? "coin flip celebration" : "sad coin");
    const embed = new EmbedBuilder()
      .setColor(win ? SUCCESS_COLOR : DANGER_COLOR)
      .setTitle(win ? "Ganaste" : "Perdiste")
      .setDescription(
        `Apostaste ${ctx.bet}. Salio: **${flip}**. ` +
          (win
            ? `Ganaste ${ctx.bet} (total ${payout}).`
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
      .setTitle("Cara o cruz cancelado")
      .setDescription("No se completo la tirada. Apuesta devuelta.");
  },
};
