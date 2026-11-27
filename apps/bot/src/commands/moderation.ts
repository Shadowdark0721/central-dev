import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ComponentType,
  ContextMenuCommandBuilder,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type SlashCommandSubcommandBuilder,
  type GuildMember,
  type MessageContextMenuCommandInteraction,
  type TextChannel,
  type UserContextMenuCommandInteraction,
} from "discord.js";
import {
  moderationService,
  forcedNickService,
  forcedMuteService,
  forcedForumService,
  forumPurgeService,
  messageMonitorService,
  ghostPingService,
  type ModerationAction,
} from "../services.js";
import {
  isGuildAdmin,
  isOwnerUser,
  canAccessDashboardWrites,
} from "../util/admin.js";
import { sendOwnerMock } from "../modules/moderation/OwnerChatModerationService.js";
import { formatDuration, parseDurationMinutes } from "../util/duration.js";
import { EMBED_COLOR } from "@central-dev/shared";

type ContextInteraction =
  | ChatInputCommandInteraction
  | UserContextMenuCommandInteraction
  | MessageContextMenuCommandInteraction;

const DURATION_HELP =
  "Duracion invalida. Usa 30m, 2h, 7d o 1h30m. Si pones solo un numero, se toma como minutos.";

function readDurationMinutes(
  interaction: ChatInputCommandInteraction,
): number | null {
  const raw = interaction.options.getString("duracion");
  if (!raw) return 60;
  return parseDurationMinutes(raw);
}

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
  let muteMinutes = 60;
  let muteNotify = true;
  if (action === "mute") {
    muteNotify = interaction.options.getBoolean("avisar") ?? true;
    const rawDuration = interaction.options.getString("duracion");
    if (rawDuration === null) {
      const token = moderationService.rememberMutePreset(
        member.id,
        [target.id],
        reason,
        muteNotify,
      );
      await interaction.reply({
        content: `Cuanto tiempo silencias a <@${target.id}>? Razon: ${reason || "Sin razon"}.${muteNotify ? "" : " Sin aviso por DM."}`,
        components: [moderationService.buildMutePresetRow(token)],
        flags: "Ephemeral",
      });
      return;
    }
    const parsed = parseDurationMinutes(rawDuration);
    if (parsed === null) {
      await interaction.reply({ content: DURATION_HELP, flags: "Ephemeral" });
      return;
    }
    muteMinutes = parsed;
  }
  let banMinutes: number | null = null;
  let banNotify = true;
  if (action === "ban") {
    banNotify = interaction.options.getBoolean("avisar") ?? true;
    const rawBanDuration = interaction.options.getString("duracion");
    if (rawBanDuration !== null) {
      const parsed = parseDurationMinutes(rawBanDuration);
      if (parsed === null) {
        await interaction.reply({ content: DURATION_HELP, flags: "Ephemeral" });
        return;
      }
      banMinutes = parsed;
    }
  }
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
      banMinutes,
      banNotify,
    );
  } else if (action === "kick") {
    result = await moderationService.kick(
      interaction.guild!,
      member,
      target.id,
      reason,
    );
  } else if (action === "mute") {
    result = await moderationService.mute(
      interaction.guild!,
      member,
      target.id,
      muteMinutes,
      reason,
      muteNotify,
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

  function configurePurgeSubcommand(
    sub: SlashCommandSubcommandBuilder,
    name: string,
    description: string,
  ): SlashCommandSubcommandBuilder {
    return sub
      .setName(name)
      .setDescription(description)
      .addIntegerOption((option) =>
        option
          .setName("cantidad")
          .setDescription("Cuantos mensajes borrar (1-500, default 50)")
          .setMinValue(1)
          .setMaxValue(500),
      )
      .addUserOption((option) =>
        option
          .setName("usuario")
          .setDescription("Solo mensajes de este usuario"),
      )
      .addChannelOption((option) =>
        option
          .setName("canal")
          .setDescription("Canal donde borrar (default: el actual)")
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
      )
      .addBooleanOption((option) =>
        option.setName("bots").setDescription("Solo mensajes de bots"),
      )
      .addBooleanOption((option) =>
        option.setName("humanos").setDescription("Solo mensajes de personas"),
      )
      .addStringOption((option) =>
        option
          .setName("contiene")
          .setDescription("Solo mensajes que contengan este texto")
          .setMaxLength(100),
      );
  }

  function isBulkDeletableChannel(channel: unknown): channel is TextChannel {
    return (
      typeof channel === "object" &&
      channel !== null &&
      "bulkDelete" in channel &&
      typeof (channel as { bulkDelete?: unknown }).bulkDelete === "function"
    );
  }

  async function runPurge(
    interaction: ChatInputCommandInteraction,
  ): Promise<void> {
    const member = await ensureMember(interaction);
    if (!member) return;
    if (!(await canAccessDashboardWrites(member))) {
      await interaction.reply({
        content:
          "Solo el owner o usuarios con acceso de edicion al dashboard pueden purgar mensajes.",
        flags: "Ephemeral",
      });
      return;
    }
    const selected = interaction.options.getChannel("canal");
    const channel = selected ?? interaction.channel;
    if (!isBulkDeletableChannel(channel)) {
      await interaction.reply({
        content: "Este canal no admite borrado masivo de mensajes.",
        flags: "Ephemeral",
      });
      return;
    }
    const amount = interaction.options.getInteger("cantidad") ?? 50;
    const target = interaction.options.getUser("usuario");
    const botsOnly = interaction.options.getBoolean("bots") ?? false;
    const humansOnly = interaction.options.getBoolean("humanos") ?? false;
    const contains = interaction.options.getString("contiene");
    await interaction.deferReply({ flags: "Ephemeral" });
    const result = await moderationService.purgeFiltered(channel, member, {
      amount,
      userId: target?.id ?? null,
      botsOnly,
      humansOnly,
      contains,
    });
    await interaction.editReply({ content: result.message });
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

const MUTE_VARIOS_USER_KEYS = [
  "usuario",
  "usuario2",
  "usuario3",
  "usuario4",
  "usuario5",
  "usuario6",
  "usuario7",
  "usuario8",
  "usuario9",
  "usuario10",
] as const;

function collectMuteVariosTargets(
  interaction: ChatInputCommandInteraction,
): string[] {
  const ids: string[] = [];
  for (const key of MUTE_VARIOS_USER_KEYS) {
    const user = interaction.options.getUser(key);
    if (user) ids.push(user.id);
  }
  return [...new Set(ids)];
}

async function runMuteVarios(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const member = await ensureMember(interaction);
  if (!member) return;
  if (!(await moderationService.canRun(member, "mute"))) {
    await interaction.reply({
      content: "Necesitas el rol de mute (dashboard) para silenciar.",
      flags: "Ephemeral",
    });
    return;
  }
  const targetIds = collectMuteVariosTargets(interaction);
  const reason = interaction.options.getString("razon") ?? "";
  const notify = interaction.options.getBoolean("avisar") ?? true;
  const rawDuration = interaction.options.getString("duracion");
  if (rawDuration === null) {
    const token = moderationService.rememberMutePreset(
      member.id,
      targetIds,
      reason,
      notify,
    );
    await interaction.reply({
      content: `Cuanto tiempo silencias a ${targetIds.length} usuario(s)? Razon: ${reason || "Sin razon"}.${notify ? "" : " Sin aviso por DM."}`,
      components: [moderationService.buildMutePresetRow(token)],
      flags: "Ephemeral",
    });
    return;
  }
  const minutes = parseDurationMinutes(rawDuration);
  if (minutes === null) {
    await interaction.reply({ content: DURATION_HELP, flags: "Ephemeral" });
    return;
  }
  await interaction.deferReply({ flags: "Ephemeral" });
  const result = await moderationService.muteMany(
    interaction.guild!,
    member,
    targetIds,
    minutes,
    reason,
    notify,
  );
  await interaction.editReply({ content: result.message });
}

async function runMuteGlobal(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const member = await ensureMember(interaction);
  if (!member) return;
  if (!(await moderationService.canRun(member, "mute"))) {
    await interaction.reply({
      content: "Necesitas el rol de mute (dashboard) para silenciar.",
      flags: "Ephemeral",
    });
    return;
  }
  const minutes = readDurationMinutes(interaction);
  if (minutes === null) {
    await interaction.reply({ content: DURATION_HELP, flags: "Ephemeral" });
    return;
  }
  const reason = interaction.options.getString("razon") ?? "";
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("mod-mute-global-confirm")
      .setLabel("Confirmar mute global")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("mod-mute-global-cancel")
      .setLabel("Cancelar")
      .setStyle(ButtonStyle.Secondary),
  );
  await interaction.reply({
    content: `Vas a silenciar a TODOS los miembros del servidor por ${formatDuration(minutes)}. Confirmas?`,
    components: [row],
    flags: "Ephemeral",
    fetchReply: true,
  });
  try {
    const prompt = await interaction.fetchReply();
    const confirmation = await prompt.awaitMessageComponent({
      filter: (component) =>
        component.user.id === interaction.user.id &&
        (component.customId === "mod-mute-global-confirm" ||
          component.customId === "mod-mute-global-cancel"),
      time: 30_000,
      componentType: ComponentType.Button,
    });
    if (confirmation.customId === "mod-mute-global-cancel") {
      await confirmation.update({
        content: "Mute global cancelado.",
        components: [],
      });
      return;
    }
    await confirmation.update({
      content: "Aplicando mute global...",
      components: [],
    });
    const result = await moderationService.muteGlobal(
      interaction.guild!,
      member,
      minutes,
      reason,
    );
    await interaction.editReply({ content: result.message });
  } catch {
    await interaction
      .editReply({
        content: "Tiempo agotado. Mute global cancelado.",
        components: [],
      })
      .catch(() => undefined);
  }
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
          .setDescription("Banea a un usuario (con duracion es temporal)")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a banear")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Temporal: 30m, 2h, 7d (si la omites, ban permanente)")
              .setMaxLength(32),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del ban"),
          )
          .addIntegerOption((option) =>
            option
              .setName("dias")
              .setDescription("Dias de mensajes a borrar (0 a 7)")
              .setMinValue(0)
              .setMaxValue(7),
          )
          .addBooleanOption((option) =>
            option
              .setName("avisar")
              .setDescription("Avisar por DM al usuario (default si)"),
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
          .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion: 30m, 2h, 7d (si la omites, elegis con botones)")
              .setMaxLength(32),
          )
          .addBooleanOption((option) =>
            option
              .setName("avisar")
              .setDescription("Avisar por DM al usuario (default si)"),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del mute"),
          ),
      )
      .addSubcommand((sub) => {
        sub
          .setName("mute-varios")
          .setDescription("Silencia a varios usuarios a la vez")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Primer usuario a silenciar")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion: 30m, 2h, 7d, 1h30m (sin unidad = minutos)")
              .setMaxLength(32),
          )
          .addBooleanOption((option) =>
            option
              .setName("avisar")
              .setDescription("Avisar por DM a los usuarios (default si)"),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del mute"),
          );
        for (let index = 2; index <= 10; index += 1) {
          sub.addUserOption((option) =>
            option
              .setName(`usuario${index}`)
              .setDescription(`Usuario ${index} (opcional)`),
          );
        }
        return sub;
      })
      .addSubcommand((sub) =>
        sub
          .setName("mute-global")
          .setDescription("Silencia a todos los miembros del servidor")
          .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion: 30m, 2h, 7d, 1h30m (sin unidad = minutos)")
              .setMaxLength(32),
          )
          .addStringOption((option) =>
            option.setName("razon").setDescription("Razon del mute global"),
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
          configurePurgeSubcommand(
            sub,
            "purge",
            "Borra mensajes con filtros (usuario, bots, texto, canal)",
          ),
        )
        .addSubcommand((sub) =>
          configurePurgeSubcommand(
            sub,
            "clear",
            "Borra mensajes con filtros (igual que purge)",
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
      )
      .addSubcommandGroup((group) =>
        group
          .setName("forcemute")
          .setDescription("Silencio forzado persistente")
          .addSubcommand((sub) =>
            sub
              .setName("aplicar")
              .setDescription("Aplica un silencio que no se puede quitar hasta que expire")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("duracion")
                  .setDescription("Duracion: 30m, 2h, 7d (sin unidad = minutos, default 60)")
                  .setMaxLength(32)
                  .setRequired(false),
              )
              .addStringOption((option) =>
                option
                  .setName("razon")
                  .setDescription("Razon del silencio forzado")
                  .setRequired(false),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("liberar")
              .setDescription("Remueve el silencio forzado de un usuario")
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
              .setDescription("Lista silencios forzados activos"),
          ),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("foroforzado")
          .setDescription("Forzar y restaurar nombres de foros o hilos")
          .addSubcommand((sub) =>
            sub
              .setName("forzar-canal")
              .setDescription("Fija el nombre de un foro o hilo especifico para que nadie lo cambie")
              .addChannelOption((option) =>
                option
                  .setName("canal")
                  .setDescription("Canal de foro o hilo a forzar")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("nombre")
                  .setDescription("Nombre forzado a imponer")
                  .setRequired(true)
                  .setMaxLength(100),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("liberar-canal")
              .setDescription("Quita el nombre forzado de un foro o hilo especifico")
              .addChannelOption((option) =>
                option
                  .setName("canal")
                  .setDescription("Canal de foro o hilo a liberar")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("listar-canales")
              .setDescription("Lista nombres forzados activos en foros e hilos especificos"),
          )
          .addSubcommand((sub) =>
            sub
              .setName("forzar-usuario")
              .setDescription("Fuerza el nombre de TODOS los foros e hilos creados por un usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("nombre")
                  .setDescription("Nombre forzado que tendran sus foros")
                  .setRequired(true)
                  .setMaxLength(100),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("liberar-usuario")
              .setDescription("Quita el nombre forzado de foros para un usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("listar-usuarios")
              .setDescription("Lista usuarios con nombre forzado en sus foros"),
          ),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("foropurge")
          .setDescription("Auto-borrar foros e hilos creados por un usuario")
          .addSubcommand((sub) =>
            sub
              .setName("activar")
              .setDescription("Borra de inmediato cualquier post de foro o hilo creado por el usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario objetivo")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("desactivar")
              .setDescription("Deja de auto-borrar foros creados por el usuario")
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
              .setDescription("Lista usuarios con auto-borrado de foros activo"),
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
      if (subcommand === "mute-varios") {
        await runMuteVarios(interaction);
        return;
      }
              if (subcommand === "mute-global") {
          await runMuteGlobal(interaction);
          return;
        }
        if (subcommand === "purge" || subcommand === "clear") {
          await runPurge(interaction);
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
      const groupName = interaction.options.getSubcommandGroup(false);
      if (groupName === "apodo") {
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
        return;
      }
      if (groupName === "forcemute") {
        if (!isOwnerUser(member.id)) {
          await sendOwnerMock(
            (payload) => interaction.reply(payload),
            "El silencio forzado es cosa del dueno.",
          );
          return;
        }
        const forcemuteAction = interaction.options.getSubcommand();
        await interaction.deferReply({ flags: "Ephemeral" });
        if (forcemuteAction === "aplicar") {
          const target = interaction.options.getUser("usuario", true);
          const duration = readDurationMinutes(interaction);
          if (duration === null) {
            await interaction.editReply({ content: DURATION_HELP });
            return;
          }
          const reason = interaction.options.getString("razon");
          const result = await forcedMuteService.force(
            interaction.guild!,
            member.id,
            target.id,
            duration,
            reason,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (forcemuteAction === "liberar") {
          const target = interaction.options.getUser("usuario", true);
          const result = await forcedMuteService.release(
            interaction.guild!,
            member.id,
            target.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        const rows = await forcedMuteService.list(interaction.guildId!);
        if (rows.length === 0) {
          await interaction.editReply({
            content: "No hay silencios forzados activos en este servidor.",
          });
          return;
        }
        await interaction.editReply({
          content: rows
            .map(
              (row: { userId: string; durationMinutes: number; expiresAt: Date; reason: string | null }) =>
                `<@${row.userId}>: ${formatDuration(row.durationMinutes)} (hasta ${row.expiresAt.toLocaleString("es")}) — ${row.reason ?? "Sin razon"}`,
            )
            .join("\n"),
        });
        return;
      }
      if (groupName === "foroforzado") {
        if (!isOwnerUser(member.id)) {
          await sendOwnerMock(
            (payload) => interaction.reply(payload),
            "Los nombres forzados de foros son cosa del dueno.",
          );
          return;
        }
        const forumAction = interaction.options.getSubcommand();
        await interaction.deferReply({ flags: "Ephemeral" });
        if (forumAction === "forzar-canal") {
          const channel = interaction.options.getChannel("canal", true);
          const name = interaction.options.getString("nombre", true);
          const result = await forcedForumService.forceChannel(
            interaction.guild!,
            member.id,
            channel.id,
            name,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (forumAction === "liberar-canal") {
          const channel = interaction.options.getChannel("canal", true);
          const result = await forcedForumService.releaseChannel(
            interaction.guild!,
            member.id,
            channel.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (forumAction === "listar-canales") {
          const rows = await forcedForumService.listChannels(interaction.guildId!);
          if (rows.length === 0) {
            await interaction.editReply({
              content: "No hay nombres forzados de foros/hilos puntuales en este servidor.",
            });
            return;
          }
          await interaction.editReply({
            content: rows
              .map(
                (row: { channelId: string; name: string; updatedAt: Date }) =>
                  `<#${row.channelId}>: **${row.name}** (desde ${row.updatedAt.toLocaleString("es")})`,
              )
              .join("\n"),
          });
          return;
        }
        if (forumAction === "forzar-usuario") {
          const target = interaction.options.getUser("usuario", true);
          const name = interaction.options.getString("nombre", true);
          const result = await forcedForumService.forceUser(
            interaction.guild!,
            member.id,
            target.id,
            name,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (forumAction === "liberar-usuario") {
          const target = interaction.options.getUser("usuario", true);
          const result = await forcedForumService.releaseUser(
            interaction.guild!,
            member.id,
            target.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (forumAction === "listar-usuarios") {
          const rows = await forcedForumService.listUsers(interaction.guildId!);
          if (rows.length === 0) {
            await interaction.editReply({
              content: "No hay usuarios con nombres forzados en sus foros.",
            });
            return;
          }
          await interaction.editReply({
            content: rows
              .map(
                (row: { userId: string; name: string; updatedAt: Date }) =>
                  `<@${row.userId}>: **${row.name}** (desde ${row.updatedAt.toLocaleString("es")})`,
              )
              .join("\n"),
          });
          return;
        }
      }
      if (groupName === "foropurge") {
        if (!isOwnerUser(member.id)) {
          await sendOwnerMock(
            (payload) => interaction.reply(payload),
            "El auto-borrado de foros es cosa del dueno.",
          );
          return;
        }
        const purgeAction = interaction.options.getSubcommand();
        await interaction.deferReply({ flags: "Ephemeral" });
        if (purgeAction === "activar") {
          const target = interaction.options.getUser("usuario", true);
          const result = await forumPurgeService.enable(
            interaction.guildId!,
            member.id,
            target.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        if (purgeAction === "desactivar") {
          const target = interaction.options.getUser("usuario", true);
          const result = await forumPurgeService.disable(
            interaction.guildId!,
            member.id,
            target.id,
          );
          await interaction.editReply({ content: result.message });
          return;
        }
        const rows = await forumPurgeService.list(interaction.guildId!);
        if (rows.length === 0) {
          await interaction.editReply({
            content: "No hay usuarios configurados para auto-borrado de foros.",
          });
          return;
        }
        await interaction.editReply({
          content: rows
            .map(
              (row: { userId: string; actorId: string; createdAt: Date }) =>
                `<@${row.userId}> (configurado por <@${row.actorId}> el ${row.createdAt.toLocaleString("es")})`,
            )
            .join("\n"),
        });
        return;
      }
    },
  },
  {
    name: "purge",
    builder: new SlashCommandBuilder()
      .setName("purge")
      .setDescription("Borra mensajes del canal")
      .setDefaultMemberPermissions(0n)
      .addIntegerOption((option) =>
        option
          .setName("cantidad")
          .setDescription("Cantidad de mensajes (1-100)")
          .setRequired(true),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;
      if (!(await canAccessDashboardWrites(member))) {
        await interaction.reply({
          content:
            "Solo usuarios con acceso de edicion al dashboard pueden purgar mensajes.",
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
    },
  },
  {
    name: "limpiar",
    builder: new SlashCommandBuilder()
      .setName("limpiar")
      .setDescription("Borra mensajes de un usuario en este canal")
      .setDefaultMemberPermissions(0n)
      .addUserOption((option) =>
        option
          .setName("usuario")
          .setDescription("Usuario cuyos mensajes queres borrar")
          .setRequired(true),
      )
      .addIntegerOption((option) =>
        option
          .setName("cantidad")
          .setDescription("Cuantos mensajes borrar (1-100)")
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(100),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;
      if (!(await canAccessDashboardWrites(member))) {
        await interaction.reply({
          content:
            "Solo usuarios con acceso de edicion al dashboard pueden borrar mensajes de un usuario.",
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
      const target = interaction.options.getUser("usuario", true);
      const amount = interaction.options.getInteger("cantidad", true);
      await interaction.deferReply({ flags: "Ephemeral" });
      const result = await moderationService.purgeUser(
        interaction.channel as TextChannel,
        member,
        target.id,
        amount,
      );
      await interaction.editReply({ content: result.message });
    },
  },
  {
    name: "monitor",
    builder: new SlashCommandBuilder()
      .setName("monitor")
      .setDescription("Silencio suave: borra todo lo que envie un usuario")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("activar")
          .setDescription("Empieza a borrar todos los mensajes de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a monitorear")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("desactivar")
          .setDescription("Deja de borrar los mensajes de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a dejar de monitorear")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("listar").setDescription("Lista los monitores activos"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;
      if (!(await canAccessDashboardWrites(member))) {
        await interaction.reply({
          content:
            "Solo usuarios con acceso de edicion al dashboard pueden gestionar monitores.",
          flags: "Ephemeral",
        });
        return;
      }
      const monitorAction = interaction.options.getSubcommand();
      await interaction.deferReply({ flags: "Ephemeral" });
      if (monitorAction === "activar") {
        const target = interaction.options.getUser("usuario", true);
        const result = await messageMonitorService.enable(
          interaction.guildId!,
          member.id,
          target.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      if (monitorAction === "desactivar") {
        const target = interaction.options.getUser("usuario", true);
        const result = await messageMonitorService.disable(
          interaction.guildId!,
          member.id,
          target.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      const rows = await messageMonitorService.list(interaction.guildId!);
      if (rows.length === 0) {
        await interaction.editReply({
          content: "No hay monitores activos en este servidor.",
        });
        return;
      }
      await interaction.editReply({
        content: rows
          .map(
            (row) =>
              `<@${row.userId}> - puesto por <@${row.actorId}> (${row.createdAt.toLocaleString("es")})`,
          )
          .join("\n"),
      });
    },
  },
  {
    name: "molestar",
    builder: new SlashCommandBuilder()
      .setName("molestar")
      .setDescription("Ping fantasma: menciona y borra en loop")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("activar")
          .setDescription("Empieza a mencionar y borrar a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a molestar")
              .setRequired(true),
          )
          .addChannelOption((option) =>
            option
              .setName("canal")
              .setDescription("Canal donde pings (default: este)")
              .addChannelTypes(
                ChannelType.GuildText,
                ChannelType.GuildAnnouncement,
                ChannelType.GuildVoice,
                ChannelType.PublicThread,
                ChannelType.PrivateThread,
                ChannelType.AnnouncementThread,
              ),
          )
          .addStringOption((option) =>
            option
              .setName("mensaje")
              .setDescription(
                "Texto extra (opcional). Si no pones nada, solo pings",
              )
              .setRequired(false)
              .setMaxLength(1800),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("desactivar")
          .setDescription("Deja de mencionar a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a dejar de molestar")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("listar")
          .setDescription("Lista los pings fantasma activos"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await ensureMember(interaction);
      if (!member) return;
      if (!(await canAccessDashboardWrites(member))) {
        await interaction.reply({
          content:
            "Solo usuarios con acceso de edicion al dashboard pueden gestionar pings fantasma.",
          flags: "Ephemeral",
        });
        return;
      }
      const molestarAction = interaction.options.getSubcommand();
      await interaction.deferReply({ flags: "Ephemeral" });
      if (molestarAction === "activar") {
        const target = interaction.options.getUser("usuario", true);
        if (target.bot) {
          await interaction.editReply({
            content: "No puedes poner ping fantasma a un bot.",
          });
          return;
        }
        const chosen = interaction.options.getChannel("canal");
        const channel = chosen ?? interaction.channel;
        if (!channel || !("send" in channel)) {
          await interaction.editReply({
            content: "Elegi un canal de texto (o usa el comando en uno).",
          });
          return;
        }
        const result = await ghostPingService.enable(
          interaction.guildId!,
          member.id,
          target.id,
          channel.id,
          interaction.options.getString("mensaje"),
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      if (molestarAction === "desactivar") {
        const target = interaction.options.getUser("usuario", true);
        const result = await ghostPingService.disable(
          interaction.guildId!,
          member.id,
          target.id,
        );
        await interaction.editReply({ content: result.message });
        return;
      }
      const ghostRows = await ghostPingService.list(interaction.guildId!);
      if (ghostRows.length === 0) {
        await interaction.editReply({
          content: "No hay pings fantasma activos en este servidor.",
        });
        return;
      }
      const shown = ghostRows.slice(0, 25);
      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle("Molestar")
        .setDescription(
          shown.length === 1
            ? "1 usuario con ping fantasma."
            : `${shown.length} usuarios con ping fantasma.`,
        )
        .addFields(
          shown.map((row) => ({
            name: `${row.hitCount} pings`,
            value: [
              `<@${row.userId}>`,
              `Canal: <#${row.channelId}>`,
              `Por: <@${row.actorId}>`,
              `Desde: ${row.createdAt.toLocaleString("es")}`,
            ].join("\n"),
            inline: true,
          })),
        )
        .setFooter({
          text:
            ghostRows.length > 25
              ? `Mostrando 25 de ${ghostRows.length}`
              : `${ghostRows.length} activos`,
        });
      await interaction.editReply({ embeds: [embed] });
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
