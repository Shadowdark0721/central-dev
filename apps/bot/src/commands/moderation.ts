import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type MessageContextMenuCommandInteraction,
  type TextChannel,
  type UserContextMenuCommandInteraction,
} from "discord.js";
import { moderationService, forcedNickService, type ModerationAction } from "../services.js";
import { isGuildAdmin, canAccessDashboardWrites } from "../util/admin.js";
import { EMBED_COLOR } from "@central-dev/shared";

type ContextInteraction =
  | ChatInputCommandInteraction
  | UserContextMenuCommandInteraction
  | MessageContextMenuCommandInteraction;

async function ensureMember(
  interaction: ContextInteraction,
): Promise<GuildMember | null> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return null;
  }
  return interaction.member as GuildMember;
}

async function runAction(
  interaction: ChatInputCommandInteraction,
  action: ModerationAction,
): Promise<void> {
  const member = await ensureMember(interaction);
  if (!member) return;
  if (!(await moderationService.canRun(member, action))) {
    await interaction.reply({
      content: `Necesitas el rol de ${action} (dashboard) para usar esta accion.`,
      flags: "Ephemeral",
    });
    return;
  }
  const target = interaction.options.getUser("usuario", true);
  const reason = interaction.options.getString("razon") ?? "";
  const isWarn = action === "warn";
  await interaction.deferReply(isWarn ? undefined : { flags: "Ephemeral" });
  let result: { ok: boolean; message: string; warnId?: string; warnCount?: number };
  if (action === "ban") {
    const days = interaction.options.getInteger("dias") ?? 0;
    result = await moderationService.ban(
      interaction.guild!,
      member,
      target.id,
      reason,
      days,
    );
  } else if (action === "kick") {
    result = await moderationService.kick(
      interaction.guild!,
      member,
      target.id,
      reason,
    );
  } else if (action === "mute") {
    const minutes = interaction.options.getInteger("duracion") ?? 60;
    result = await moderationService.mute(
      interaction.guild!,
      member,
      target.id,
      minutes,
      reason,
    );
  } else {
    result = await moderationService.warn(
      interaction.guild!,
      member,
      target.id,
      reason,
    );
  }
  if (isWarn && result.ok) {
    await interaction.editReply({
      embeds: [
        moderationService.buildWarnEmbed({
          guildName: interaction.guild!.name,
          targetId: target.id,
          actorId: member.id,
          reason,
          warnId: result.warnId ?? "",
          warnCount: result.warnCount ?? 0,
        }),
      ],
    });
  } else {
    await interaction.editReply({ content: result.message });
  }
}

async function runWarnings(
  interaction: ContextInteraction,
  targetId: string,
): Promise<void> {
  const member = await ensureMember(interaction);
  if (!member) return;
  if (!interaction.guildId) return;
  if (!(await moderationService.canRun(member, "warn"))) {
    await interaction.reply({
      content: "Necesitas el rol de warn (dashboard) para ver advertencias.",
      flags: "Ephemeral",
    });
    return;
  }
  const warnings = await moderationService.warnings(
    interaction.guildId,
    targetId,
  );
  if (warnings.length === 0) {
    await interaction.reply({
      content: "Ese usuario no tiene advertencias.",
      flags: "Ephemeral",
    });
    return;
  }
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`Advertencias de <@${targetId}>`)
    .setDescription(
      warnings
        .map(
          (warn, index) =>
            `${index + 1}. ${warn.revoked ? "~~" : ""}${warn.reason}${
              warn.revoked ? "~~" : ""
            } — ${warn.createdAt.toLocaleString("es")}${warn.revoked ? " (removida)" : ""}`,
        )
        .join("\n"),
    );
  await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
}

