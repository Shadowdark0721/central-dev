import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { applicationService } from "../services.js";
import {
  canAnnounceApplications,
  canReviewApplications,
} from "../util/admin.js";

export const applicationCommands = [
  {
    name: "postulacion",
    builder: new SlashCommandBuilder()
      .setName("postulacion")
      .setDescription("Gestion de postulaciones a staff")
      .addSubcommand((sub) =>
        sub
          .setName("aprobar")
          .setDescription("Aprueba una postulacion (solo marca en DB)")
          .addStringOption((option) =>
            option
              .setName("id")
              .setDescription("ID de la postulacion")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("rechazar")
          .setDescription("Rechaza una postulacion (solo marca en DB)")
          .addStringOption((option) =>
            option
              .setName("id")
              .setDescription("ID de la postulacion")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("anunciar")
          .setDescription(
            "Asigna rol, manda DM y anuncia a los aceptados pendientes",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("terminar")
          .setDescription("Manda DM de rechazo a los no seleccionados"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        await interaction.reply({
          content: "Este comando solo funciona dentro de un servidor.",
          flags: "Ephemeral",
        });
        return;
      }

      const member = interaction.member as GuildMember;
      const subcommand = interaction.options.getSubcommand();

      if (subcommand === "aprobar" || subcommand === "rechazar") {
        if (!(await canReviewApplications(member))) {
          await interaction.reply({
            content: "No tienes permisos para revisar postulaciones.",
            flags: "Ephemeral",
          });
          return;
        }
        const applicationId = interaction.options.getString("id", true);
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await applicationService.decide(
          applicationId,
          subcommand === "aprobar" ? "approve" : "reject",
          member.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }

      if (subcommand === "anunciar" || subcommand === "terminar") {
        if (!(await canAnnounceApplications(member))) {
          await interaction.reply({
            content: "No tienes permisos para anunciar postulaciones.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const result =
          subcommand === "anunciar"
            ? await applicationService.announce(interaction.guildId)
            : await applicationService.terminate(interaction.guildId);
        if (!result.ok) {
          await interaction.editReply({
            content: `Fallo: ${result.reason ?? "error desconocido"}`,
          });
          return;
        }
        const lines = [`Total: ${result.total ?? 0}`];
        if (result.assigned !== undefined) {
          lines.push(`Rol asignado: ${result.assigned}`);
        }
        if (result.dmSent !== undefined) {
          lines.push(`DM enviados: ${result.dmSent}`);
        }
        if (result.announced !== undefined) {
          lines.push(`Anunciados: ${result.announced}`);
        }
        await interaction.editReply({ content: lines.join("\n") });
      }
    },
  },
];
