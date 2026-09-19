import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type UserContextMenuCommandInteraction,
  type MessageContextMenuCommandInteraction,
  type GuildMember,
} from "discord.js";
import {
  DANGER_COLOR,
  EMBED_COLOR,
  REPUTATION_ENTRY_KINDS,
  REPUTATION_KIND_LABELS,
  REPUTATION_SEVERITY_LABELS,
  REPUTATION_SEVERITIES,
  SUCCESS_COLOR,
  type ReputationEntryKindValue,
  type ReputationSeverityValue,
} from "@central-dev/shared";
import { reputationService } from "../services.js";
import { canManageReputation, canReviewReputation } from "../util/admin.js";
import { config } from "../env.js";

const KIND_CHOICES = REPUTATION_ENTRY_KINDS.map((kind) => ({
  name: REPUTATION_KIND_LABELS[kind],
  value: kind,
}));

const SEVERITY_CHOICES = REPUTATION_SEVERITIES.map((severity) => ({
  name: REPUTATION_SEVERITY_LABELS[severity],
  value: severity,
}));

function parseTags(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 10);
}

async function requireMember(
  interaction: ChatInputCommandInteraction,
): Promise<GuildMember | null> {
  if (!interaction.inGuild() || !interaction.member) {
    await interaction.reply({
      content: "Este comando solo funciona dentro de un servidor.",
      flags: "Ephemeral",
    });
    return null;
  }
  const member = interaction.member;
  if (member instanceof Object && "permissions" in member) {
    return member as GuildMember;
  }
  return interaction.guild!.members.fetch(interaction.user.id).catch(() => null);
}

function publicLink(userId: string): string {
  if (!config.publicUrl) {
    return "Configura PUBLIC_URL para compartir el perfil publico.";
  }
  return `${config.publicUrl.replace(/\/$/, "")}/r/${userId}`;
}

