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
import {
  drawCard,
  handLabel,
  handValue,
  isBlackjack,
  type Card,
} from "./cards.js";

interface BlackjackState {
  player: Card[];
  dealer: Card[];
  doubled: boolean;
}

function dealerVisibleLabel(state: BlackjackState): string {
  if (state.dealer.length === 0) {
    return "Sin cartas";
  }
  const first = handLabel([state.dealer[0]]);
  const rest = state.dealer.length - 1;
  return rest > 0 ? `${first} + ${rest} oculta(s)` : first;
}

function dealerPlays(state: BlackjackState): void {
  while (handValue(state.dealer) < 17) {
    state.dealer.push(drawCard());
  }
}

function compareHands(
  playerValue: number,
  dealerValue: number,
): "WIN" | "LOSE" | "PUSH" {
  if (playerValue > 21) {
    return "LOSE";
  }
  if (dealerValue > 21 || playerValue > dealerValue) {
    return "WIN";
  }
  if (playerValue === dealerValue) {
    return "PUSH";
  }
  return "LOSE";
}

function buildEmbed(
  ctx: GameContext,
  state: BlackjackState,
  revealDealer = false,
): EmbedBuilder {
  const playerValue = handValue(state.player);
  const dealerValue = handValue(state.dealer);
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("Blackjack")
    .setDescription(
      `Apuesta: ${ctx.session.betCoins}${state.doubled ? " (doblada)" : ""}\n` +
        `**Crupier:** ${
          revealDealer ? handLabel(state.dealer) : dealerVisibleLabel(state)
        }\n` +
        `**Tu mano:** ${handLabel(state.player)} (${playerValue})`,
    );
}

function buildComponents(ctx: GameContext, state: BlackjackState) {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "hit"))
      .setLabel("Pedir")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(encodeMinigameAction(ctx.session.id, "stand"))
      .setLabel("Plantarse")
      .setStyle(ButtonStyle.Secondary),
  );
  if (state.player.length === 2 && !state.doubled) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(encodeMinigameAction(ctx.session.id, "double"))
        .setLabel("Doblar")
        .setStyle(ButtonStyle.Success),
    );
  }
  return [row];
}

async function resolveByStand(
  ctx: GameContext,
  state: BlackjackState,
): Promise<void> {
  dealerPlays(state);
  const bet = ctx.session.betCoins;
  const playerValue = handValue(state.player);
  const dealerValue = handValue(state.dealer);
  const result = compareHands(playerValue, dealerValue);
  const payout =
    result === "WIN" ? bet * 2 : result === "PUSH" ? bet : 0;
  const gif = await ctx.gif.getGif(
    result === "WIN"
      ? "blackjack win"
      : result === "PUSH"
        ? "cards tie"
        : "cards lose",
  );
  const embed = buildEmbed(ctx, state, true)
    .setTitle(
      result === "WIN"
        ? "Ganaste"
        : result === "PUSH"
          ? "Empate"
          : "Perdiste",
    )
    .setColor(
      result === "WIN"
        ? SUCCESS_COLOR
        : result === "PUSH"
          ? EMBED_COLOR
          : DANGER_COLOR,
    )
    .setDescription(
      `**Crupier:** ${handLabel(state.dealer)} (${dealerValue})\n` +
        `**Tu mano:** ${handLabel(state.player)} (${playerValue})\n\n` +
        (result === "WIN"
          ? `Ganaste ${payout - bet} (total ${payout}).`
          : result === "PUSH"
            ? "Empate: te devuelven tu apuesta."
            : "La casa gana."),
    );
  if (gif) {
    embed.setImage(gif);
  }
  await ctx.finish({
    payout,
    type:
      result === "WIN"
        ? "GAME_WIN"
        : result === "PUSH"
          ? "REFUND"
          : "GAME_LOSS",
    embed,
  });
}

