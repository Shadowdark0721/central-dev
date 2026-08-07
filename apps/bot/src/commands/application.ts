import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type MessageContextMenuCommandInteraction,
  type UserContextMenuCommandInteraction,
} from "discord.js";
import { applicationService } from "../services.js";
import {
  canAnnounceApplications,
  canReviewApplications,
} from "../util/admin.js";

async function formatBatchReply(result: {
  ok: boolean;
  reason?: string;
  total?: number;
  assigned?: number;
  dmSent?: number;
  announced?: number;
  notified?: number;
}): Promise<string> {
  if (!result.ok) {
    return `Fallo: ${result.reason ?? "error desconocido"}`;
  }
  const lines = [`Total: ${result.total ?? 0}`];
  if (result.assigned !== undefined) {
    lines.push(`Rol asignado: ${result.assigned}`);
  }
  if (result.dmSent !== undefined) {
    lines.push(`DM enviados: ${result.dmSent}`);
  }
  if (result.announced !== undefined) {
    lines.push(`Anunciados: ${result.announced}`);
  }
  if (result.notified !== undefined) {
    lines.push(`Rechazos avisados: ${result.notified}`);
  }
  return lines.join("\n");
}

async function runDecideInChannel(
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction,
  decision: "approve" | "reject",
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  const member = interaction.member as GuildMember;
  if (!(await canReviewApplications(member))) {
    await interaction.reply({
      content:
        "Solo roles de revisar postulaciones (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!interaction.channel?.isTextBased() || !interaction.channelId) {
    await interaction.reply({
      content: "Usa este comando dentro del canal de la postulacion.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await applicationService.decideByChannel(
    interaction.channelId,
    decision,
    member.id,
  );
  await interaction.editReply({ content: result.message });
}

async function runAcknowledgeInChannel(
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  const member = interaction.member as GuildMember;
  if (!(await canReviewApplications(member))) {
    await interaction.reply({
      content:
        "Solo roles de revisar postulaciones (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!interaction.channel?.isTextBased() || !interaction.channelId) {
    await interaction.reply({
      content: "Usa este comando dentro del canal de la postulacion.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await applicationService.acknowledgeByChannel(
    interaction.channelId,
    member.id,
  );
  await interaction.editReply({ content: result.message });
}

async function runAnnounceBatch(
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction,
  mode: "announce" | "terminate",
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member || !interaction.guildId) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  const member = interaction.member as GuildMember;
  if (!(await canAnnounceApplications(member))) {
    await interaction.reply({
      content:
        "Solo roles de anunciar postulaciones (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result =
    mode === "announce"
      ? await applicationService.announce(interaction.guildId)
      : await applicationService.terminate(interaction.guildId);
  await interaction.editReply({ content: await formatBatchReply(result) });
}

async function runConvertInChannel(
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  const member = interaction.member as GuildMember;
  if (!(await canReviewApplications(member))) {
    await interaction.reply({
      content:
        "Solo roles de revisar postulaciones (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!interaction.channel?.isTextBased() || !interaction.channelId) {
    await interaction.reply({
      content: "Usa este comando dentro del canal del ticket.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await applicationService.convertByChannel(
    interaction.channelId,
    member.id,
  );
  await interaction.editReply({ content: result.message });
}

async function runUndoDecisionInChannel(
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return;
  }

  const member = interaction.member as GuildMember;
  if (!(await canReviewApplications(member))) {
    await interaction.reply({
      content:
        "Solo roles de revisar postulaciones (dashboard) pueden hacer esto.",
      flags: "Ephemeral",
    });
    return;
  }

  if (!interaction.channel?.isTextBased() || !interaction.channelId) {
    await interaction.reply({
      content: "Usa este comando dentro del canal de la postulacion.",
      flags: "Ephemeral",
    });
    return;
  }

  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await applicationService.undoDecisionByChannel(
    interaction.channelId,
    member.id,
  );
  await interaction.editReply({ content: result.message });
}

export const applicationCommands = [
  {
    name: "postulacion",
    builder: new SlashCommandBuilder()
      .setName("postulacion")
      .setDescription("Gestion de postulaciones a staff")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("aprobar")
          .setDescription(
            "Aprueba la postulacion del canal actual",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("rechazar")
          .setDescription(
            "Rechaza la postulacion del canal actual",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("cancelar-decision")
          .setDescription(
            "Deshace aprobar/rechazar y vuelve la postulacion a pendiente",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("recibida")
          .setDescription(
            "Avisa que recibimos la postulacion y la estamos revisando",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("convertir")
          .setDescription(
            "Convierte este ticket normal en una postulacion",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("anunciar")
          .setDescription(
            "Avisa aceptados y rechazados pendientes, asigna rol y anuncia",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("terminar")
          .setDescription("Manda DM de rechazo a los no seleccionados"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === "aprobar" || subcommand === "rechazar") {
        await runDecideInChannel(
          interaction,
          subcommand === "aprobar" ? "approve" : "reject",
        );
        return;
      }
      if (subcommand === "cancelar-decision") {
        await runUndoDecisionInChannel(interaction);
        return;
      }
      if (subcommand === "recibida") {
        await runAcknowledgeInChannel(interaction);
        return;
      }
      if (subcommand === "convertir") {
        await runConvertInChannel(interaction);
        return;
      }
      if (subcommand === "anunciar" || subcommand === "terminar") {
        await runAnnounceBatch(
          interaction,
          subcommand === "anunciar" ? "announce" : "terminate",
        );
      }
    },
  },
];

export interface ApplicationContextMenuHandler {
  name: string;
  type: ApplicationCommandType.Message;
  builder: ContextMenuCommandBuilder;
  execute: (
    interaction:
      | MessageContextMenuCommandInteraction
      | UserContextMenuCommandInteraction,
  ) => Promise<void>;
}

export const applicationContextMenus: ApplicationContextMenuHandler[] = [
  {
    name: "Aprobar postulacion",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Aprobar postulacion")
      .setType(ApplicationCommandType.Message)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runDecideInChannel(interaction, "approve");
    },
  },
  {
    name: "Rechazar postulacion",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Rechazar postulacion")
      .setType(ApplicationCommandType.Message)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runDecideInChannel(interaction, "reject");
    },
  },
  {
    name: "Cancelar decision",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Cancelar decision")
      .setType(ApplicationCommandType.Message)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runUndoDecisionInChannel(interaction);
    },
  },
  {
    name: "Postulacion recibida",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Postulacion recibida")
      .setType(ApplicationCommandType.Message)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runAcknowledgeInChannel(interaction);
    },
  },
  {
    name: "Convertir a postulacion",
    type: ApplicationCommandType.Message,
    builder: new ContextMenuCommandBuilder()
      .setName("Convertir a postulacion")
      .setType(ApplicationCommandType.Message)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isMessageContextMenuCommand()) {
        return;
      }
      await runConvertInChannel(interaction);
    },
  },
];