export const reputationCommands = [
  {
    name: "reputacion",
    builder: new SlashCommandBuilder()
      .setName("reputacion")
      .setDescription("Red de reputacion: blacklist, vigilancia, vouches y reseñas")
      .addSubcommand((sub) =>
        sub
          .setName("ver")
          .setDescription("Muestra el perfil de reputacion de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a consultar")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("registrar")
          .setDescription("Registra blacklist, vigilancia o estafa sobre un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a registrar")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("motivo")
              .setDescription("Motivo interno del registro")
              .setRequired(true)
              .setMaxLength(1000),
          )
          .addStringOption((option) =>
            option
              .setName("tipo")
              .setDescription("Tipo de registro")
              .setRequired(false)
              .addChoices(KIND_CHOICES),
          )
          .addStringOption((option) =>
            option
              .setName("severidad")
              .setDescription("Gravedad del registro")
              .setRequired(false)
              .addChoices(SEVERITY_CHOICES),
          )
          .addStringOption((option) =>
            option
              .setName("resumen-publico")
              .setDescription("Resumen visible en la pagina publica")
              .setRequired(false)
              .setMaxLength(1000),
          )
          .addStringOption((option) =>
            option
              .setName("evidencia")
              .setDescription("Link a la evidencia (captura, transcript, video)")
              .setRequired(false)
              .setMaxLength(2000),
          )
          .addStringOption((option) =>
            option
              .setName("etiquetas")
              .setDescription("Etiquetas separadas por coma")
              .setRequired(false)
              .setMaxLength(300),
          )
          .addIntegerOption((option) =>
            option
              .setName("expira-dias")
              .setDescription("Dias hasta que el registro expire solo")
              .setRequired(false)
              .setMinValue(1)
              .setMaxValue(3650),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("evidencia")
          .setDescription("Agrega evidencia al ultimo registro de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario del registro")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("url")
              .setDescription("Link de la evidencia")
              .setRequired(false)
              .setMaxLength(2000),
          )
          .addStringOption((option) =>
            option
              .setName("texto")
              .setDescription("Nota o transcripcion de la evidencia")
              .setRequired(false)
              .setMaxLength(2000),
          )
          .addStringOption((option) =>
            option
              .setName("tipo")
              .setDescription("Tipo de registro a modificar")
              .setRequired(false)
              .addChoices(KIND_CHOICES),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("revocar")
          .setDescription("Revoca el registro activo de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a revocar")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("tipo")
              .setDescription("Tipo de registro a revocar")
              .setRequired(false)
              .addChoices(KIND_CHOICES),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("vouch")
          .setDescription("Deja un vouch publico sobre un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a recomendar")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("estrellas")
              .setDescription("Calificacion de 1 a 5")
              .setRequired(true)
              .setMinValue(1)
              .setMaxValue(5),
          )
          .addStringOption((option) =>
            option
              .setName("comentario")
              .setDescription("Por que lo recomendas")
              .setRequired(false)
              .setMaxLength(1000),
          )
          .addStringOption((option) =>
            option
              .setName("ticket")
              .setDescription("ID del ticket cerrado que prueba la operacion")
              .setRequired(false)
              .setMaxLength(40),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("listar")
          .setDescription("Lista los registros activos del servidor")
          .addStringOption((option) =>
            option
              .setName("tipo")
              .setDescription("Filtrar por tipo")
              .setRequired(false)
              .addChoices(KIND_CHOICES),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("enlace")
          .setDescription("Obtiene el enlace publico del perfil de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a consultar")
              .setRequired(true),
          ),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await requireMember(interaction);
      if (!member) return;
      const guild = interaction.guild!;
      const subcommand = interaction.options.getSubcommand();

      if (subcommand === "ver") {
        const target = interaction.options.getUser("usuario", true);
        await interaction.deferReply({ flags: "Ephemeral" });
        const profile = await reputationService.profileForGuild(
          guild.id,
          target.id,
          guild,
        );
        await interaction.editReply({
          embeds: [reputationService.buildProfileEmbed(profile)],
        });
        return;
      }

      if (subcommand === "enlace") {
        const target = interaction.options.getUser("usuario", true);
        await interaction.reply({
          content: publicLink(target.id),
          flags: "Ephemeral",
        });
        return;
      }

      if (subcommand === "vouch") {
        const target = interaction.options.getUser("usuario", true);
        const rating = interaction.options.getInteger("estrellas", true);
        const comment = interaction.options.getString("comentario");
        const ticketId = interaction.options.getString("ticket");
        await interaction.deferReply({ flags: "Ephemeral" });
        const result = await reputationService.createVouch(
          {
            guildId: guild.id,
            fromUserId: interaction.user.id,
            toUserId: target.id,
            actorId: interaction.user.id,
            rating,
            comment,
            ticketId,
            source: "DISCORD",
          },
          guild,
        );
        await interaction.editReply({
          content: result.ok
            ? `Vouch de ${rating}/5 registrado sobre <@${target.id}>. ${result.message}`
            : result.message,
          allowedMentions: { parse: [] },
        });
        return;
      }

      if (subcommand === "registrar") {
        if (!(await canManageReputation(member))) {
          await interaction.reply({
            content:
              "Necesitas un rol de reputacion configurado en el dashboard o acceso de edicion.",
            flags: "Ephemeral",
          });
          return;
        }
        const target = interaction.options.getUser("usuario", true);
        const reason = interaction.options.getString("motivo", true);
        const kind =
          (interaction.options.getString("tipo") as ReputationEntryKindValue | null) ??
          "BLACKLIST";
        const severity =
          (interaction.options.getString("severidad") as ReputationSeverityValue | null) ??
          "MEDIUM";
        const publicSummary = interaction.options.getString("resumen-publico");
        const evidenceUrl = interaction.options.getString("evidencia");
        const tags = parseTags(interaction.options.getString("etiquetas"));
        const days = interaction.options.getInteger("expira-dias");
        await interaction.deferReply({ flags: "Ephemeral" });
        const entry = await reputationService.createEntry(
          {
            guildId: guild.id,
            userId: target.id,
            actorId: interaction.user.id,
            kind,
            severity,
            reason,
            publicSummary,
            tags,
            expiresAt: days ? new Date(Date.now() + days * 86400000) : null,
            evidence: evidenceUrl
              ? [{ kind: "LINK", url: evidenceUrl, label: "Evidencia" }]
              : [],
          },
          guild,
        );
        await reputationService.notifyEntry(
          guild,
          target.id,
          member.displayName,
          entry.kind,
        );
        await interaction.editReply({
          content: `${REPUTATION_KIND_LABELS[entry.kind]} ${REPUTATION_SEVERITY_LABELS[entry.severity]} registrada sobre <@${target.id}>. Perfil: ${publicLink(target.id)}`,
          allowedMentions: { parse: [] },
        });
        return;
      }

      if (subcommand === "evidencia") {
        if (!(await canManageReputation(member))) {
          await interaction.reply({
            content:
              "Necesitas un rol de reputacion configurado en el dashboard o acceso de edicion.",
            flags: "Ephemeral",
          });
          return;
        }
        const target = interaction.options.getUser("usuario", true);
        const url = interaction.options.getString("url");
        const text = interaction.options.getString("texto");
        const kind = (interaction.options.getString("tipo") as
          | ReputationEntryKindValue
          | null) ?? undefined;
        if (!url && !text) {
          await interaction.reply({
            content: "Indica una url o un texto de evidencia.",
            flags: "Ephemeral",
          });
          return;
        }
        await interaction.deferReply({ flags: "Ephemeral" });
        const entry = await reputationService.latestEntry(guild.id, target.id, kind);
        if (!entry) {
          await interaction.editReply({
            content: "Ese usuario no tiene registros en este servidor.",
          });
          return;
        }
        await reputationService.addEvidence(
          guild.id,
          entry.id,
          {
            kind: url ? "LINK" : "TEXT",
            url: url ?? null,
            content: text ?? null,
          },
          interaction.user.id,
        );
        await interaction.editReply({
          content: `Evidencia agregada al registro ${REPUTATION_KIND_LABELS[entry.kind]}.`,
        });
        return;
      }

      if (subcommand === "revocar") {
        if (!(await canReviewReputation(member))) {
          await interaction.reply({
            content:
              "Necesitas un rol de revision de reputacion configurado en el dashboard.",
            flags: "Ephemeral",
          });
          return;
        }
        const target = interaction.options.getUser("usuario", true);
        const kind = (interaction.options.getString("tipo") as
          | ReputationEntryKindValue
          | null) ?? undefined;
        await interaction.deferReply({ flags: "Ephemeral" });
        const entry = await reputationService.latestEntry(guild.id, target.id, kind);
        if (!entry) {
          await interaction.editReply({
            content: "Ese usuario no tiene registros en este servidor.",
          });
          return;
        }
        await reputationService.revokeEntry(guild.id, entry.id, interaction.user.id);
        await interaction.editReply({
          content: `Registro ${REPUTATION_KIND_LABELS[entry.kind]} revocado.`,
        });
        return;
      }

      if (!(await canManageReputation(member))) {
        await interaction.reply({
          content:
            "Necesitas un rol de reputacion configurado en el dashboard o acceso de edicion.",
          flags: "Ephemeral",
        });
        return;
      }
      const kind = (interaction.options.getString("tipo") as
        | ReputationEntryKindValue
        | null) ?? undefined;
      await interaction.deferReply({ flags: "Ephemeral" });
      const list = await reputationService.listEntries(guild.id, {
        kind,
        status: "ACTIVE",
        limit: 25,
      });
      if (list.items.length === 0) {
        await interaction.editReply({ content: "No hay registros activos." });
        return;
      }
      const embed = new EmbedBuilder()
        .setColor(DANGER_COLOR)
        .setTitle("Registros activos")
        .setDescription(
          list.items
            .map(
              (row) =>
                `<@${row.userId}> · ${REPUTATION_KIND_LABELS[row.kind]} ${REPUTATION_SEVERITY_LABELS[row.severity]} · ${row.reason.slice(0, 100)}`,
            )
            .join("\n")
            .slice(0, 4000),
        )
        .setFooter({ text: `${list.total} registros activos en total` });
      await interaction.editReply({
        embeds: [embed],
        allowedMentions: { parse: [] },
      });
    },
  },
];

