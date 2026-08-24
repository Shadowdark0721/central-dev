import {
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { banVoteService } from "../services.js";
import { canModerateBan } from "../util/admin.js";

export const banVoteCommands = [
  {
    name: "voto-ban",
    builder: new SlashCommandBuilder()
      .setName("voto-ban")
      .setDescription("Votacion comunitaria para banear a un miembro")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("iniciar")
          .setDescription("Abre una votacion para banear a alguien")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Miembro a someter a votacion")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("votos")
              .setDescription("Votos a favor necesarios (vacio = default del servidor)")
              .setRequired(false)
              .setMinValue(1)
              .setMaxValue(500),
          )
          .addStringOption((option) =>
            option
              .setName("motivo")
              .setDescription("Motivo de la votacion")
              .setRequired(false)
              .setMaxLength(500),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("cancelar")
          .setDescription("Cancela una votacion activa")
          .addStringOption((option) =>
            option
              .setName("id")
              .setDescription("Id de la votacion (opcional: la mas reciente activa)")
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("listar").setDescription("Lista votaciones activas"),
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

      if (subcommand === "iniciar") {
        if (!(await canModerateBan(member))) {
          await interaction.reply({
            content: "Necesitas rol de ban para iniciar una votacion.",
            flags: "Ephemeral",
          });
          return;
        }

        const target = interaction.options.getUser("usuario", true);
        let votes = interaction.options.getInteger("votos");
        const reason = interaction.options.getString("motivo");

        if (votes == null) {
          const guildConfig = await prisma.guild.findUnique({
            where: { id: interaction.guildId! },
          });
          votes = guildConfig?.banVoteDefaultThreshold ?? 5;
        }

        if (!interaction.channel?.isTextBased()) {
          await interaction.reply({
            content: "Este comando solo funciona en un canal de texto.",
            flags: "Ephemeral",
          });
          return;
        }

        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await banVoteService.create(
          interaction.guild!,
          member,
          target.id,
          votes,
          reason,
          interaction.channel,
        );
        await interaction.editReply({ content: result.message });
        return;
      }

      if (subcommand === "cancelar") {
        if (!(await canModerateBan(member))) {
          await interaction.reply({
            content: "Necesitas rol de ban para cancelar una votacion.",
            flags: "Ephemeral",
          });
          return;
        }

        let banVoteId = interaction.options.getString("id")?.trim() ?? "";
        if (!banVoteId) {
          const latest = await prisma.banVote.findFirst({
            where: { guildId: interaction.guildId!, status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
          });
          if (!latest) {
            await interaction.reply({
              content: "No hay votaciones activas.",
              flags: "Ephemeral",
            });
            return;
          }
          banVoteId = latest.id;
        }

        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await banVoteService.cancel(
          interaction.guildId!,
          banVoteId,
          member.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }

      if (subcommand === "listar") {
        const items = await banVoteService.listActive(interaction.guildId!);
        if (items.length === 0) {
          await interaction.reply({
            content: "No hay votaciones activas.",
            flags: "Ephemeral",
          });
          return;
        }

        const embed = new EmbedBuilder()
          .setTitle("Votaciones activas")
          .setDescription(
            items
              .map(
                (vote, index) =>
                  `${index + 1}. <@${vote.targetUserId}> — ${vote.forVotes}/${vote.requiredVotes} votos (${vote.id})`,
              )
              .join("\n"),
          );
        await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
      }
    },
  },
];
