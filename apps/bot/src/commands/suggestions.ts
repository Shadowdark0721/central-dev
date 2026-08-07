import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type MessageContextMenuCommandInteraction,
  type UserContextMenuCommandInteraction,
} from "discord.js";
import { prisma } from "@central-dev/db";
import {
  suggestionService,
  suggestionSetupService,
} from "../services.js";
import { canReviewSuggestions, isGuildAdmin } from "../util/admin.js";

function openCreateModal(interaction: ChatInputCommandInteraction): void {
  void interaction.showModal(suggestionService.buildCreateModal());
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
    let pending = await prisma.suggestion.findFirst({
      where: {
        guildId: interaction.guildId!,
        status: "IN_REVIEW",
      },
      orderBy: { createdAt: "asc" },
    });
    if (!pending) {
      pending = await prisma.suggestion.findFirst({
        where: {
          guildId: interaction.guildId!,
          status: "PENDING",
        },
        orderBy: { createdAt: "asc" },
      });
    }
    if (!pending) {
      await interaction.reply({
        content: "No hay sugerencias en revision ni pendientes por decidir.",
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
      )
      .addSubcommand((sub) =>
        sub
          .setName("setup")
          .setDescription(
            "Crea la categoria y el canal de sugerencias con su boton (solo admins)",
          ),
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
        const allowedChannels = [
          guildRow?.suggestionChannelId,
          guildRow?.suggestionPanelChannelId,
        ].filter(Boolean);
        if (
          allowedChannels.length > 0 &&
          !allowedChannels.includes(interaction.channelId)
        ) {
          await interaction.reply({
            content:
              "Las sugerencias se crean con el boton del canal de sugerencias o con este comando ahi mismo.",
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
      if (subcommand === "setup") {
        const member = interaction.member as GuildMember;
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "No tienes permisos para configurar el servidor.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await suggestionSetupService.run(interaction.guild!);
        if (!result.ok) {
          await interaction.editReply({
            content: `Fallo el setup: ${result.reason ?? "error desconocido"}`,
          });
          return;
        }
        const actionLabel = (action?: string) => {
          if (action === "created") return "creado";
          if (action === "moved") return "movido a SUGERENCIAS";
          if (action === "kept") return "ya en SUGERENCIAS";
          return "listo";
        };
        const lines = [
          "Setup de sugerencias completado.",
          `Categoria: ${result.categoryAction === "created" ? "creada" : "reusada"}`,
          `Canal publico: ${actionLabel(result.channelAction)}`,
          `Canal de revision (staff): ${actionLabel(result.reviewChannelAction)}`,
          `Boton: ${result.messageAction === "created" ? "embed publicado" : "embed actualizado"}`,
          result.channelId ? `Publico en <#${result.channelId}>` : "",
          result.reviewChannelId
            ? `Revision en <#${result.reviewChannelId}>`
            : "",
        ].filter(Boolean);
        await interaction.editReply({ content: lines.join("\n") });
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
                      : suggestion.status === "IN_REVIEW"
                        ? "en revision"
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

export interface SuggestionContextMenuHandler {
  name: string;
  type: ApplicationCommandType.User;
  builder: ContextMenuCommandBuilder;
  execute: (
    interaction:
      | MessageContextMenuCommandInteraction
      | UserContextMenuCommandInteraction,
  ) => Promise<void>;
}

async function runDecideOnAuthor(
  interaction: UserContextMenuCommandInteraction,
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
  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await suggestionService.decideLatestForAuthor(
    interaction.guildId,
    interaction.targetUser.id,
    member.id,
    decision,
  );
  await interaction.editReply({ content: result.message });
}

export const suggestionContextMenus: SuggestionContextMenuHandler[] = [
  {
    name: "Aprobar sugerencia",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Aprobar sugerencia")
      .setType(ApplicationCommandType.User)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      await runDecideOnAuthor(interaction, "approve");
    },
  },
  {
    name: "Rechazar sugerencia",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Rechazar sugerencia")
      .setType(ApplicationCommandType.User)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      await runDecideOnAuthor(interaction, "reject");
    },
  },
];
