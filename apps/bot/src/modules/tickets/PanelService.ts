import { prisma } from "@central-dev/db";
import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  type Guild,
  type Message,
} from "discord.js";
import { EMBED_COLOR } from "@central-dev/shared";
import { getClient } from "../../clientStore.js";
import { logger } from "../../logger.js";
import type { TicketService } from "./TicketService.js";
import { parseEmoji } from "../autoroles/ReactionRoleService.js";

export interface PanelSyncResult {
  ok: boolean;
  reason?: string;
  action?: "edited" | "sent" | "republished";
  reasonCount?: number;
  messageId?: string;
}

export class PanelService {
  constructor(private ticketService: TicketService) {}

  async render(guild: Guild, channelId: string) {
    const { embed, row } = await this.build(guild);
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased()) {
      throw new Error("El canal indicado no es un canal de texto");
    }
    const message = await channel.send({
      embeds: [embed],
      components: row ? [row] : [],
    });
    await prisma.guild.update({
      where: { id: guild.id },
      data: { panelChannelId: channelId, panelMessageId: message.id },
    });
    return message;
  }

  async refreshMessage(message: Message): Promise<void> {
    if (!message.guild) {
      return;
    }
    const { embed, row } = await this.build(message.guild);
    await message.edit({
      embeds: [embed],
      components: row ? [row] : [],
    });
  }

  async sync(guildId: string): Promise<PanelSyncResult> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    if (!guildRow?.panelChannelId) {
      return { ok: false, reason: "El canal del panel no esta configurado" };
    }

    const client = getClient();
    let guild: Guild;
    try {
      guild = await client.guilds.fetch(guildId);
    } catch (err) {
      logger.error(err, "No se pudo cargar el servidor para el sync");
      return { ok: false, reason: "El bot no tiene acceso al servidor" };
    }

    const { embed, row } = await this.build(guild);
    const components = row ? [row] : [];
    const panelMessageId = guildRow.panelMessageId;

    if (panelMessageId) {
      try {
        const channel = await guild.channels.fetch(guildRow.panelChannelId);
        if (channel?.isTextBased()) {
          const message = await channel.messages.fetch(panelMessageId);
          await message.edit({ embeds: [embed], components });
          return { ok: true };
        }
      } catch {
        logger.info("Mensaje de panel inexistente, se publica de nuevo");
      }
    }

    const channel = await guild.channels.fetch(guildRow.panelChannelId);
    if (!channel?.isTextBased()) {
      return { ok: false, reason: "El canal del panel no es valido" };
    }
    const message = await channel.send({ embeds: [embed], components });
    await prisma.guild.update({
      where: { id: guildId },
      data: { panelMessageId: message.id },
    });
    return { ok: true };
  }


  async republish(guildId: string): Promise<PanelSyncResult> {
    const guildRow = await prisma.guild.findUnique({ where: { id: guildId } });
    if (!guildRow?.panelChannelId) {
      return { ok: false, reason: "El canal del panel no esta configurado" };
    }

    const client = getClient();
    let guild: Guild;
    try {
      guild = await client.guilds.fetch(guildId);
    } catch (err) {
      logger.error(err, "No se pudo cargar el servidor para republicar el panel");
      return { ok: false, reason: "El bot no tiene acceso al servidor" };
    }

    const channel = await guild.channels.fetch(guildRow.panelChannelId);
    if (!channel?.isTextBased()) {
      return { ok: false, reason: "El canal del panel no es valido" };
    }

    const { embed, row } = await this.build(guild);
    const components = row ? [row] : [];
    const message = await channel.send({ embeds: [embed], components });
    const oldMessageId = guildRow.panelMessageId;

    await prisma.guild.update({
      where: { id: guildId },
      data: { panelMessageId: message.id },
    });

    if (oldMessageId && oldMessageId !== message.id) {
      try {
        const old = await channel.messages.fetch(oldMessageId);
        await old.delete();
      } catch {
        logger.info("No se pudo borrar el mensaje viejo del panel");
      }
    }

    const reasonCount = await prisma.ticketReason.count({
      where: { guildId, enabled: true },
    });

    return {
      ok: true,
      action: "republished",
      reasonCount,
      messageId: message.id,
    };
  }

  private async build(guild: Guild) {
    const guildRow = await this.ticketService.ensureGuild(guild.id);
    const reasons = await prisma.ticketReason.findMany({
      where: { guildId: guild.id, enabled: true },
      orderBy: { sortOrder: "asc" },
    });

    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Abrir un ticket")
      .setDescription(
        guildRow.welcomeMessage ??
          [
            "Elige una razon para abrir un ticket y el equipo te atendera.",
            "",
            "POSTULACIONES ABIERTAS",
            "- Postulacion a middleman: forma parte del Middleman Department.",
            "- Postulacion a la academia: unete a la academia de Central Dev.",
            "- Postulacion a staff: forma parte del Staff de Soporte.",
          ].join("\n"),
      );

    if (reasons.length === 0) {
      return { embed, row: null };
    }

    const menu = new StringSelectMenuBuilder()
      .setCustomId("ticket-panel")
      .setPlaceholder("Selecciona una razon")
      .setMaxValues(1)
      .addOptions(
        reasons.map((reason) => {
          const option = new StringSelectMenuOptionBuilder()
            .setLabel(reason.label)
            .setValue(reason.id);
          if (reason.emoji) {
            option.setEmoji(parseEmoji(reason.emoji).reactable);
          }
          if (reason.description) {
            option.setDescription(reason.description);
          }
          return option;
        }),
      );

    const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      menu,
    );
    return { embed, row };
  }
}
