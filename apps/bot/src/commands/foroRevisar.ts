import {
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type ThreadChannel,
} from "discord.js";
import { canModerateForums } from "../util/admin.js";
import { forumClassifierService } from "../modules/ai/ForumClassifierService.js";

async function ensureMember(
  interaction: ChatInputCommandInteraction,
): Promise<GuildMember | null> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return null;
  }
  if (interaction.member instanceof Object && "permissions" in interaction.member) {
    return interaction.member as GuildMember;
  }
  return interaction.guild!.members.fetch(interaction.user.id).catch(() => null);
}

async function resolveThread(
  interaction: ChatInputCommandInteraction,
): Promise<ThreadChannel | null> {
  const selected = interaction.options.getChannel("post");
  if (
    selected &&
    (selected.type === ChannelType.PublicThread ||
      selected.type === ChannelType.PrivateThread ||
      selected.type === ChannelType.AnnouncementThread)
  ) {
    const fetched = await interaction.guild?.channels.fetch(selected.id).catch(() => null);
    if (fetched?.isThread()) return fetched;
  }
  if (interaction.channel?.isThread()) {
    return interaction.channel;
  }
  return null;
}

export const foroRevisarCommands = [
  {
    name: "foro-revisar",
    builder: new SlashCommandBuilder()
      .setName("foro-revisar")
      .setDescription("Pasa la IA por un post de foro ya publicado y aplica el aviso que corresponda")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .addChannelOption((option) =>
        option
          .setName("post")
          .setDescription("Post de foro a revisar")
          .setRequired(false),
      )
      .addBooleanOption((option) =>
        option
          .setName("simular")
          .setDescription("Solo muestra el veredicto, sin avisar ni borrar nada")
          .setRequired(false),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;

      if (!(await canModerateForums(member))) {
        await interaction.reply({
          content:
            "Solo el staff del servidor o alguien con acceso de edicion al dashboard puede usar /foro-revisar.",
          flags: "Ephemeral",
        });
        return;
      }

      await interaction.deferReply({ flags: "Ephemeral" });

      const thread = await resolveThread(interaction);
      if (!thread) {
        await interaction.editReply({
          content: "Usa este comando dentro de un post de foro o pasa la opcion post.",
        });
        return;
      }

      const dry = interaction.options.getBoolean("simular") ?? false;
      const verdict = await forumClassifierService.revalidate(thread, dry);
      if (!verdict) {
        await interaction.editReply({
          content: "La IA no devolvio veredicto para ese post.",
        });
        return;
      }

      const lines = [
        `Post: <#${thread.id}>`,
        `Veredicto: ${verdict.veredicto ?? "-"}`,
        `Foro destino: ${verdict.foro || "-"}`,
        `Confianza: ${verdict.confianza ?? "-"}`,
        `Pago: ${verdict.pago ?? "-"}`,
        `Precio justo: ${verdict.precio_justo ?? "-"}`,
        `Motivo: ${verdict.motivo ?? "-"}`,
        dry ? "Simulacion: no se aplico nada." : "Se aplico el aviso que correspondia.",
      ];
      await interaction.editReply({ content: lines.join("\n") });
    },
  },
];
