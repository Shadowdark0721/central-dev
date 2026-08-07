import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { gameManager } from "../services.js";
import type { GameId } from "@central-dev/shared";

async function runGame(
  interaction: ChatInputCommandInteraction,
  game: GameId,
  options: Record<string, string | number | undefined> = {},
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }
  const amount = interaction.options.getInteger("monto", true);
  await interaction.deferReply();
  await gameManager.create(interaction, game, amount, options);
}

export const gameCommands = [
  {
    name: "coinflip",
    builder: new SlashCommandBuilder()
      .setName("coinflip")
      .setDescription("Cara o cruz: apuesta y gana 2x si acertas")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      )
      .addStringOption((option) =>
        option
          .setName("cara")
          .setDescription("El lado que elegis (sino es al azar)")
          .addChoices(
            { name: "Cara", value: "CARA" },
            { name: "Cruz", value: "CRUZ" },
          ),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "COINFLIP", {
        side: interaction.options.getString("cara") ?? undefined,
      });
    },
  },
  {
    name: "dice",
    builder: new SlashCommandBuilder()
      .setName("dice")
      .setDescription("Dado: numero exacto paga 6x, sin numero arriba de 3 paga 2x")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      )
      .addIntegerOption((option) =>
        option
          .setName("numero")
          .setDescription("Numero exacto del dado (1-6)")
          .setMinValue(1)
          .setMaxValue(6),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "DICE", {
        number: interaction.options.getInteger("numero") ?? undefined,
      });
    },
  },
  {
    name: "higher-lower",
    builder: new SlashCommandBuilder()
      .setName("higher-lower")
      .setDescription("Adivina si la carta siguiente es mayor o menor")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "HIGHERLOWER");
    },
  },
  {
    name: "crash",
    builder: new SlashCommandBuilder()
      .setName("crash")
      .setDescription("El multiplicador sube: cobra antes de que explote")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "CRASH");
    },
  },
  {
    name: "blackjack",
    builder: new SlashCommandBuilder()
      .setName("blackjack")
      .setDescription("Llegale a 21 sin pasarte. El crupier se planta en 17")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "BLACKJACK");
    },
  },
  {
    name: "roulette",
    builder: new SlashCommandBuilder()
      .setName("roulette")
      .setDescription("Aposta a color, paridad, mitad o numero (pagos de ruleta con un cero)")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      )
      .addStringOption((option) =>
        option
          .setName("tipo")
          .setDescription("Tipo de apuesta")
          .setRequired(true)
          .addChoices(
            { name: "Rojo", value: "ROJO" },
            { name: "Negro", value: "NEGRO" },
            { name: "Par", value: "PAR" },
            { name: "Impar", value: "IMPAR" },
            { name: "Baja (1-18)", value: "BAJA" },
            { name: "Alta (19-36)", value: "ALTA" },
            { name: "Numero", value: "NUMERO" },
          ),
      )
      .addIntegerOption((option) =>
        option
          .setName("numero")
          .setDescription("Numero exacto (0-36), requerido si tipo es Numero")
          .setMinValue(0)
          .setMaxValue(36),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const tipo = interaction.options.getString("tipo", true);
      const numero = interaction.options.getInteger("numero");
      if (tipo === "NUMERO" && numero === null) {
        await interaction.reply({
          content: "Para apostar a numero necesitas elegir el numero (0-36).",
          flags: "Ephemeral",
        });
        return;
      }
      await runGame(interaction, "ROULETTE", {
        tipo,
        numero: numero ?? undefined,
      });
    },
  },
  {
    name: "fishing",
    builder: new SlashCommandBuilder()
      .setName("fishing")
      .setDescription("Lanza el anzuelo y atrapa el pez cuando pique")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const guildId = interaction.guildId!;
      const count = await prisma.economyFish.count({
        where: { guildId, enabled: true },
      });
      if (count === 0) {
        await interaction.reply({
          content:
            "No hay peces configurados. Un admin debe correr /economia setup.",
          flags: "Ephemeral",
        });
        return;
      }
      await runGame(interaction, "FISHING");
    },
  },
  {
    name: "trivia",
    builder: new SlashCommandBuilder()
      .setName("trivia")
      .setDescription("Responde una pregunta antes de que se acabe el tiempo")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const guildId = interaction.guildId!;
      const count = await prisma.economyTriviaQuestion.count({
        where: { guildId, enabled: true },
      });
      if (count === 0) {
        await interaction.reply({
          content:
            "No hay preguntas de trivia configuradas. Un admin debe correr /economia setup.",
          flags: "Ephemeral",
        });
        return;
      }
      await runGame(interaction, "TRIVIA");
    },
  },
  {
    name: "dungeon",
    builder: new SlashCommandBuilder()
      .setName("dungeon")
      .setDescription("Cinco etapas de combate. El boss da gemas y sube de nivel")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "DUNGEON");
    },
  },
  {
    name: "mines",
    builder: new SlashCommandBuilder()
      .setName("mines")
      .setDescription("Revela celdas seguras y cobra antes de pisar una bomba")
      .addIntegerOption((option) =>
        option
          .setName("monto")
          .setDescription("Cuanto apostas")
          .setMinValue(1)
          .setRequired(true),
      )
      .addIntegerOption((option) =>
        option
          .setName("bombas")
          .setDescription("Cuantas bombas ocultas (1-15)")
          .setMinValue(1)
          .setMaxValue(15),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      await runGame(interaction, "MINES", {
        bombs: interaction.options.getInteger("bombas") ?? 3,
      });
    },
  },
];
