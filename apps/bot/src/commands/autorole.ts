import {
  ChannelType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Guild,
  type GuildMember,
  type TextChannel,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { EMBED_COLOR } from "@central-dev/shared";
import { reactionRoleService } from "../services.js";
import { isGuildAdmin } from "../util/admin.js";

async function handleReaction(
  guild: Guild,
  interaction: ChatInputCommandInteraction,
  subcommand: string,
): Promise<void> {
  if (subcommand === "create") {
    const channel = interaction.options.getChannel(
      "canal",
      true,
    ) as TextChannel;
    const title = interaction.options.getString("titulo") ?? "Elige tu rol";
    await interaction.deferReply({ flags: "Ephemeral" });
    const message = await channel.send({
      embeds: [
        {
          color: EMBED_COLOR,
          title,
          description: "Reacciona con un emoji para obtener tu rol.",
        },
      ],
    });
    await prisma.reactionRoleMessage.create({
      data: {
        guildId: guild.id,
        channelId: channel.id,
        messageId: message.id,
        embedTitle: title,
      },
    });
    await interaction.editReply({
      content: `Mensaje de reaction roles publicado: \\\`${message.id}\\\`. Usa /autorole reaction add para agregar emojis.`,
    });
    return;
  }

  if (subcommand === "add") {
    const messageId = interaction.options.getString("mensaje", true);
    const emoji = interaction.options.getString("emoji", true);
    const role = interaction.options.getRole("rol", true);
    await interaction.deferReply({ flags: "Ephemeral" });
    const result = await reactionRoleService.addEntry(
      messageId,
      emoji,
      role.id,
    );
    await interaction.editReply({ content: result.message });
    return;
  }

  if (subcommand === "remove") {
    const messageId = interaction.options.getString("mensaje", true);
    const emoji = interaction.options.getString("emoji", true);
    await interaction.deferReply({ flags: "Ephemeral" });
    const result = await reactionRoleService.removeEntry(messageId, emoji);
    await interaction.editReply({ content: result.message });
  }
}

export const autoroleCommands = [
  {
    name: "autorole",
    builder: new SlashCommandBuilder()
      .setName("autorole")
      .setDescription("Configuracion de autoroles")
      .addSubcommand((sub) =>
        sub
          .setName("join")
          .setDescription(
            "Configura el rol de bienvenida (sin rol lo desactiva)",
          )
          .addRoleOption((option) =>
            option
              .setName("rol")
              .setDescription("Rol que se asigna al entrar"),
          ),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("reaction")
          .setDescription("Reaction roles: mensaje + emoji = rol")
          .addSubcommand((sub) =>
            sub
              .setName("create")
              .setDescription("Crea el mensaje de reaction roles")
              .addChannelOption((option) =>
                option
                  .setName("canal")
                  .setDescription("Canal donde publicar")
                  .addChannelTypes(ChannelType.GuildText)
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("titulo")
                  .setDescription("Titulo del embed")
                  .setRequired(false),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("add")
              .setDescription("Agrega una entrada emoji -> rol")
              .addStringOption((option) =>
                option
                  .setName("mensaje")
                  .setDescription("ID del mensaje de reaction roles")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("emoji")
                  .setDescription("Emoji (unicode o <:nombre:id>)")
                  .setRequired(true),
              )
              .addRoleOption((option) =>
                option
                  .setName("rol")
                  .setDescription("Rol a asignar")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("remove")
              .setDescription("Quita una entrada emoji -> rol")
              .addStringOption((option) =>
                option
                  .setName("mensaje")
                  .setDescription("ID del mensaje de reaction roles")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("emoji")
                  .setDescription("Emoji (unicode o <:nombre:id>)")
                  .setRequired(true),
              ),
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
      if (!(await isGuildAdmin(member))) {
        await interaction.reply({
          content: "No tienes permisos para configurar autoroles.",
          flags: "Ephemeral",
        });
        return;
      }

      const guild = interaction.guild!;
      const group = interaction.options.getSubcommandGroup();

      if (group === "reaction") {
        await handleReaction(guild, interaction, interaction.options.getSubcommand());
        return;
      }

      if (interaction.options.getSubcommand() === "join") {
        const role = interaction.options.getRole("rol");
        if (!role) {
          await prisma.guildJoinRole.upsert({
            where: { guildId: guild.id },
            update: { enabled: false },
            create: { guildId: guild.id, roleId: "0", enabled: false },
          });
          await interaction.reply({
            content: "Rol de bienvenida desactivado.",
            flags: "Ephemeral",
          });
          return;
        }
        await prisma.guildJoinRole.upsert({
          where: { guildId: guild.id },
          update: { roleId: role.id, enabled: true },
          create: { guildId: guild.id, roleId: role.id, enabled: true },
        });
        await interaction.reply({
          content: `Rol de bienvenida configurado: <@&${role.id}>.`,
          flags: "Ephemeral",
        });
      }
    },
  },
];
