import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { setupService } from "../services.js";
import { isGuildAdmin } from "../util/admin.js";

export const setupCommands = [
  {
    name: "setup",
    builder: new SlashCommandBuilder()
      .setName("setup")
      .setDescription(
        "Configura automaticamente categoria, canales, panel y razones",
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
      if (!(await isGuildAdmin(member))) {
        await interaction.reply({
          content: "No tienes permisos para configurar el servidor.",
          flags: "Ephemeral",
        });
        return;
      }
      await interaction.deferReply({ flags: "Ephemeral" });
      const result = await setupService.run(interaction.guild!);
      const label = (action?: string) => {
        if (action === "created") return "creado";
        if (action === "moved") return "movido a TICKETS";
        if (action === "kept") return "ya en TICKETS";
        return "listo";
      };
      const lines = [
        result.ok
          ? "Setup completado."
          : `Fallo el setup: ${result.reason ?? "error desconocido"}`,
        `Categoria: ${result.categoryAction === "created" ? "creada" : "reusada"}`,
        `Panel: ${label(result.panelAction)}`,
        `Transcripciones: ${label(result.transcriptAction)}`,
        `Razones sembradas: ${result.reasonsSeeded}`,
      ];
      if (result.panelChannelId) {
        lines.push(`Panel en <#${result.panelChannelId}>`);
      }
      if (result.transcriptChannelId) {
        lines.push(`Transcripciones en <#${result.transcriptChannelId}>`);
      }
      await interaction.editReply({ content: lines.join("\n") });
    },
  },
];
