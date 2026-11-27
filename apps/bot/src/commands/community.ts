import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { prisma } from "@central-dev/db";
import {
  xpService,
  pollService,
  tagService,
  appealService,
} from "../services.js";
import { isGuildAdmin } from "../util/admin.js";
import { parseDurationMinutes } from "../util/duration.js";

function ephemeral(interaction: ChatInputCommandInteraction, content: string) {
  return interaction.reply({ content, flags: "Ephemeral" });
}

export const communityCommands = [
  {
    name: "rank",
    builder: new SlashCommandBuilder()
      .setName("rank")
      .setDescription("Mira tu nivel y XP en el servidor")
      .addUserOption((option) =>
        option.setName("usuario").setDescription("Usuario a consultar (opcional)"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const userId =
        interaction.options.getUser("usuario")?.id ??
        interaction.member.user.id;
      const guildId = interaction.guildId!;
      const result = await xpService.rank(guildId, userId);
      if (!result) {
        await ephemeral(
          interaction,
          userId === interaction.member.user.id
            ? "Todavia no tenes XP. Escribi mensajes para ganar niveles."
            : "Ese usuario no tiene XP todavia.",
        );
        return;
      }
      await ephemeral(
        interaction,
        `<@${userId}> - Nivel ${result.level} (XP ${result.xp}/${result.xpNeeded}) - Posicion ${result.position} de ${result.total}.`,
      );
    },
  },
  {
    name: "top",
    builder: new SlashCommandBuilder()
      .setName("top")
      .setDescription("Top de niveles del servidor")
      .addIntegerOption((option) =>
        option
          .setName("cantidad")
          .setDescription("Cantidad de puestos (1-25, por defecto 10)")
          .setMinValue(1)
          .setMaxValue(25),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const limit = interaction.options.getInteger("cantidad") ?? 10;
      const rows = await xpService.leaderboard(interaction.guildId!, limit);
      if (rows.length === 0) {
        await ephemeral(interaction, "Todavia no hay datos de niveles.");
        return;
      }
      const lines = rows.map(
        (row) =>
          `${row.position}. <@${row.userId}> - nivel ${row.level} (${row.xp} XP)`,
      );
      await ephemeral(interaction, `Top de niveles:\\n${lines.join("\\n")}`);
    },
  },
  {
    name: "encuesta",
    builder: new SlashCommandBuilder()
      .setName("encuesta")
      .setDescription("Crea una encuesta con opciones (admin)")
      .setDefaultMemberPermissions(0n)
      .addChannelOption((option) =>
        option
          .setName("canal")
          .setDescription("Canal donde se publica")
          .setRequired(true),
      )
      .addStringOption((option) =>
        option
          .setName("pregunta")
          .setDescription("La pregunta de la encuesta")
          .setRequired(true)
          .setMaxLength(200),
      )
      .addStringOption((option) =>
        option
          .setName("opcion1")
          .setDescription("Opcion 1")
          .setRequired(true)
          .setMaxLength(80),
      )
      .addStringOption((option) =>
        option
          .setName("opcion2")
          .setDescription("Opcion 2")
          .setRequired(true)
          .setMaxLength(80),
      )
      .addStringOption((option) =>
        option
          .setName("opcion3")
          .setDescription("Opcion 3 (opcional)")
          .setMaxLength(80),
      )
      .addStringOption((option) =>
        option
          .setName("opcion4")
          .setDescription("Opcion 4 (opcional)")
          .setMaxLength(80),
      )
                .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion: 30m, 2h, 1d, 1h30m (por defecto 24h)")
              .setMaxLength(32),
          ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const member = interaction.member as GuildMember;
      if (!(await isGuildAdmin(member))) {
        await ephemeral(interaction, "Solo el owner o un admin puede usar esto.");
        return;
      }
      const channel = interaction.options.getChannel("canal", true);
      const question = interaction.options.getString("pregunta", true);
      const options = [
        interaction.options.getString("opcion1", true),
        interaction.options.getString("opcion2", true),
        interaction.options.getString("opcion3"),
        interaction.options.getString("opcion4"),
      ].filter((value): value is string => Boolean(value?.trim()));
      const rawDuration = interaction.options.getString("duracion") ?? "24h";
      const minutes = parseDurationMinutes(rawDuration);
      if (!minutes) {
        await ephemeral(
          interaction,
          "Duracion invalida. Usa formato como 10m, 2h, 1d.",
        );
        return;
      }
      const result = await pollService.create(interaction.guild!, {
        channelId: channel.id,
        question,
        options,
        durationMinutes: minutes,
        createdById: member.id,
      });
      await ephemeral(
        interaction,
        result.ok ? "Encuesta publicada." : (result.error ?? "No se pudo crear."),
      );
    },
  },
  {
    name: "tag",
    builder: new SlashCommandBuilder()
      .setName("tag")
      .setDescription("Tags del servidor (comandos personalizados)")
      .addSubcommand((sub) =>
        sub
          .setName("ver")
          .setDescription("Muestra un tag")
          .addStringOption((option) =>
            option
              .setName("nombre")
              .setDescription("Nombre del tag")
              .setRequired(true)
              .setMaxLength(32),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("crear")
          .setDescription("Crea un tag (admin)")
          .addStringOption((option) =>
            option
              .setName("nombre")
              .setDescription("Nombre del tag")
              .setRequired(true)
              .setMaxLength(32),
          )
          .addStringOption((option) =>
            option
              .setName("contenido")
              .setDescription("Contenido del tag")
              .setRequired(true)
              .setMaxLength(2000),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("editar")
          .setDescription("Edita un tag (admin)")
          .addStringOption((option) =>
            option
              .setName("nombre")
              .setDescription("Nombre del tag")
              .setRequired(true)
              .setMaxLength(32),
          )
          .addStringOption((option) =>
            option
              .setName("contenido")
              .setDescription("Nuevo contenido")
              .setRequired(true)
              .setMaxLength(2000),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("borrar")
          .setDescription("Borra un tag (admin)")
          .addStringOption((option) =>
            option
              .setName("nombre")
              .setDescription("Nombre del tag")
              .setRequired(true)
              .setMaxLength(32),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("listar").setDescription("Lista los tags del servidor"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const member = interaction.member as GuildMember;
      const guildId = interaction.guildId!;
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === "ver") {
        const name = interaction.options.getString("nombre", true);
        const result = await tagService.get(guildId, name);
        await ephemeral(
          interaction,
          result.ok ? (result.content ?? "") : (result.error ?? "Error"),
        );
        return;
      }
      if (subcommand === "listar") {
        const tags = await tagService.list(guildId);
        if (tags.length === 0) {
          await ephemeral(interaction, "No hay tags todavia.");
          return;
        }
        const lines = tags.map(
          (tag) => `\`${tag.name}\` - ${tag.usageCount} usos`,
        );
        await ephemeral(interaction, `Tags: ${lines.join(", ")}`);
        return;
      }
      const name = interaction.options.getString("nombre", true);
      const content = interaction.options.getString("contenido", true);
      const result =
        subcommand === "crear"
          ? await tagService.create(guildId, member, name, content)
          : subcommand === "editar"
            ? await tagService.update(guildId, member, name, content)
            : await tagService.remove(guildId, member, name);
      await ephemeral(
        interaction,
        result.ok
          ? "Listo."
          : (result.error ?? "No se pudo completar la operacion."),
      );
    },
  },
  {
    name: "apelar",
    builder: new SlashCommandBuilder()
      .setName("apelar")
      .setDescription("Apela una sancion del servidor (se abre un ticket interno)")
      .addStringOption((option) =>
        option
          .setName("sancion")
          .setDescription("Que tipo de sancion queres apelar")
          .setRequired(true)
          .addChoices(
            { name: "Advertencia", value: "WARN" },
            { name: "Silencio", value: "MUTE" },
            { name: "Expulsion", value: "KICK" },
            { name: "Ban", value: "BAN" },
          ),
      )
      .addStringOption((option) =>
        option
          .setName("razon")
          .setDescription("Por que queres apelar?")
          .setRequired(true)
          .setMaxLength(1500),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const member = interaction.member as GuildMember;
      const guildId = interaction.guildId!;
      const userId = member.id;
      const sanctionType = interaction.options.getString("sancion", true);
      const reason = interaction.options.getString("razon", true);

      const hasRecord = await hasSanctionRecord(guildId, userId, sanctionType);
      if (!hasRecord && sanctionType !== "BAN") {
        await ephemeral(
          interaction,
          "No encontre una sancion de ese tipo para tu usuario. Si es un ban, usa el mismo comando y el staff revisara el caso.",
        );
        return;
      }
      if (await appealService.hasPending(guildId, userId)) {
        await ephemeral(
          interaction,
          "Ya tenes una apelacion pendiente. Espera la decision del staff.",
        );
        return;
      }
      await interaction.deferReply({ flags: "Ephemeral" });
      const result = await appealService.openAppeal(
        interaction.guild!,
        member,
        sanctionType as "WARN" | "BAN" | "MUTE",
        null,
        reason,
      );
      await interaction.editReply({
        content: result.ok
          ? `${result.message} Revisa tu ticket.`
          : (result.message ?? "No se pudo registrar la apelacion."),
      });
    },
  },
];

async function hasSanctionRecord(
  guildId: string,
  userId: string,
  sanctionType: string,
): Promise<boolean> {
  if (sanctionType === "KICK") {
    return false;
  }
  const count = await prisma.warn.count({
    where: {
      guildId,
      userId,
      ...(sanctionType === "MUTE" ? {} : { revokedAt: null }),
    },
  });
  return count > 0;
}