export interface ReputationContextMenuHandler {
  name: string;
  type: ApplicationCommandType.User;
  builder: ContextMenuCommandBuilder;
  execute: (
    interaction:
      | UserContextMenuCommandInteraction
      | MessageContextMenuCommandInteraction,
  ) => Promise<void>;
}

export const reputationContextMenus: ReputationContextMenuHandler[] = [
  {
    name: "Ver reputacion",
    type: ApplicationCommandType.User,
    builder: new ContextMenuCommandBuilder()
      .setName("Ver reputacion")
      .setType(ApplicationCommandType.User)
      .setDefaultMemberPermissions(0n),
    async execute(
      interaction:
        | UserContextMenuCommandInteraction
        | MessageContextMenuCommandInteraction,
    ) {
      const member = interaction.member as GuildMember | null;
      if (!interaction.inGuild() || !member || !interaction.guild) {
        return;
      }
      const targetId = interaction.isUserContextMenuCommand()
        ? interaction.targetUser.id
        : interaction.targetMessage.author.id;
      await interaction.deferReply({ flags: "Ephemeral" });
      if (!(await canManageReputation(member))) {
        await interaction.editReply({
          content:
            "Necesitas un rol de reputacion configurado en el dashboard o acceso de edicion.",
        });
        return;
      }
      const profile = await reputationService.profileForGuild(
        interaction.guild.id,
        targetId,
        interaction.guild,
      );
      const embed = reputationService.buildProfileEmbed(profile);
      if (!profile.hasData) {
        embed.setColor(EMBED_COLOR);
      } else if (profile.score >= 70) {
        embed.setColor(SUCCESS_COLOR);
      }
      await interaction.editReply({ embeds: [embed] });
    },
  },
];
