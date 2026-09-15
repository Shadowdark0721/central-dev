import {
  ActionRowBuilder,
  ButtonBuilder,
  EmbedBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from "discord.js";
import { Prisma, prisma } from "@central-dev/db";
import type {
  EconomyGameConfig,
  EconomyTransactionType,
  GameSession,
} from "@central-dev/db";
import {
  COMMUNITY_FEED_JACKPOT_MIN_NET,
  DANGER_COLOR,
  EMBED_COLOR,
  SESSION_CLEANUP_INTERVAL_MS,
  SESSION_TTL_MS,
  SUCCESS_COLOR,
  type GameId,
} from "@central-dev/shared";
import { logger } from "../../logger.js";
import { communityFeedService } from "../community/feed.js";
import { EconomyError } from "./EconomyService.js";
import type { EconomyService } from "./EconomyService.js";
import type { GifEngine } from "./GifEngine.js";

export interface GameEmbedPayload {
  embeds: EmbedBuilder[];
  components: ActionRowBuilder<ButtonBuilder>[];
}

export interface GameContext {
  session: GameSession;
  guildId: string;
  channelId: string;
  userId: string;
  bet: number;
  config: EconomyGameConfig;
  gif: GifEngine;
  resolved: boolean;
  isResolved: () => boolean;
  economy: EconomyService;
  edit: (payload: GameEmbedPayload) => Promise<void>;
  reply: (content: string) => Promise<void>;
  setState: (state: unknown) => Promise<void>;
  tick: (callback: () => Promise<void>, intervalMs: number) => void;
  finish: (options: {
    payout: number;
    type: EconomyTransactionType;
    embed: EmbedBuilder;
    components?: ActionRowBuilder<ButtonBuilder>[];
  }) => Promise<void>;
}

export interface Minigame {
  id: GameId;
  name: string;
  description: string;
  start(ctx: GameContext): Promise<GameEmbedPayload>;
  handleButton(ctx: GameContext, action: string, data?: string): Promise<void>;
  onTimeout(ctx: GameContext): Promise<EmbedBuilder>;
}

export function encodeMinigameAction(
  sessionId: string,
  action: string,
  data?: string,
): string {
  const nonce = Math.random().toString(36).slice(2, 7);
  return `minigame:${sessionId}:${action}:${data ?? ""}:${nonce}`;
}

export class MinigameEngine {
  private games = new Map<GameId, Minigame>();
  private timers = new Map<string, NodeJS.Timeout>();
  private editors = new Map<
    string,
    (payload: GameEmbedPayload) => Promise<void>
  >();
  private resolvedSessions = new Set<string>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly economyService: EconomyService,
    private readonly gifEngine: GifEngine,
  ) {}

  register(game: Minigame): void {
    this.games.set(game.id, game);
  }

  get(id: GameId): Minigame | undefined {
    return this.games.get(id);
  }

  list(): Minigame[] {
    return [...this.games.values()];
  }

  start(): void {
    if (this.cleanupTimer) {
      return;
    }
    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpired().catch((err) =>
        logger.error(err, "Fallo el cleanup de minijuegos"),
      );
    }, SESSION_CLEANUP_INTERVAL_MS);
  }

  private async safeGameConfig(
    guildId: string,
    game: GameId,
  ): Promise<EconomyGameConfig> {
    try {
      return await this.economyService.getGameConfig(guildId, game);
    } catch {
      await this.economyService.seedGamesIfMissing(guildId);
      return this.economyService.getGameConfig(guildId, game);
    }
  }

  private clearTimers(sessionId: string): void {
    const timer = this.timers.get(sessionId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(sessionId);
    }
  }

  async create(
    interaction: ChatInputCommandInteraction,
    gameId: GameId,
    amount: number,
    options: Record<string, string | number | undefined> = {},
  ): Promise<void> {
    const game = this.games.get(gameId);
    if (!game) {
      await interaction
        .editReply({ content: "Ese minijuego no esta registrado." })
        .catch(() => undefined);
      return;
    }
    if (!interaction.inGuild() || !interaction.member) {
      await interaction
        .editReply({ content: "Este juego solo funciona dentro de un servidor." })
        .catch(() => undefined);
      return;
    }
    const guildId = interaction.guildId!;
    const userId = interaction.member.user.id;
    const channelId = interaction.channelId;
    if (!interaction.channel?.isTextBased()) {
      await interaction
        .editReply({ content: "Este juego requiere un canal de texto." })
        .catch(() => undefined);
      return;
    }

    const config = await this.safeGameConfig(guildId, gameId);
    if (!config.enabled) {
      await interaction
        .editReply({ content: `${game.name} esta desactivado en este servidor.` })
        .catch(() => undefined);
      return;
    }
    if (
      !Number.isInteger(amount) ||
      amount < config.minBet ||
      amount > config.maxBet
    ) {
      await interaction
        .editReply({
          content: `La apuesta debe ser un numero entre ${config.minBet} y ${config.maxBet}.`,
        })
        .catch(() => undefined);
      return;
    }
    if (!(await this.economyService.canAfford(guildId, userId, amount, "COINS"))) {
      await interaction
        .editReply({ content: "No tenes saldo suficiente en la wallet." })
        .catch(() => undefined);
      return;
    }
    const active = await prisma.gameSession.findFirst({
      where: { guildId, userId, game: gameId, status: "ACTIVE" },
    });
    if (active) {
      await interaction
        .editReply({
          content: `Ya tenes una partida de ${game.name} en curso. Terminala primero.`,
        })
        .catch(() => undefined);
      return;
    }

    let session: GameSession | null = null;
    try {
      session = await prisma.gameSession.create({
        data: {
          guildId,
          channelId,
          userId,
          game: gameId,
          betCoins: amount,
          state: options,
          expiresAt: new Date(Date.now() + SESSION_TTL_MS),
        },
      });
      await this.economyService.spend(
        guildId,
        userId,
        amount,
        "COINS",
        "GAME_WAGER",
        { game: gameId },
      );
    } catch (err) {
      if (session) {
        await prisma.gameSession
          .delete({ where: { id: session.id } })
          .catch(() => undefined);
      }
      const message =
        err instanceof EconomyError
          ? err.message
          : "No se pudo debitar tu apuesta.";
      await interaction
        .editReply({ content: message })
        .catch(() => undefined);
      return;
    }

    if (!session) {
      return;
    }
    let context: GameContext | null = null;
    const editor = async (payload: GameEmbedPayload): Promise<void> => {
      await interaction
        .editReply({ embeds: payload.embeds, components: payload.components })
        .catch(() => undefined);
    };
    this.editors.set(session.id, editor);
    context = this.buildContext(session, config, editor, async () => undefined);

    try {
      const initial = await game.start(context);
      if (!context.resolved) {
        await editor(initial);
        const message = await interaction.fetchReply().catch(() => null);
        if (message) {
          await prisma.gameSession
            .update({
              where: { id: session.id },
              data: { messageId: message.id },
            })
            .catch(() => undefined);
        }
      }
    } catch (err) {
      this.clearTimers(session.id);
      this.editors.delete(session.id);
      await prisma.gameSession
        .updateMany({
          where: { id: session.id, status: "ACTIVE" },
          data: { status: "FINISHED", finishedAt: new Date() },
        })
        .catch(() => undefined);
      await this.economyService
        .grant(guildId, userId, amount, "COINS", "REFUND", {
          game: gameId,
          reason: "start_failed",
        })
        .catch(() => undefined);
      const detail = err instanceof Error ? err.message : "error desconocido";
      await interaction
        .editReply({
          content: `No se pudo iniciar ${game.name} y se devolvio tu apuesta. ${detail}`,
        })
        .catch(() => undefined);
    }
  }

  async handleCustomId(interaction: ButtonInteraction): Promise<void> {
    const parts = interaction.customId.split(":");
    if (parts[0] !== "minigame") {
      return;
    }
    const sessionId = parts[1];
    const action = parts[2];
    const data = parts[3] || undefined;
    if (!sessionId || !action) {
      return;
    }
    const session = await prisma.gameSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      await interaction
        .reply({ content: "Esa partida ya no existe.", flags: "Ephemeral" })
        .catch(() => undefined);
      return;
    }
    if (session.userId !== interaction.user.id) {
      await interaction
        .reply({ content: "Esta partida no es tuya.", flags: "Ephemeral" })
        .catch(() => undefined);
      return;
    }
    if (session.status !== "ACTIVE") {
      await interaction
        .reply({ content: "Esa partida ya termino.", flags: "Ephemeral" })
        .catch(() => undefined);
      return;
    }
    if (session.expiresAt.getTime() < Date.now()) {
      await this.timeoutSession(session);
      await interaction
        .reply({
          content: "La partida expiro y se devolvio tu apuesta.",
          flags: "Ephemeral",
        })
        .catch(() => undefined);
      return;
    }
    const game = this.games.get(session.game as GameId);
    if (!game) {
      return;
    }
    const config = await this.safeGameConfig(
      session.guildId,
      session.game as GameId,
    );
    const editor = async (payload: GameEmbedPayload): Promise<void> => {
      await interaction
        .deferUpdate()
        .catch(() => undefined);
      await interaction
        .editReply({ embeds: payload.embeds, components: payload.components })
        .catch(() => undefined);
    };
    const context = this.buildContext(
      session,
      config,
      editor,
      async (content: string) => {
        await interaction
          .reply({ content, flags: "Ephemeral" })
          .catch(() => undefined);
      },
    );
    try {
      await game.handleButton(context, action, data);
    } catch (err) {
      logger.error(
        { err, sessionId, action },
        "Fallo el boton de un minijuego",
      );
    }
  }

  private buildContext(
    session: GameSession,
    config: EconomyGameConfig,
    edit: (payload: GameEmbedPayload) => Promise<void>,
    reply: (content: string) => Promise<void>,
  ): GameContext {
    const context: GameContext = {
      session,
      guildId: session.guildId,
      channelId: session.channelId,
      userId: session.userId,
      get bet() {
        return session.betCoins;
      },
      config,
      gif: this.gifEngine,
      resolved: false,
      isResolved: () => this.resolvedSessions.has(session.id),
      economy: this.economyService,
      edit,
      reply,
      setState: async (state: unknown) => {
        session.state = state as GameSession["state"];
        await prisma.gameSession
          .update({
            where: { id: session.id },
            data: { state: state as Prisma.InputJsonValue },
          })
          .catch(() => undefined);
      },
      tick: (callback: () => Promise<void>, intervalMs: number) => {
        this.clearTimers(session.id);
        const timer = setInterval(() => {
          void callback().catch((err) =>
            logger.error(err, "Fallo el tick de un minijuego"),
          );
        }, intervalMs);
        this.timers.set(session.id, timer);
      },
      finish: async (options) => {
        await this.resolveSession(context, options);
      },
    };
    return context;
  }

  private async resolveSession(
    context: GameContext,
    options: {
      payout: number;
      type: EconomyTransactionType;
      embed: EmbedBuilder;
      components?: ActionRowBuilder<ButtonBuilder>[];
    },
  ): Promise<void> {
    const session = context.session;
    if (context.resolved) {
      return;
    }
    context.resolved = true;
    const guarded = await prisma.gameSession.updateMany({
      where: { id: session.id, status: "ACTIVE" },
      data: { status: "FINISHED", finishedAt: new Date() },
    });
    if (guarded.count === 0) {
      return;
    }
    this.resolvedSessions.add(session.id);
    this.clearTimers(session.id);
    this.editors.delete(session.id);
    let payout = options.payout;
    if (payout > 0) {
      try {
        await this.economyService.grant(
          session.guildId,
          session.userId,
          payout,
          "COINS",
          options.type,
          { game: session.game, sessionId: session.id },
        );
      } catch (err) {
        logger.error(err, "Fallo el payout de un minijuego");
        payout = 0;
      }
    }
    const net = payout - session.betCoins;
    await prisma.gameRecord
      .create({
        data: {
          guildId: session.guildId,
          userId: session.userId,
          game: session.game,
          bet: session.betCoins,
          payout,
          net,
        },
      })
      .catch(() => undefined);
    if (net >= COMMUNITY_FEED_JACKPOT_MIN_NET) {
      await communityFeedService
        .jackpot(session.guildId, session.userId, {
          game: session.game,
          net,
          bet: session.betCoins,
        })
        .catch(() => undefined);
    }
    await context
      .edit({ embeds: [options.embed], components: options.components ?? [] })
      .catch(() => undefined);
  }

  private async timeoutSession(session: GameSession): Promise<void> {
    const guarded = await prisma.gameSession.updateMany({
      where: { id: session.id, status: "ACTIVE" },
      data: { status: "TIMEOUT", finishedAt: new Date() },
    });
    if (guarded.count === 0) {
      return;
    }
    this.resolvedSessions.add(session.id);
    this.clearTimers(session.id);
    const editor = this.editors.get(session.id);
    this.editors.delete(session.id);
    const game = this.games.get(session.game as GameId);
    let embed: EmbedBuilder;
    if (game) {
      const config = await this.safeGameConfig(
        session.guildId,
        session.game as GameId,
      );
      const context = this.buildContext(
        session,
        config,
        async (payload) => {
          if (editor) {
            await editor(payload).catch(() => undefined);
          }
        },
        async () => undefined,
      );
      try {
        embed = await game.onTimeout(context);
      } catch (err) {
        logger.error(err, "Fallo onTimeout de un minijuego");
        embed = this.defaultTimeoutEmbed(session.game);
      }
    } else {
      embed = this.defaultTimeoutEmbed(session.game);
    }
    await this.economyService
      .grant(
        session.guildId,
        session.userId,
        session.betCoins,
        "COINS",
        "REFUND",
        {
          game: session.game,
          sessionId: session.id,
          reason: "timeout",
        },
      )
      .catch(() => undefined);
    await prisma.gameRecord
      .create({
        data: {
          guildId: session.guildId,
          userId: session.userId,
          game: session.game,
          bet: session.betCoins,
          payout: session.betCoins,
          net: 0,
        },
      })
      .catch(() => undefined);
    if (editor) {
      await editor({ embeds: [embed], components: [] }).catch(() => undefined);
    }
  }

  private defaultTimeoutEmbed(game: string): EmbedBuilder {
    return new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Tiempo agotado")
      .setDescription(
        `La partida de ${game} expiro y tu apuesta fue devuelta.`,
      );
  }

  private async cleanupExpired(): Promise<void> {
    const expired = await prisma.gameSession.findMany({
      where: { status: "ACTIVE", expiresAt: { lt: new Date() } },
      take: 50,
    });
    for (const session of expired) {
      await this.timeoutSession(session);
    }
  }
}