export const blackjackGame: Minigame = {
  id: "BLACKJACK",
  name: "Blackjack",
  description: "Llegale a 21 sin pasarte. El crupier se planta en 17.",
  async start(ctx: GameContext) {
    const state: BlackjackState = {
      player: [drawCard(), drawCard()],
      dealer: [drawCard(), drawCard()],
      doubled: false,
    };
    await ctx.setState(state);

    const playerBlackjack = isBlackjack(state.player);
    const dealerBlackjack = isBlackjack(state.dealer);
    if (playerBlackjack) {
      const push = dealerBlackjack;
      const payout = push ? ctx.session.betCoins : Math.round(ctx.session.betCoins * 2.5);
      const gif = await ctx.gif.getGif("blackjack ace");
      const embed = new EmbedBuilder()
        .setColor(push ? EMBED_COLOR : SUCCESS_COLOR)
        .setTitle(push ? "Ambos con blackjack" : "Blackjack natural")
        .setDescription(
          `**Crupier:** ${handLabel(state.dealer)}\n` +
            `**Tu mano:** ${handLabel(state.player)}\n\n` +
            (push
              ? "Empate: te devuelven tu apuesta."
              : `Cobras ${payout - ctx.session.betCoins} de premio (total ${payout}).`),
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({
        payout,
        type: push ? "REFUND" : "GAME_WIN",
        embed,
      });
      return {
        embeds: [embed],
        components: [],
      };
    }
    if (dealerBlackjack) {
      const gif = await ctx.gif.getGif("cards lose");
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("El crupier tiene blackjack")
        .setDescription(
          `**Crupier:** ${handLabel(state.dealer)}\n` +
            `**Tu mano:** ${handLabel(state.player)} (${handValue(state.player)})\n\n` +
            `Perdiste tu apuesta de ${ctx.session.betCoins}.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
      return {
        embeds: [embed],
        components: [],
      };
    }

    return {
      embeds: [buildEmbed(ctx, state)],
      components: buildComponents(ctx, state),
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    const state = (ctx.session.state ?? {}) as unknown as BlackjackState;
    if (action === "hit") {
      state.player.push(drawCard());
      await ctx.setState(state);
      const value = handValue(state.player);
      if (value > 21) {
        const gif = await ctx.gif.getGif("cards explode");
        const embed = new EmbedBuilder()
          .setColor(DANGER_COLOR)
          .setTitle("Te pasaste de 21")
          .setDescription(
            `**Tu mano:** ${handLabel(state.player)} (${value})\nPerdiste tu apuesta de ${ctx.session.betCoins}.`,
          );
        if (gif) {
          embed.setImage(gif);
        }
        await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
        return;
      }
      if (value === 21) {
        await resolveByStand(ctx, state);
        return;
      }
      await ctx.edit({
        embeds: [buildEmbed(ctx, state)],
        components: buildComponents(ctx, state),
      });
      return;
    }
    if (action === "stand") {
      await resolveByStand(ctx, state);
      return;
    }
    if (action === "double") {
      if (state.player.length !== 2 || state.doubled) {
        return;
      }
      if (
        !(await ctx.economy.canAfford(
          ctx.guildId,
          ctx.userId,
          ctx.session.betCoins,
          "COINS",
        ))
      ) {
        await ctx.reply("No te alcanza el saldo para doblar.");
        return;
      }
      await ctx.economy.spend(
        ctx.guildId,
        ctx.userId,
        ctx.session.betCoins,
        "COINS",
        "GAME_WAGER",
        { game: "BLACKJACK", sessionId: ctx.session.id, double: true },
      );
      state.doubled = true;
      const doubledBet = ctx.session.betCoins * 2;
      ctx.session.betCoins = doubledBet;
      await prisma.gameSession
        .update({ where: { id: ctx.session.id }, data: { betCoins: doubledBet } })
        .catch(() => undefined);
      state.player.push(drawCard());
      await ctx.setState(state);
      await resolveByStand(ctx, state);
    }
  },
  async onTimeout(_ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Blackjack expirado")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
