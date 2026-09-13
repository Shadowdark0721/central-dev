import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { EMBED_COLOR } from "@central-dev/shared";

const QUEST_LABELS: Record<string, string> = {
  MESSAGES: "Enviar mensajes",
  GAMES_PLAYED: "Jugar minijuegos",
  GAMES_WON: "Ganar minijuegos",
  DAILY_CLAIM: "Reclamar lo diario",
  WORK: "Trabajar",
};
import {
  achievementService,
  dailyQuestService,
  economyService,
  xpService,
} from "../services.js";

const BAR_SIZE = 12;
const FILLED = "█";
const EMPTY = "░";

function bar(current: number, target: number): string {
  if (target <= 0) return EMPTY.repeat(BAR_SIZE);
  const ratio = Math.max(0, Math.min(1, current / target));
  const filled = Math.round(ratio * BAR_SIZE);
  return `${FILLED.repeat(filled)}${EMPTY.repeat(BAR_SIZE - filled)}`;
}

function questLabel(type: string): string {
  return QUEST_LABELS[type] ?? type.toLowerCase().replace(/_/g, " ");
}

function number(value: number): string {
  return value.toLocaleString("es-AR");
}

export const perfilCommands = [
  {
    name: "perfil",
    builder: new SlashCommandBuilder()
      .setName("perfil")
      .setDescription(
        "Tarjeta de progreso: nivel, monedas, racha, misiones de hoy y logros",
      )
      .addUserOption((option) =>
        option
          .setName("usuario")
          .setDescription("Consulta el perfil de otra persona (se muestra publico)"),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        await interaction.reply({
          content: "Este comando solo funciona dentro de un servidor.",
          flags: "Ephemeral",
        });
        return;
      }
      const guildId = interaction.guildId!;
      const member = interaction.member as GuildMember;
      const target = interaction.options.getUser("usuario");
      const targetUser = target ?? member.user;
      const isSelf = targetUser.id === member.id;

      if (isSelf) {
        await interaction.deferReply({ flags: "Ephemeral" });
      } else {
        await interaction.deferReply();
      }

      const [progress, economy, quests, achievements] = await Promise.all([
        xpService.progress(guildId, targetUser.id).catch(() => null),
        economyService.ensureUser(guildId, targetUser.id).catch(() => null),
        dailyQuestService.listWithProgress(guildId, targetUser.id).catch(() => []),
        achievementService.profile(guildId, targetUser.id).catch(() => null),
      ]);

      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setThumbnail(targetUser.displayAvatarURL({ size: 128 }))
        .setTitle(`Perfil de ${member.guild.members.cache.get(targetUser.id)?.displayName ?? targetUser.username}`);

      if (progress && progress.enabled) {
        embed.addFields({
          name: "Nivel y XP",
          value: `${bar(progress.xp, progress.xpNeeded)} **${progress.level}**\n${number(progress.xp)}/${number(progress.xpNeeded)} XP · ranking #${progress.position} de ${progress.total}`,
          inline: false,
        });
      } else if (progress) {
        embed.addFields({
          name: "Nivel y XP",
          value: "El sistema de niveles esta desactivado en este servidor.",
          inline: false,
        });
      }

      if (economy) {
        embed.addFields({
          name: "Cartera",
          value: `${number(economy.wallet)} monedas · ${number(economy.gems)} gemas`,
          inline: true,
        });
      }

      if (progress) {
        embed.addFields({
          name: "Actividad",
          value: `Racha actual ${progress.currentStreak} dias · record ${progress.longestStreak} · ${number(progress.totalMessages)} mensajes`,
          inline: true,
        });
      }

      if (quests.length > 0) {
        const done = quests.filter((quest) => quest.claimed).length;
        const pending = quests
          .filter((quest) => !quest.claimed)
          .slice(0, 3)
          .map(
            (quest) =>
              `${questLabel(quest.type)}: ${quest.progress}/${quest.target}`,
          );
        embed.addFields({
          name: `Misiones de hoy (${done}/${quests.length})`,
          value:
            pending.length > 0
              ? pending.join("\n")
              : "Todas completadas. Reclama antes de que cambie el dia.",
          inline: false,
        });
      }

      if (achievements) {
        const unlocked = achievements.achievements
          .filter((item) => item.unlocked)
          .slice(-3)
          .map((item) => item.name);
        embed.addFields({
          name: `Logros (${achievements.unlocked}/${achievements.total})`,
          value:
            unlocked.length > 0
              ? unlocked.join(" · ")
              : "Todavia no desbloqueo ninguno.",
          inline: false,
        });
      }

      embed.setFooter({
        text: isSelf
          ? "Pide el perfil de otra persona para que se publique en el canal"
          : "Perfil publico de la comunidad",
      });

      await interaction.editReply({ embeds: [embed] });
    },
  },
];
