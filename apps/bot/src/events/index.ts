import {
  ActivityType,
  Events,
  type Client,
  type GuildMember,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { commands } from "../commands/index.js";
import {
  joinRoleService,
  reactionRoleService,
  ticketService,
} from "../services.js";
import { logger } from "../logger.js";

export function registerEvents(client: Client): void {
  client.once(Events.ClientReady, (readyClient) => {
    logger.info(`Conectado como ${readyClient.user.tag}`);
    readyClient.user.setActivity("tickets", { type: ActivityType.Watching });
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isStringSelectMenu()) {
        if (interaction.customId === "ticket-panel") {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          const reasonId = interaction.values[0];
          await interaction.deferReply({ flags: "Ephemeral" });
          await ticketService.open(
            interaction.guild!,
            interaction.member as GuildMember,
            reasonId,
            async (content) => {
              await interaction.editReply({ content });
            },
          );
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
