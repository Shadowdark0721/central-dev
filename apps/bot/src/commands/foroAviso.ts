import {
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type ThreadChannel,
} from "discord.js";
import { canModerateForums } from "../util/admin.js";
import { forumDeleteWarningService } from "../services.js";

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
  const selected = interaction.options.getChannel("foro");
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

function readDurationSeconds(interaction: ChatInputCommandInteraction): number {
  const hours = interaction.options.getInteger("horas") ?? 0;
  const minutes = interaction.options.getInteger("minutos") ?? 0;
  const seconds = interaction.options.getInteger("segundos") ?? 0;
  return hours * 3600 + minutes * 60 + seconds;
}

export const foroAvisoCommands = [
  {
    name: "foro-aviso",
    builder: new SlashCommandBuilder()
      .setName("foro-aviso")
      .setDescription("Avisa al dueno de un foro y elimina el hilo si no responde a tiempo")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .addSubcommand((sub) =>
        sub
          .setName("iniciar")
          .setDescription("Inicia el temporizador de eliminacion de un foro")
          .addIntegerOption((option) =>
            option
              .setName("horas")
              .setDescription("Horas de plazo")
              .setRequired(false)
              .setMinValue(0)
              .setMaxValue(168),
          )
          .addIntegerOption((option) =>
            option
              .setName("minutos")
              .setDescription("Minutos de plazo")
              .setRequired(false)
              .setMinValue(0)
              .setMaxValue(10080),
          )
          .addIntegerOption((option) =>
            option
              .setName("segundos")
              .setDescription("Segundos de plazo")
              .setRequired(false)
              .setMinValue(0)
              .setMaxValue(604800),
          )
          .addChannelOption((option) =>
            option
              .setName("foro")
              .setDescription("Post de foro o hilo (por defecto el canal actual)")
              .addChannelTypes(
                ChannelType.PublicThread,
                ChannelType.PrivateThread,
                ChannelType.AnnouncementThread,
              )
              .setRequired(false),
          )
          .addStringOption((option) =>
            option
              .setName("motivo")
              .setDescription("Motivo del aviso")
              .setRequired(false)
              .setMaxLength(1000),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("cancelar")
          .setDescription("Cancela el aviso activo de un foro")
          .addChannelOption((option) =>
            option
              .setName("foro")
              .setDescription("Post de foro o hilo (por defecto el canal actual)")
              .addChannelTypes(
                ChannelType.PublicThread,
                ChannelType.PrivateThread,
                ChannelType.AnnouncementThread,
              )
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("listar").setDescription("Lista avisos de eliminacion activos"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;

      if (!(await canModerateForums(member))) {
        await interaction.reply({
          content:
            "Solo el staff del servidor o alguien con acceso de edicion al dashboard puede usar /foro-aviso.",
          flags: "Ephemeral",
        });
        return;
      }

      const subcommand = interaction.options.getSubcommand();
      await interaction.deferReply({ flags: "Ephemeral" });

      if (subcommand === "iniciar") {
        const durationSeconds = readDurationSeconds(interaction);
        if (durationSeconds < 1) {
          await interaction.editReply({
            content: "Indica al menos horas, minutos o segundos mayores a 0.",
          });
          return;
        }
        const thread = await resolveThread(interaction);
        if (!thread) {
          await interaction.editReply({
            content:
              "Usa este comando dentro de un post de foro o pasa la opcion foro.",
          });
          return;
        }
        const reason = interaction.options.getString("motivo");
        const result = await forumDeleteWarningService.startWarning(
          interaction.guild!,
          member,
          thread,
          durationSeconds,
          reason,
        );
        await interaction.editReply({ content: result.message });
        return;
      }

      if (subcommand === "cancelar") {
        const thread = await resolveThread(interaction);
        if (!thread) {
          await interaction.editReply({
            content:
              "Usa este comando dentro de un post de foro o pasa la opcion foro.",
          });
          return;
        }
        const result = await forumDeleteWarningService.cancelByStaff(
          interaction.guildId!,
          member,
          thread.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }

      const rows = await forumDeleteWarningService.list(interaction.guildId!);
      if (rows.length === 0) {
        await interaction.editReply({
          content: "No hay avisos de eliminacion de foro activos.",
        });
        return;
      }
      await interaction.editReply({
        content: rows
          .map((row) => {
            const unix = Math.floor(row.expiresAt.getTime() / 1000);
            return (
              `<#${row.threadId}> dueno <@${row.ownerId}> ` +
              `expira <t:${unix}:R> (por <@${row.actorId}>)`
            );
          })
          .join("\n"),
      });
    },
  },
];
