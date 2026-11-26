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
import {
  isGuildAdmin,
  canClaimTicket,
  canCloseTicket,
  canReviewSuggestions,
} from "../util/admin.js";
import {
  applicationService,
  joinRoleService,
  panelService,
  reactionRoleService,
  ticketService,
  suggestionService,
  moderationService,
  banVoteService,
  reviewService,
  welcomeService,
  boostService,
  messageLogService,
  activityService,
  gameManager,
  giveawayService,
  achievementService,
  xpService,
  automodService,
  pollService,
  forcedNickService,
  forcedMuteService,
  forcedForumService,
  forumPurgeService,
  forumDeleteWarningService,
  messageMonitorService,
  deletedMessagesService,
} from "../services.js";
import { logger } from "../logger.js";
import { handleOwnerReaction } from "../modules/moderation/OwnerReactionGuard.js";
import { devLog } from "../devLog.js";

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

import { ownerChatModerationService } from "../services.js";
import { forumClassifierService } from "../modules/ai/ForumClassifierService.js";
import { warmStickerNotes } from "../modules/ai/Stickers.js";
import { sweepExpiredNumbers } from "../util/expiry.js";

const processedMessages = new Map<string, number>();
const processedMemberChanges = new Map<string, number>();

export function registerEvents(client: Client): void {
  client.once(Events.ClientReady, (readyClient) => {
    logger.info(`Conectado como ${readyClient.user.tag}`);
    readyClient.user.setActivity("tickets", { type: ActivityType.Watching });
    for (const guild of readyClient.guilds.cache.values()) {
      warmStickerNotes(guild).catch((err) =>
        logger.warn({ err }, "Fallo el analisis de stickers"),
      );
    }
  });

  client.on(Events.Raw, (packet) => {
    messageMonitorService.silenceRaw(client, packet);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (devLog.enabled && process.env.DEV_SIM !== "1") {
        const raw = interaction as { customId?: string; commandName?: string };
        logger.info(
          { event: true, label: raw.commandName ?? raw.customId ?? "interaccion" },
          "Interaccion",
        );
      }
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
        if (interaction.customId.startsWith("review-pick:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onPickStaff(interaction);
          return;
        }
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
              async (payload) => {
                if (typeof payload === "string") {
                  await interaction.editReply({ content: payload });
                } else {
                  await interaction.editReply({
                    content: payload.content,
                    embeds: payload.embeds,
                  });
                }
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
        if (interaction.customId.startsWith("unwarn-pick:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await moderationService.onRemoveWarnPick(interaction);
          return;
        }
        return;
      }

      if (interaction.isButton()) {
        const customId = interaction.customId;
        if (customId === "sugerencia-open") {
          await interaction.showModal(suggestionService.buildCreateModal());
          return;
        }
        if (customId.startsWith("minigame:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await gameManager.handleCustomId(interaction);
          return;
        }
        if (customId.startsWith("sugerencia-vote:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          const [, value, suggestionId] = customId.split(":");
          if (!suggestionId) {
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await suggestionService.vote(
            suggestionId,
            interaction.member.user.id,
            value === "up" ? "UP" : "DOWN",
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (customId.startsWith("ban-vote:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          const [, action, banVoteId] = customId.split(":");
          if (!banVoteId) {
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          const member = interaction.member as GuildMember;
          const result =
            action === "judge"
              ? await banVoteService.judgeBan(banVoteId, member)
              : await banVoteService.castVote(
                  banVoteId,
                  member.user.id,
                );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (customId.startsWith("sugerencia-review:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          const [, decision, suggestionId] = customId.split(":");
          if (!suggestionId) {
            return;
          }
          const member = interaction.member as GuildMember;
          if (!(await canReviewSuggestions(member))) {
            await interaction.deferReply({ flags: "Ephemeral" });
            await interaction.editReply({
              content:
                "Solo roles de revisar sugerencias (dashboard) pueden hacer esto.",
            });
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await suggestionService.decide(
            suggestionId,
            member.id,
            decision === "publish" ? "approve" : "reject",
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (customId.startsWith("mod-mute-preset:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await moderationService.onMutePresetButton(interaction);
          return;
        }
        if (customId.startsWith("mod-action:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await moderationService.onActionButton(interaction);
          return;
        }
        if (customId.startsWith("poll-vote:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await pollService.onButton(interaction);
          return;
        }
        if (forumDeleteWarningService.isCancelButton(customId)) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await forumDeleteWarningService.onCancelButton(interaction);
          return;
        }
        if (customId.startsWith("review-rate:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onRate(interaction);
          return;
        }
        if (customId.startsWith("review-comment:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onCommentRequest(interaction);
          return;
        }
        if (customId.startsWith("review-skip:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onSkip(interaction);
          return;
        }
        if (customId.startsWith("review-force:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onForceClose(interaction);
          return;
        }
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
          customId === "ticket-unclaim" ||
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
            if (!(await canCloseTicket(member))) {
              await interaction.editReply({
                content:
                  "Solo un rol autorizado para cerrar tickets puede hacerlo.",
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
            if (!(await canCloseTicket(member))) {
              await interaction.editReply({
                content:
                  "Solo un rol autorizado para cerrar tickets puede hacerlo.",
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
          if (customId === "ticket-claim" || customId === "ticket-unclaim") {
            if (!(await canClaimTicket(member))) {
              await interaction.editReply({
                content: "No tienes permisos para atender tickets.",
              });
              return;
            }
            const result =
              customId === "ticket-claim"
                ? await ticketService.claim(channel, member)
                : await ticketService.unclaim(channel, member);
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
        if (interaction.customId === "sugerencia-create") {
          if (
            !interaction.inGuild() ||
            !interaction.member ||
            !interaction.channel?.isTextBased()
          ) {
            return;
          }
          const title = interaction.fields.getTextInputValue(
            "sugerencia-title",
          );
          const description = interaction.fields.getTextInputValue(
            "sugerencia-description",
          );
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await suggestionService.create(
            interaction.guild!,
            (interaction.member as GuildMember).user,
            title,
            description,
          );
          if (!result.ok) {
            await interaction.editReply({ content: result.message });
            return;
          }
          if (result.status === "IN_REVIEW") {
            await interaction.editReply({
              content:
                "Sugerencia enviada a revision. El staff la publicara si la aprueba.",
            });
            return;
          }
          await interaction.editReply({
            content: result.message
              ? `Sugerencia publicada: ${result.message.url}`
              : "Sugerencia creada.",
          });
          return;
        }
        if (interaction.customId.startsWith("mod-reason:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await moderationService.onReasonModal(interaction);
          return;
        }
        if (interaction.customId.startsWith("review-comment-modal:")) {
          if (!interaction.inGuild() || !interaction.member) {
            return;
          }
          await reviewService.onCommentModal(interaction);
          return;
        }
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
    const joinKey = `join:${member.guild.id}:${member.id}`;
    if (processedMemberChanges.has(joinKey)) return;
    processedMemberChanges.set(joinKey, Date.now());
    sweepExpiredNumbers(processedMemberChanges, 30000);
    joinRoleService
      .apply(member)
      .catch((err) => logger.error(err, "Fallo el autorol de entrada"));
    welcomeService
      .onMemberAdd(member as GuildMember)
      .catch((err) => logger.error(err, "Fallo la bienvenida"));
    forcedNickService
      .onMemberAdd(member as GuildMember)
      .catch((err) => logger.error(err, "Fallo el apodo forzado al entrar"));
  });

  client.on(Events.GuildMemberRemove, (member) => {
    const leaveKey = `leave:${member.guild.id}:${member.id}`;
    if (processedMemberChanges.has(leaveKey)) return;
    processedMemberChanges.set(leaveKey, Date.now());
    sweepExpiredNumbers(processedMemberChanges, 30000);
    welcomeService
      .onMemberRemove(member as GuildMember)
      .catch((err) => logger.error(err, "Fallo la despedida"));
  });

  client.on(Events.MessageReactionAdd, (reaction, user) => {
    handleOwnerReaction(client, forcedMuteService, reaction, user).catch((err) =>
      logger.error(err, "Fallo el castigo por reaccion ofensiva a un mensaje protegido"),
    );
  });

  client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
    boostService
      .onMemberUpdate(oldMember as GuildMember, newMember as GuildMember)
      .catch((err) => logger.error(err, "Fallo el mensaje de boost"));
    forcedNickService
      .onMemberUpdate(oldMember as GuildMember, newMember as GuildMember)
      .catch((err) => logger.error(err, "Fallo la restauracion de apodo forzado"));
    forcedMuteService
      .onMemberUpdate(oldMember as GuildMember, newMember as GuildMember)
      .catch((err) => logger.error(err, "Fallo la restauracion de mute forzado"));
  });

  client.on(Events.ChannelUpdate, (oldChannel, newChannel) => {
    if ("guild" in newChannel && newChannel.guild && "name" in oldChannel && "name" in newChannel) {
      forcedForumService
        .onChannelUpdate(oldChannel as any, newChannel as any)
        .catch((err) => logger.error(err, "Fallo la restauracion de nombre forzado de canal"));
    }
  });

  client.on(Events.ThreadUpdate, (oldThread, newThread) => {
    forcedForumService
      .onThreadUpdate(oldThread, newThread)
      .catch((err) => logger.error(err, "Fallo la restauracion de nombre forzado de hilo"));
  });

  client.on(Events.ThreadCreate, (thread) => {
    forumPurgeService
      .onThreadCreate(thread)
      .catch((err) => logger.error(err, "Fallo el auto-borrado de foro/hilo"));
    forcedForumService
      .onThreadCreate(thread)
      .catch((err) => logger.error(err, "Fallo el nombre forzado de foro/hilo por usuario"));
    forumClassifierService
      .onThreadCreate(thread)
      .catch((err) => logger.error(err, "Fallo la clasificacion automatica del post"));
  });

  client.on(Events.MessageCreate, (message) => {
    if (processedMessages.has(message.id)) return;
    processedMessages.set(message.id, Date.now());
    sweepExpiredNumbers(processedMessages, 30000);
    ownerChatModerationService
      .onMessage(message, client)
      .catch((err) => logger.error(err, "Fallo la moderacion por chat del dueno"));
      forumDeleteWarningService
        .onOwnerMessage(message)
        .catch((err) => logger.error(err, "Fallo el registro de respuesta del dueno en aviso de foro"));
    forumClassifierService
      .onPosterMessage(message)
      .catch((err) => logger.error(err, "Fallo la revision del pago en un post de comisiones"));
    deletedMessagesService.onMessageCreate(message);
    boostService
      .onMessage(message)
      .catch((err) => logger.error(err, "Fallo el mensaje de boost por mensaje de sistema"));
    if (messageMonitorService.isWatched(message)) return;
    activityService
      .onMessage(message)
      .catch((err) => logger.error(err, "Fallo el conteo de actividad"));
    xpService
      .onMessage(message)
      .catch((err) => logger.error(err, "Fallo el sistema de niveles"));
    automodService
      .onMessage(message)
      .catch((err) => logger.error(err, "Fallo el AutoMod"));
  });

  client.on(Events.MessageUpdate, (oldMessage, newMessage) => {
    if (messageMonitorService.isWatched(newMessage)) {
      messageMonitorService.queueDelete(newMessage);
      return;
    }
    messageLogService
      .onMessageUpdate(oldMessage, newMessage)
      .catch((err) => logger.error(err, "Fallo el log de mensaje editado"));
  });

  client.on(Events.MessageDelete, (message) => {
    deletedMessagesService
      .onMessageDelete(message)
      .catch((err) => logger.error(err, "Fallo el registro de mensaje borrado"));
    messageLogService
      .onMessageDelete(message)
      .catch((err) => logger.error(err, "Fallo el log de mensaje borrado"));
  });

  client.on(Events.MessageBulkDelete, (messages) => {
    deletedMessagesService
      .onMessageBulkDelete(messages)
      .catch((err) => logger.error(err, "Fallo el registro de borrado masivo"));
    messageLogService
      .onMessageBulkDelete(messages)
      .catch((err) => logger.error(err, "Fallo el log de borrado masivo"));
  });

  client.on(Events.MessageReactionAdd, (reaction, user) => {
    reactionRoleService
      .onReactionAdd(reaction, user)
      .catch((err) => logger.error(err, "Fallo el reaction role al agregar"));
    giveawayService
      .onReactionAdd(reaction, user)
      .catch((err) => logger.error(err, "Fallo la participacion en sorteo"));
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