export const moderationCommands = [
  {
    name: "mod",
    builder: new SlashCommandBuilder()
      .setName("mod")
      .setDescription("Moderacion del servidor")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("ban")
          .setDescription("Banea a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a banear")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del ban"),
          )
          .addIntegerOption((option) =>
            option
              .setName("dias")
              .setDescription("Dias de mensajes a borrar"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("kick")
          .setDescription("Expulsa a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a expulsar")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon de la expulsion"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("mute")
          .setDescription("Silencia a un usuario por un tiempo")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a silenciar")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion en minutos (default 60)"),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del mute"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("unmute")
          .setDescription("Quita el silencio a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a desmutear")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("warn")
          .setDescription("Advierte a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a advertir")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("razon")
              .setDescription("Razon de la advertencia")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("warnings")
          .setDescription("Ve las advertencias de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a consultar")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("warn-remove")
          .setDescription("Remueve una advertencia de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a quitarle la advertencia")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("purge")
          .setDescription("Borra mensajes del canal")
          .addIntegerOption((option) =>
            option
              .setName("cantidad")
              .setDescription("Cantidad de mensajes (1-100)")
              .setRequired(true),
          ),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("apodo")
          .setDescription("Forzar o liberar apodos")
          .addSubcommand((sub) =>
            sub
              .setName("forzar")
              .setDescription("Fuerza un apodo que el usuario no puede cambiar")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("apodo")
                  .setDescription("Apodo a imponer")
                  .setRequired(true)
                  .setMaxLength(32),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("liberar")
              .setDescription("Quita el apodo forzado de un usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("listar")
              .setDescription("Lista apodos forzados activos"),
          ),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === "ban" || subcommand === "kick" || subcommand === "mute" || subcommand === "warn") {
        await runAction(interaction, subcommand as ModerationAction);
        return;
      }
      if (subcommand === "unmute") {
        if (!(await moderationService.canRun(member, "mute"))) {
          await interaction.reply({
            content: "Necesitas el rol de mute (dashboard) para desmutear.",
            flags: "Ephemeral",
          });
          return;
        }
        const target = interaction.options.getUser("usuario", true);
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await moderationService.unmute(
          interaction.guild!,
          member,
          target.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      if (subcommand === "warnings") {
        const target = interaction.options.getUser("usuario", true);
        await runWarnings(interaction, target.id);
        return;
      }
      if (subcommand === "warn-remove") {
        if (!(await canAccessDashboardWrites(member))) {
          await interaction.reply({
            content:
              "Solo usuarios con acceso de edicion al dashboard pueden remover advertencias.",
            flags: "Ephemeral",
          });
          return;
        }
        const target = interaction.options.getUser("usuario", true);
        await interaction.deferReply({ flags: "Ephemeral" });
        const warnings = await moderationService.warnings(
          interaction.guildId!,
          target.id,
        );
        const active = warnings.filter((warn) => !warn.revoked);
        if (active.length === 0) {
          await interaction.editReply({
            content: `<@${target.id}> no tiene advertencias activas.`,
          });
          return;
        }
        await interaction.editReply({
          content: `Elegi que advertencia de <@${target.id}> queres remover:`,
          components: [
            moderationService.buildRemoveWarnSelect(target.id, active),
          ],
        });
        return;
      }
      if (subcommand === "purge") {
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "No tienes permisos para purgar mensajes.",
            flags: "Ephemeral",
          });
          return;
        }
        if (!interaction.channel?.isTextBased()) {
          await interaction.reply({
            content: "Este comando debe usarse en un canal de texto.",
            flags: "Ephemeral",
          });
          return;
        }
        const amount = interaction.options.getInteger("cantidad", true);
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await moderationService.purge(
          interaction.channel as TextChannel,
          member,
          amount,
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      const apodoGroup = interaction.options.getSubcommandGroup(false);
      if (apodoGroup === "apodo") {
        if (!(await isGuildAdmin(member))) {
          await interaction.reply({
            content: "No tienes permisos para gestionar apodos forzados.",
            flags: "Ephemeral",
          });
          return;
        }
        const apodoAction = interaction.options.getSubcommand();
        await interaction.deferReply({ flags: "Ephemeral" });
        if (apodoAction === "forzar") {
          const target = interaction.options.getUser("usuario", true);
          const nickname = interaction.options.getString("apodo", true);
          const result = await forcedNickService.force(
            interaction.guild!,
            member.id,
            target.id,
            nickname,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (apodoAction === "liberar") {
          const target = interaction.options.getUser("usuario", true);
          const result = await forcedNickService.release(
            interaction.guild!,
            member.id,
            target.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        const rows = await forcedNickService.list(interaction.guildId!);
        if (rows.length === 0) {
          await interaction.editReply({
            content: "No hay apodos forzados en este servidor.",
          });
          return;
        }
        await interaction.editReply({
          content: rows
            .map(
              (row: { userId: string; nickname: string; updatedAt: Date }) =>
                `<@${row.userId}>: **${row.nickname}** (desde ${row.updatedAt.toLocaleString("es")})`,
            )
            .join("\n"),
        });
      }
    },
  },
];

type ModerationContextMenuInteraction =
  | UserContextMenuCommandInteraction
  | MessageContextMenuCommandInteraction;

export interface ModerationContextMenuHandler {
  name: string;
  type: ApplicationCommandType.User;
  builder: ContextMenuCommandBuilder;
  execute: (interaction: ModerationContextMenuInteraction) => Promise<void>;
}

export const moderationContextMenus: ModerationContextMenuHandler[] = [
  {
    name: "Moderar",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Moderar")
      .setType(ApplicationCommandType.User)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      const member = await ensureMember(interaction);
      if (!member) return;
      const results = await Promise.all(
        (["ban", "kick", "mute", "warn"] as ModerationAction[]).map(
          async (action) => ({
            action,
            allowed: await moderationService.canRun(member, action),
          }),
        ),
      );
      const allowed = results
        .filter((result) => result.allowed)
        .map((result) => result.action);
      if (allowed.length === 0) {
        await interaction.reply({
          content:
            "Necesitas al menos un rol de moderacion (ban/kick/mute/warn) configurado en el dashboard.",
          flags: "Ephemeral",
        });
        return;
      }
      await interaction.reply({
        content: `Acciones para <@${interaction.targetUser.id}>:`,
        components: [
          moderationService.buildActionMenu(interaction.targetUser.id, allowed),
        ],
        flags: "Ephemeral",
      });
    },
  },
  {
    name: "Advertencias",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Advertencias")
      .setType(ApplicationCommandType.User)
      .setDefaultMemberPermissions(0n),
    async execute(interaction) {
      if (!interaction.isUserContextMenuCommand()) {
        return;
      }
      await runWarnings(interaction, interaction.targetUser.id);
    },
  },
];
