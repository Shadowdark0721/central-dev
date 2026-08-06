import {
  ChannelType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type TextChannel,
} from "discord.js";
import { panelService, ticketService } from "../services.js";
import { isGuildAdmin } from "../util/admin.js";

function isTicketChannel(
  interaction: ChatInputCommandInteraction,
): boolean {
  return Boolean(
    interaction.channel?.isTextBased() && interaction.channelId.length > 0,
  );
}

export const ticketCommands = [
  {
    name: "ticket",
    builder: new SlashCommandBuilder()
      .setName("ticket")
      .setDescription("Gestion de tickets")
      .addSubcommand((sub) =>
        sub
          .setName("panel")
          .setDescription("Publica o actualiza el panel de tickets")
          .addChannelOption((option) =>
            option
              .setName("canal")
              .setDescription("Canal donde publicar el panel")
              .addChannelTypes(ChannelType.GuildText),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("close").setDescription("Cierra el ticket actual"),
      )
      .addSubcommand((sub) =>
        sub.setName("claim").setDescription("Reclama el ticket actual"),
      )
      .addSubcommand((sub) =>
        sub.setName("reopen").setDescription("Reabre el ticket actual"),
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

      if (subcommand === "panel") {
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "No tienes permisos para gestionar el panel.",
            flags: "Ephemeral",
          });
          return;
        }
        const selected = interaction.options.getChannel("canal");
        const channel = selected ?? interaction.channel;
        if (!channel) {
          await interaction.reply({
            content: "Indica un canal valido.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const message = await panelService.render(
          interaction.guild!,
          channel.id,
        );
        await interaction.editReply({
          content: `Panel publicado en <#${channel.id}> (mensaje ${message.id}).`,
        });
        return;
      }

      if (!isTicketChannel(interaction)) {
        await interaction.reply({
          content: "Este comando debe usarse dentro del canal de un ticket.",
          flags: "Ephemeral",
        });
        return;
      }

      const channel = interaction.channel as TextChannel;

      if (subcommand === "close") {
        const ticket = await ticketService.getByChannel(channel.id);
        const isOpener = ticket?.openerId === member.id;
        if (!(await isGuildAdmin(member)) && !isOpener) {
          await interaction.reply({
            content: "Solo quien abrio el ticket o un admin puede cerrarlo.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await ticketService.close(
          interaction.guild!,
          channel,
          member,
        );
        await interaction
          .editReply({ content: result.message })
          .catch(() => undefined);
        return;
      }

      if (subcommand === "claim" || subcommand === "reopen") {
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "No tienes permisos para esto.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const result =
          subcommand === "claim"
            ? await ticketService.claim(channel, member)
            : await ticketService.reopen(channel, member);
        await interaction.editReply({ content: result.message });
      }
    },
  },
];
