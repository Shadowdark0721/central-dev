import {
  ActionRowBuilder,
  ActivityType,
  ButtonBuilder,
  ButtonStyle,
  Events,
  type Client,
  type GuildMember,
  type TextChannel,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { commands, contextMenuCommands } from "../commands/index.js";
import { isGuildAdmin, canClaimTicket, canCloseTicket } from "../util/admin.js";
import {
  applicationService,
  joinRoleService,
  panelService,
  reactionRoleService,
  ticketService,
} from "../services.js";
import { logger } from "../logger.js";

function closeConfirmRow() {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket-close-confirm")
      .setLabel("Si, cerrar")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("ticket-close-cancel")
      .setLabel("Cancelar")
      .setStyle(ButtonStyle.Secondary),
  );
}

export function registerEvents(client: Client): void {
  client.once(Events.ClientReady, (readyClient) => {
    logger.info(`Conectado como ${readyClient.user.tag}`);
    readyClient.user.setActivity("tickets", { type: ActivityType.Watching });
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (
        interaction.isUserContextMenuCommand() ||
        interaction.isMessageContextMenuCommand()
      ) {
        const handler = contextMenuCommands.find(
          (command) =>
            command.name === interaction.commandName &&
            command.type === interaction.commandType,
        );
        if (!handler) {
          return;
        }
        await handler.execute(interaction);
        return;
      }

      if (interaction.isStringSelectMenu()) {
        if (interaction.customId === "ticket-panel") {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          const reasonId = interaction.values[0];
          await interaction.deferReply({ flags: "Ephemeral" });
          try {
            await ticketService.open(
              interaction.guild!,
              interaction.member as GuildMember,
              reasonId,
              async (content) => {
                await interaction.editReply({ content });
              },
            );
          } finally {
            try {
              await panelService.refreshMessage(interaction.message);
            } catch (err) {
              logger.error(err, "No se pudo resetear el select del panel");
            }
          }
        }
        return;
      }

      if (interaction.isButton()) {
        const customId = interaction.customId;
        if (customId.startsWith("application-start:")) {
          if (
            !interaction.inGuild() ||
            !interaction.member ||
            !interaction.channel?.isTextBased()
          ) {
            return;
          }
          await applicationService.onStart(interaction);
          return;
        }
        if (customId.startsWith("application-continue:")) {
          if (
            !interaction.inGuild() ||
            !interaction.member ||
            !interaction.channel?.isTextBased()
          ) {
            return;
          }
          await applicationService.onContinue(interaction);
          return;
        }
        if (
          customId === "ticket-close" ||
          customId === "ticket-close-confirm" ||
          customId === "ticket-close-cancel" ||
          customId === "ticket-claim" ||
          customId === "ticket-reopen"
        ) {
          if (
            !interaction.inGuild() ||
            !interaction.member ||
            !interaction.channel?.isTextBased()
          ) {
            return;
          }
          const channel = interaction.channel as TextChannel;
          const member = interaction.member as GuildMember;

          if (customId === "ticket-close-cancel") {
            if (interaction.deferred || interaction.replied) {
              await interaction.editReply({
                content: "Cierre cancelado.",
                components: [],
              });
            } else {
              await interaction.update({
                content: "Cierre cancelado.",
                components: [],
              });
            }
            return;
          }

          if (customId === "ticket-close") {
            await interaction.deferReply({ flags: "Ephemeral" });
            const ticket = await ticketService.getByChannel(channel.id);
            const isOpener = ticket?.openerId === member.id;
            if (!(await canCloseTicket(member)) && !isOpener) {
              await interaction.editReply({
                content:
                  "Solo quien abrio el ticket o un rol autorizado puede cerrarlo.",
              });
              return;
            }
            await interaction.editReply({
              content:
                "Seguro que quieres cerrar este ticket? Se generara la transcripcion.",
              components: [closeConfirmRow()],
            });
            return;
          }

          if (customId === "ticket-close-confirm") {
            if (!(interaction.deferred || interaction.replied)) {
              await interaction.deferUpdate();
            }
            const ticket = await ticketService.getByChannel(channel.id);
            const isOpener = ticket?.openerId === member.id;
            if (!(await canCloseTicket(member)) && !isOpener) {
              await interaction.editReply({
                content:
                  "Solo quien abrio el ticket o un rol autorizado puede cerrarlo.",
                components: [],
              });
              return;
            }
            const result = await ticketService.close(
              interaction.guild!,
              channel,
              member,
            );
            await interaction
              .editReply({ content: result.message, components: [] })
              .catch(() => undefined);
            return;
          }

          await interaction.deferReply({ flags: "Ephemeral" });
          if (customId === "ticket-claim") {
            if (!(await canClaimTicket(member))) {
              await interaction.editReply({
                content: "No tienes permisos para atender tickets.",
              });
              return;
            }
            const result = await ticketService.claim(channel, member);
            await interaction.editReply({ content: result.message });
            return;
          }
          if (!(await isGuildAdmin(member))) {
            await interaction.editReply({
              content: "No tienes permisos para esto.",
            });
            return;
          }
          const result = await ticketService.reopen(channel, member);
          await interaction.editReply({ content: result.message });
        }
        return;
      }

      if (interaction.isModalSubmit()) {
        if (interaction.customId.startsWith("application-form:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await applicationService.onSubmit(interaction);
        }
        return;
      }

      if (!interaction.isChatInputCommand()) {
        return;
      }

      const command = commands.get(interaction.commandName);
      if (!command) {
        return;
      }

      await command.execute(interaction);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Error desconocido";
      logger.error(
        { err, interactionId: interaction.id },
        "Fallo una interaccion",
      );
      if (!interaction.isRepliable()) {
        return;
      }
      const payload = {
        content: `Algo salio mal: ${detail}. Reintenta; si persiste avisa al equipo.`,
        flags: "Ephemeral" as const,
      };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => undefined);
      } else {
        await interaction.reply(payload).catch(() => undefined);
      }
    }
  });

  client.on(Events.GuildMemberAdd, (member) => {
    joinRoleService
      .apply(member)
      .catch((err) => logger.error(err, "Fallo el autorol de entrada"));
  });

  client.on(Events.MessageReactionAdd, (reaction, user) => {
    reactionRoleService
      .onReactionAdd(reaction, user)
      .catch((err) => logger.error(err, "Fallo el reaction role al agregar"));
  });

  client.on(Events.MessageReactionRemove, (reaction, user) => {
    reactionRoleService
      .onReactionRemove(reaction, user)
      .catch((err) => logger.error(err, "Fallo el reaction role al quitar"));
  });

  client.on(Events.ChannelDelete, async (channel) => {
    if (!("guild" in channel) || !channel.guild) {
      return;
    }
    if (!channel.isTextBased()) {
      return;
    }
    const ticket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });
    if (!ticket || ticket.status === "CLOSED") {
      return;
    }
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    await prisma.auditLog
      .create({
        data: {
          guildId: channel.guild.id,
          action: "TICKET_CLOSED_CHANNEL_DELETED",
          targetType: "TICKET",
          targetId: ticket.id,
        },
      })
      .catch(() => undefined);
  });
}
