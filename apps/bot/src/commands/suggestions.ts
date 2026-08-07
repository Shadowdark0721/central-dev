import {
  EmbedBuilder,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ModalBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { suggestionService } from "../services.js";
import { canReviewSuggestions } from "../util/admin.js";

function openCreateModal(interaction: ChatInputCommandInteraction): void {
  const modal = new ModalBuilder()
    .setCustomId("sugerencia-create")
    .setTitle("Nueva sugerencia");
  const title = new TextInputBuilder()
    .setCustomId("sugerencia-title")
    .setLabel("Titulo")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(true);
  const description = new TextInputBuilder()
    .setCustomId("sugerencia-description")
    .setLabel("Descripcion")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(2000)
    .setRequired(false);
  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(title),
    new ActionRowBuilder<TextInputBuilder>().addComponents(description),
  );
  void interaction.showModal(modal);
}

async function runDecide(
  interaction: ChatInputCommandInteraction,
  decision: "approve" | "reject",
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }
  const member = interaction.member as GuildMember;
  if (!(await canReviewSuggestions(member))) {
    await interaction.reply({
      content:
        "Solo roles de revisar sugerencias (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }
  const suggestionId =
    interaction.options.getString("id")?.trim() ?? "";

  if (!suggestionId) {
    const pending = await prisma.suggestion.findFirst({
      where: {
        guildId: interaction.guildId!,
        status: "PENDING",
      },
      orderBy: { createdAt: "asc" },
    });
    if (!pending) {
      await interaction.reply({
        content: "No hay sugerencias pendientes por decidir.",
        flags: "Ephemeral",
      });
      return;
    }
    const result = await suggestionService.decide(
      pending.id,
      member.id,
      decision,
    );
    await interaction.reply({
      content: result.message,
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await suggestionService.decide(
    suggestionId,
    member.id,
    decision,
  );
  await interaction.editReply({ content: result.message });
}

export const suggestionCommands = [
  {
    name: "sugerencia",
    builder: new SlashCommandBuilder()
      .setName("sugerencia")
      .setDescription("Sistema de sugerencias de la comunidad")
      .addSubcommand((sub) =>
        sub
          .setName("crear")
          .setDescription("Abre el formulario para crear una sugerencia"),
      )
      .addSubcommand((sub) =>
        sub
          .setName("aprobar")
          .setDescription("Aprueba una sugerencia pendiente")
          .addStringOption((option) =>
            option
              .setName("id")
              .setDescription("Id de la sugerencia (opcional: toma la mas antigua)")
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("rechazar")
          .setDescription("Rechaza una sugerencia pendiente")
          .addStringOption((option) =>
            option
              .setName("id")
              .setDescription("Id de la sugerencia (opcional: toma la mas antigua)")
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("listar")
          .setDescription("Lista tus sugerencias"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        await interaction.reply({
          content: "Este comando solo funciona dentro de un servidor.",
          flags: "Ephemeral",
        });
        return;
      }
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === "crear") {
        const guildRow = await prisma.guild.findUnique({
          where: { id: interaction.guildId! },
        });
        if (
          guildRow?.suggestionChannelId &&
          interaction.channelId !== guildRow.suggestionChannelId
        ) {
          await interaction.reply({
            content: `Las sugerencias se crean solo en <#${guildRow.suggestionChannelId}>.`,
            flags: "Ephemeral",
          });
          return;
        }
        openCreateModal(interaction);
        return;
      }
      if (subcommand === "aprobar" || subcommand === "rechazar") {
        await runDecide(
          interaction,
          subcommand === "aprobar" ? "approve" : "reject",
        );
        return;
      }
      if (subcommand === "listar") {
        const result = await suggestionService.listForAuthor(
          interaction.guildId!,
          interaction.member.user.id,
          1,
        );
        if (result.items.length === 0) {
          await interaction.reply({
            content: "Aun no tienes sugerencias.",
            flags: "Ephemeral",
          });
          return;
        }
        const embed = new EmbedBuilder()
          .setTitle("Tus sugerencias")
          .setDescription(
            result.items
              .map(
                (suggestion, index) =>
                  `${index + 1}. **${suggestion.title}** — ${
                    suggestion.status === "PENDING"
                      ? "pendiente"
                      : suggestion.status === "APPROVED"
                        ? "aprobada"
                        : "rechazada"
                  } (${suggestion.upvotes} a favor / ${suggestion.downvotes} en contra)`,
              )
              .join("\n"),
          );
        await interaction.reply({
          embeds: [embed],
          flags: "Ephemeral",
        });
      }
    },
  },
];
