import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { prisma } from "@central-dev/db";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  SUCCESS_COLOR,
} from "@central-dev/shared";
import type { GameContext, Minigame } from "../MinigameEngine.js";
import { encodeMinigameAction } from "../MinigameEngine.js";

const TRIVIA_TIME_MS = 20000;
const ANSWER_LABELS = ["A", "B", "C", "D"];

interface TriviaState {
  questionId: string;
  question: string;
  options: string[];
  answerIndex: number;
  reward: number;
  expiresAt: number;
}

function buildEmbed(
  ctx: GameContext,
  state: TriviaState,
  remaining: number,
): EmbedBuilder {
  const lines = state.options
    .map(
      (option, index) => `**${ANSWER_LABELS[index] ?? "?"}.** ${option}`,
    )
    .join("\n");
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("Trivia")
    .setDescription(
      `${state.question}\n\n${lines}\n\nPremio: **${state.reward}**\nTiempo restante: **${remaining}s**`,
    );
}

function buildComponents(ctx: GameContext): ActionRowBuilder<ButtonBuilder>[] {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    ANSWER_LABELS.map((label, index) =>
      new ButtonBuilder()
        .setCustomId(encodeMinigameAction(ctx.session.id, String(index)))
        .setLabel(label)
        .setStyle(ButtonStyle.Primary),
    ),
  );
  return [row];
}

async function runTick(ctx: GameContext): Promise<void> {
  const state = (ctx.session.state ?? {}) as unknown as TriviaState;
  const remaining = Math.max(0, Math.ceil((state.expiresAt - Date.now()) / 1000));
  if (remaining <= 0) {
    const gif = await ctx.gif.getGif("time up clock");
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle("Tiempo agotado")
      .setDescription("No respondiste a tiempo. Perdiste tu apuesta.");
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
    return;
  }
  await ctx.edit({
    embeds: [buildEmbed(ctx, state, remaining)],
    components: buildComponents(ctx),
  });
}

export const triviaGame: Minigame = {
  id: "TRIVIA",
  name: "Trivia",
  description: "Responde la pregunta antes de que se acabe el tiempo.",
  async start(ctx: GameContext) {
    let questions = await prisma.economyTriviaQuestion.findMany({
      where: { guildId: ctx.guildId, enabled: true },
    });
    if (questions.length === 0) {
      await ctx.economy.seedDefaults(ctx.guildId);
      questions = await prisma.economyTriviaQuestion.findMany({
        where: { guildId: ctx.guildId, enabled: true },
      });
    }
    if (questions.length === 0) {
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("Sin preguntas")
        .setDescription(
          "No hay preguntas de trivia configuradas. Tu apuesta fue devuelta.",
        );
      await ctx.finish({ payout: ctx.bet, type: "REFUND", embed });
      return { embeds: [embed], components: [] };
    }
    const picked = questions[Math.floor(Math.random() * questions.length)];
    const options = (
      picked.options as unknown as { index: number; text: string }[]
    ).map((option) => option.text);
    const state: TriviaState = {
      questionId: picked.id,
      question: picked.question,
      options,
      answerIndex: picked.answerIndex,
      reward: picked.reward,
      expiresAt: Date.now() + TRIVIA_TIME_MS,
    };
    await ctx.setState(state);
    ctx.tick(() => runTick(ctx), 1000);
    return {
      embeds: [buildEmbed(ctx, state, Math.ceil(TRIVIA_TIME_MS / 1000))],
      components: buildComponents(ctx),
    };
  },
  async handleButton(ctx: GameContext, action: string) {
    const picked = Number(action);
    if (!Number.isInteger(picked) || picked < 0 || picked >= ANSWER_LABELS.length) {
      return;
    }
    const state = (ctx.session.state ?? {}) as unknown as TriviaState;
    const correct = picked === state.answerIndex;
    const correctLabel = `**${ANSWER_LABELS[state.answerIndex] ?? "?"}. ${state.options[state.answerIndex] ?? "?"}**`;
    if (correct) {
      const payout = state.reward;
      const gif = await ctx.gif.getGif("celebration confetti");
      const embed = new EmbedBuilder()
        .setColor(SUCCESS_COLOR)
        .setTitle("Correcto")
        .setDescription(
          `La respuesta era ${correctLabel}.\nGanaste **${payout}**.`,
        );
      if (gif) {
        embed.setImage(gif);
      }
      await ctx.finish({ payout, type: "GAME_WIN", embed });
      return;
    }
    const gif = await ctx.gif.getGif("wrong answer");
    const embed = new EmbedBuilder()
      .setColor(DANGER_COLOR)
      .setTitle("Incorrecto")
      .setDescription(
        `La respuesta correcta era ${correctLabel}.\nPerdiste tu apuesta de ${ctx.bet}.`,
      );
    if (gif) {
      embed.setImage(gif);
    }
    await ctx.finish({ payout: 0, type: "GAME_LOSS", embed });
  },
  async onTimeout(ctx: GameContext) {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Trivia expirada")
      .setDescription("Se acabo el tiempo. Tu apuesta fue devuelta.");
  },
};
