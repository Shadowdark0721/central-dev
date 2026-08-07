import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { EMBED_COLOR } from "@central-dev/shared";
import { activityService } from "../services.js";
import { isGuildAdmin } from "../util/admin.js";

export const activityCommands = [
  {
    name: "actividad",
    builder: new SlashCommandBuilder()
      .setName("actividad")
      .setDescription("Sistema de actividad del servidor")
      .addSubcommand((sub) =>
        sub.setName("ver").setDescription("Ve tu actividad y rol mas cercano"),
      )
      .addSubcommand((sub) =>
        sub
          .setName("setup")
          .setDescription(
            "Crea y registra los roles de actividad por mensajes y rachas",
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
      const member = interaction.member as GuildMember;
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === "ver") {
        const stats = await activityService.myStats(
          interaction.guildId!,
          member.id,
        );
        const embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle(`Actividad de ${member.displayName}`)
          .addFields(
            { name: "Mensajes totales", value: String(stats.totalMessages), inline: true },
            { name: "Racha actual", value: String(stats.currentStreak), inline: true },
            { name: "Mejor racha", value: String(stats.longestStreak), inline: true },
            {
              name: "Rol de mensajes mas cercano",
              value: stats.nextMessagesRole
                ? `<@&${stats.nextMessagesRole.roleId}> (${stats.nextMessagesRole.threshold} mensajes)`
                : "Sin roles de mensajes pendientes",
            },
            {
              name: "Rol de racha mas cercano",
              value: stats.nextStreakRole
                ? `<@&${stats.nextStreakRole.roleId}> (${stats.nextStreakRole.threshold} dias)`
                : "Sin roles de racha pendientes",
            },
          );
        await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
        return;
      }
      if (subcommand === "setup") {
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "Solo el owner o un admin puede ejecutar el setup.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await activityService.runSetup(interaction.guildId!);
        if (!result.ok) {
          await interaction.editReply({
            content: `Fallo el setup: ${result.reason ?? "error desconocido"}`,
          });
          return;
        }
        await interaction.editReply({
          content: `Setup de actividad listo. Creados: ${result.created.length} (${result.created.join(", ") || "ninguno"}). Ya existian: ${result.existing.length}. Roles registrados: ${result.registered}. Asignados a los que ya cumplian: ${result.assigned}.`,
        });
      }
    },
  },
];
