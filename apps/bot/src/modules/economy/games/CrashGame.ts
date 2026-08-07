import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import {
  CRASH_TICK_MS,
  DANGER_COLOR,
  EMBED_COLOR,
  SUCCESS_COLOR,
} from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const MAX_CRASH = 10_000;
const MAX_TICKS = 60;
const TICK_GROWTH = 1.15;

interface CrashState {
  crashPoint: number;
  mult: number;
  tick: number;
}

function barFor(progress: number): string {
  const filled = Math.max(0, Math.min(10, Math.round(progress * 10)));
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

function buildEmbed(ctx: GameContext, state: CrashState): EmbedBuilder {
  const progress = Math.min(1, state.mult / state.crashPoint);
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("Crash")
    .setDescription(
      `Multiplicador: **${state.mult.toFixed(2)}x**\n` +
        `${barFor(progress)}\n\n` +
        "Cobra antes de que explote. Si explota, perdes la apuesta.",
    );
}

function buildComponents(ctx: GameContext, state: CrashState) {
  return [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(encodeMinigameAction(ctx.session.id, "cashout"))
        .setLabel(`Cobrar ${state.mult.toFixed(2)}x`)
        .setStyle(ButtonStyle.Success),
    ),
  ];
}

export const crashGame: Minigame = {
  id: "CRASH",
  name: "Crash",
  description: "El multiplicador sube. Cobra antes de que explote.",
  async start(ctx: GameContext) {
    const edge = Math.max(0, Math.min(25, ctx.config.houseEdgePercent)) / 100;
    const random = Math.random() || 0.0001;
    const crashPoint = Math.min(
      MAX_CRASH,
      Math.max(1.01, (1 - edge) / random),
    );
    const state: CrashState = { crashPoint, mult: 1, tick: 0 };
    await ctx.setState(state);

    ctx.tick(async () => {
      if (ctx.resolved || ctx.isResolved()) {
        return;
      }
      const current = (ctx.session.state ?? {}) as unknown as CrashState;
      const tick = (current.tick ?? 0) + 1;
      const mult = Math.pow(TICK_GROWTH, tick);
      if (mult >= crashPoint || tick >= MAX_TICKS) {
        const gif = await ctx.gif.getGif("explosion");
        const embed = new EmbedBuilder()
          .setColor(DANGER_COLOR)
          .setTitle("Exploto")
          .setDescription(
            `El multiplicador llego a **${mult.toFixed(2)}x** y exploto. Perdiste tu apuesta de ${ctx.bet}.`,
          );
        if (gif) {
          embed.setImage(gif);
        }
        await ctx.finish({ payout: 0, type: "GAME_LOSS", embed, components: [] });
        return;
      }
      const nextState: CrashState = { crashPoint, mult, tick };
      await ctx.setState(nextState);
      await ctx.edit({
        embeds: [buildEmbed(ctx, nextState)],
        components: buildComponents(ctx, nextState),
      });
    }, CRASH_TICK_MS);

    return {
      embeds: [buildEmbed(ctx, state)],
      components: buildComponents(ctx, state),
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    if (action !== "cashout") {
      return;
    }
    const state = (ctx.session.state ?? {}) as unknown as CrashState;
    const edge = Math.max(0, Math.min(25, ctx.config.houseEdgePercent)) / 100;
    const mult = Math.max(1, state.mult ?? 1);
    const payout = Math.round(ctx.bet * mult * (1 - edge));
    const gif = await ctx.gif.getGif("trophy celebration");
    const embed = new EmbedBuilder()
      .setColor(SUCCESS_COLOR)
      .setTitle("Cobraste")
      .setDescription(
        `Cobraste **${payout}** (${mult.toFixed(2)}x). Apuesta: ${ctx.bet}. Ganancia: ${payout - ctx.bet}.`,
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout, type: "GAME_WIN", embed, components: [] });
  },
  async onTimeout(_ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Crash cancelado")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
