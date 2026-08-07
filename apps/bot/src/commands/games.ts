import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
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
