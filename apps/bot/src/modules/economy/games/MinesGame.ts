import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { DANGER_COLOR, EMBED_COLOR, SUCCESS_COLOR } from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const CELL_COUNT = 24;
const MAX_BOMBS = 15;

interface MinesState {
  bombs: number;
  bombSet: number[];
  revealed: number[];
}

function shufflePositions(): number[] {
  const positions = Array.from({ length: CELL_COUNT }, (_, index) => index);
  for (let index = positions.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const temp = positions[index];
    positions[index] = positions[swap];
    positions[swap] = temp;
  }
  return positions;
}

function multiplierFor(
  gems: number,
  bombs: number,
  edgePercent: number,
): number {
  if (gems <= 0) {
    return 1;
  }
  const edge = Math.max(0, Math.min(25, edgePercent)) / 100;
  let mult = 1 - edge;
  for (let i = 1; i <= gems; i += 1) {
    const remaining = CELL_COUNT - (i - 1);
    const safe = remaining - bombs;
    mult *= remaining / safe;
  }
  return mult;
}

function cellButton(
  ctx: GameContext,
  index: number,
  revealed: number[],
  bombSet: number[],
  gameOver: boolean,
): ButtonBuilder {
  const isBomb = bombSet.includes(index);
  const isRevealed = revealed.includes(index);
  const button = new ButtonBuilder();
  if (gameOver && isBomb) {
    button
      .setLabel("X")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(true);
  } else if (isRevealed) {
    button
      .setLabel("G")
      .setStyle(ButtonStyle.Success)
      .setDisabled(true);
  } else {
    button
      .setCustomId(encodeMinigameAction(ctx.session.id, "cell", String(index)))
      .setLabel("?")
      .setStyle(ButtonStyle.Secondary);
  }
  return button;
}

function buildComponents(
  ctx: GameContext,
  state: MinesState,
  mult: number,
  gameOver: boolean,
): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let row = 0; row < 4; row += 1) {
    const builder = new ActionRowBuilder<ButtonBuilder>();
    for (let column = 0; column < 5; column += 1) {
      const index = row * 5 + column;
      builder.addComponents(
        cellButton(ctx, index, state.revealed, state.bombSet, gameOver),
      );
    }
    rows.push(builder);
  }
  const lastRow = new ActionRowBuilder<ButtonBuilder>();
  for (let index = 20; index < 24; index += 1) {
    lastRow.addComponents(
      cellButton(ctx, index, state.revealed, state.bombSet, gameOver),
    );
  }
  if (!gameOver) {
    lastRow.addComponents(
      new ButtonBuilder()
        .setCustomId(encodeMinigameAction(ctx.session.id, "cashout"))
        .setLabel(`Cobrar ${mult.toFixed(2)}x`)
        .setStyle(ButtonStyle.Success),
    );
  }
  rows.push(lastRow);
  return rows;
}

function buildEmbed(
  ctx: GameContext,
  state: MinesState,
  mult: number,
): EmbedBuilder {
  const found = state.revealed.length;
  const safeTotal = CELL_COUNT - state.bombs;
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("Mines")
    .setDescription(
      `Bombas ocultas: **${state.bombs}**\n` +
        `Celdas seguras: ${found} de ${safeTotal}\n` +
        `Multiplicador actual: **${mult.toFixed(2)}x**\n\n` +
        "Revela gemas para subir el multiplicador. Una bomba y perdes.",
    );
}

export const minesGame: Minigame = {
  id: "MINES",
  name: "Mines",
  description: "Revela celdas seguras y cobra antes de pisar una bomba.",
  async start(ctx: GameContext) {
    const stateInput = (ctx.session.state ?? {}) as unknown as Partial<MinesState>;
    const bombs = Math.max(1, Math.min(MAX_BOMBS, Number(stateInput.bombs ?? 3)));
    const bombSet = shufflePositions().slice(0, bombs);
    const state: MinesState = { bombs, bombSet, revealed: [] };
    await ctx.setState(state);
    const mult = multiplierFor(0, bombs, ctx.config.houseEdgePercent);
    return {
      embeds: [buildEmbed(ctx, state, mult)],
      components: buildComponents(ctx, state, mult, false),
    };
  },
  async handleButton(ctx: GameContext, action: string, data?: string) {
    const state = (ctx.session.state ?? {}) as unknown as MinesState;
    const edge = ctx.config.houseEdgePercent;
    const mult = multiplierFor(
      state.revealed.length,
      state.bombs,
      edge,
    );

    if (action === "cashout") {
      const payout = Math.round(ctx.bet * mult);
      const gif = await ctx.gif.getGif("trophy celebration");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Cobraste")
        .setDescription(
          `Cobraste **${payout}** (${mult.toFixed(2)}x) con ${state.revealed.length} celdas reveladas. Apuesta: ${ctx.bet}.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({
        payout,
        type: "GAME_WIN",
        embed,
        components: buildComponents(ctx, state, mult, true),
      });
      return;
    }

    if (action !== "cell") {
      return;
    }
    const index = Number(data);
    if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) {
      return;
    }
    if (state.revealed.includes(index)) {
      return;
    }

    if (state.bombSet.includes(index)) {
      const gif = await ctx.gif.getGif("explosion");
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("Minaste una bomba")
        .setDescription(
          `Pisaste una bomba en la celda ${index + 1}. Perdiste tu apuesta de ${ctx.bet}.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({
        payout: 0,
        type: "GAME_LOSS",
        embed,
        components: buildComponents(ctx, state, 0, true),
      });
      return;
    }

    const revealed = [...state.revealed, index];
    const nextState: MinesState = {
      bombs: state.bombs,
      bombSet: state.bombSet,
      revealed,
    };
    await ctx.setState(nextState);
    const nextMult = multiplierFor(revealed.length, state.bombs, edge);

    if (revealed.length === CELL_COUNT - state.bombs) {
      const payout = Math.round(ctx.bet * nextMult);
      const gif = await ctx.gif.getGif("treasure chest");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Despejaste todo")
        .setDescription(
          `Encontraste todas las celdas seguras. Cobras **${payout}** (${nextMult.toFixed(2)}x).`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({
        payout,
        type: "GAME_WIN",
        embed,
        components: buildComponents(ctx, nextState, nextMult, true),
      });
      return;
    }

    await ctx.edit({
      embeds: [buildEmbed(ctx, nextState, nextMult)],
      components: buildComponents(ctx, nextState, nextMult, false),
    });
  },
  async onTimeout(_ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Mines expirado")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
