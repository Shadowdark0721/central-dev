import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ContextMenuCommandBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type MessageContextMenuCommandInteraction,
  type TextChannel,
  type UserContextMenuCommandInteraction,
} from "discord.js";
import { panelService, ticketService } from "../services.js";
import {
  canClaimTicket,
  canCloseTicket,
  canManageTicketMembers,
  isGuildAdmin,
} from "../util/admin.js";

function isTicketChannel(
  interaction: ChatInputCommandInteraction,
): boolean {
  return Boolean(
    interaction.channel?.isTextBased() && interaction.channelId.length > 0,
  );
}

async function runMemberAction(
  interaction:
    | ChatInputCommandInteraction
    | UserContextMenuCommandInteraction
    | MessageContextMenuCommandInteraction,
  action: "add" | "remove",
  targetId: string,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!interaction.channel?.isTextBased()) {
    await interaction.reply({
      content: "Este comando debe usarse dentro del canal de un ticket.",
      flags: "Ephemeral",
    });
    return;
  }

  const channel = interaction.channel as TextChannel;
  const member = interaction.member as GuildMember;
  const ticket = await ticketService.getByChannel(channel.id);
  if (!ticket) {
    await interaction.reply({
      content: "Este canal no es un ticket.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!(await canManageTicketMembers(member, ticket.openerId))) {
    await interaction.reply({
      content:
        "Solo quien abrio el ticket o un rol autorizado puede gestionar miembros.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result =
    action === "add"
      ? await ticketService.addParticipant(channel, member, targetId)
      : await ticketService.removeParticipant(channel, member, targetId);
  await interaction.editReply({ content: result.message });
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
      )
      .addSubcommand((sub) =>
        sub
          .setName("add")
          .setDescription("Añade a una persona al ticket actual")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Persona a añadir")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("remove")
          .setDescription("Quita a una persona del ticket actual")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Persona a quitar")
              .setRequired(true),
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

      if (subcommand === "add" || subcommand === "remove") {
        const user = interaction.options.getUser("usuario", true);
        await runMemberAction(interaction, subcommand, user.id);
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
        if (!(await canCloseTicket(member)) && !isOpener) {
          await interaction.reply({
            content:
              "Solo quien abrio el ticket o un rol autorizado puede cerrarlo.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.reply({
          content:
            "Seguro que quieres cerrar este ticket? Se generara la transcripcion.",
          flags: "Ephemeral",
          components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder()
                .setCustomId("ticket-close-confirm")
                .setLabel("Si, cerrar")
                .setStyle(ButtonStyle.Danger),
              new ButtonBuilder()
                .setCustomId("ticket-close-cancel")
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
        });
        return;
      }

      if (subcommand === "claim" || subcommand === "reopen") {
        if (subcommand === "claim") {
          if (!(await canClaimTicket(member))) {
            await interaction.reply({
              content: "No tienes permisos para atender tickets.",
              flags: "Ephemeral",
            });
            return;
          }
        } else if (!(await isGuildAdmin(member))) {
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

export type TicketContextMenuInteraction =
  | UserContextMenuCommandInteraction
  | MessageContextMenuCommandInteraction;

export interface TicketContextMenuHandler {
  name: string;
  type: ApplicationCommandType.User | ApplicationCommandType.Message;
  builder: ContextMenuCommandBuilder;
  execute: (interaction: TicketContextMenuInteraction) => Promise<void>;
}

export const ticketContextMenus: TicketContextMenuHandler[] = [
  {
    name: "Añadir al ticket",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Añadir al ticket")
      .setType(ApplicationCommandType.User),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      await runMemberAction(interaction, "add", interaction.targetUser.id);
    },
  },
  {
    name: "Quitar del ticket",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Quitar del ticket")
      .setType(ApplicationCommandType.User),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      await runMemberAction(interaction, "remove", interaction.targetUser.id);
    },
  },
  {
    name: "Añadir al ticket",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Añadir al ticket")
      .setType(ApplicationCommandType.Message),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runMemberAction(
        interaction,
        "add",
        interaction.targetMessage.author.id,
      );
    },
  },
  {
    name: "Quitar del ticket",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Quitar del ticket")
      .setType(ApplicationCommandType.Message),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runMemberAction(
        interaction,
        "remove",
        interaction.targetMessage.author.id,
      );
    },
  },
];
