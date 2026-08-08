import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import {
  giveawayService,
  dailyQuestService,
  achievementService,
} from "../services.js";
import { isGuildAdmin } from "../util/admin.js";
import type { GiveawayPrizeType } from "@central-dev/db";

function ephemeral(interaction: ChatInputCommandInteraction, content: string) {
  return interaction.reply({ content, flags: "Ephemeral" });
}

async function requireAdmin(
  interaction: ChatInputCommandInteraction,
): Promise<GuildMember | null> {
  if (!interaction.inGuild() || !interaction.member) {
    await ephemeral(interaction, "Este comando solo funciona en un servidor.");
    return null;
  }
  const member = interaction.member as GuildMember;
  if (!(await isGuildAdmin(member))) {
    await ephemeral(interaction, "Solo el owner o un admin puede usar esto.");
    return null;
  }
  return member;
}

function parseDuration(raw: string): number | null {
  const match = /^(\d+)(m|h|d)$/i.exec(raw.trim());
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const ms = unit === "m" ? value * 60_000 : unit === "h" ? value * 3_600_000 : value * 86_400_000;
  return ms >= 60_000 ? ms : null;
}

export const retentionCommands = [
  {
    name: "sorteo",
    builder: new SlashCommandBuilder()
      .setName("sorteo")
      .setDescription("Sorteos del servidor")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("crear")
          .setDescription("Crea un sorteo en un canal")
          .addChannelOption((option) =>
            option
              .setName("canal")
              .setDescription("Canal donde se publica")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("premio")
              .setDescription("Tipo de premio: monedas, gemas o rol")
              .setRequired(true)
              .addChoices(
                { name: "Monedas", value: "COINS" },
                { name: "Gemas", value: "GEMS" },
                { name: "Rol", value: "ROLE" },
              ),
          )
          .addStringOption((option) =>
            option
              .setName("duracion")
              .setDescription("Duracion: ej 1h, 6h, 1d (minimo 1m)")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("valor")
              .setDescription("Cantidad de monedas o gemas (para premio de monedas/gemas)"),
          )
          .addRoleOption((option) =>
            option.setName("rol").setDescription("Rol de premio (para premio de rol)"),
          )
          .addIntegerOption((option) =>
            option
              .setName("ganadores")
              .setDescription("Cantidad de ganadores (1 por defecto)")
              .setMinValue(1)
              .setMaxValue(25),
          )
          .addRoleOption((option) =>
            option
              .setName("rol-requerido")
              .setDescription("Rol necesario para participar (opcional)"),
          )
          .addIntegerOption((option) =>
            option
              .setName("nivel-minimo")
              .setDescription("Nivel minimo de XP para participar (opcional)")
              .setMinValue(1),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("listar").setDescription("Lista los sorteos del servidor"),
      )
      .addSubcommand((sub) =>
        sub
          .setName("cancelar")
          .setDescription("Cancela un sorteo activo")
          .addStringOption((option) =>
            option.setName("id").setDescription("ID del sorteo").setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("reroll")
          .setDescription("Vuelve a sortear un sorteo ya terminado")
          .addStringOption((option) =>
            option.setName("id").setDescription("ID del sorteo").setRequired(true),
          ),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      const member = await requireAdmin(interaction);
      if (!member) {
        return;
      }
      const guildId = interaction.guildId!;
      const subcommand = interaction.options.getSubcommand();
      try {
        if (subcommand === "crear") {
          const channel = interaction.options.getChannel("canal", true);
          const prizeType = interaction.options.getString("premio", true) as GiveawayPrizeType;
          const value = interaction.options.getInteger("valor");
          const role = interaction.options.getRole("rol");
          const rawDuration = interaction.options.getString("duracion", true);
          const winners = interaction.options.getInteger("ganadores") ?? 1;
          const durationMs = parseDuration(rawDuration);
          if (!durationMs) {
            await ephemeral(
              interaction,
              "Duracion invalida. Usa formato como 1h, 6h, 1d (minimo 1m).",
            );
            return;
          }
          const requiredRole = interaction.options.getRole("rol-requerido");
          const minLevel = interaction.options.getInteger("nivel-minimo");
          const result = await giveawayService.create(guildId, {
            channelId: channel.id,
            prizeType,
            prizeValue: prizeType === "ROLE" ? undefined : (value ?? undefined),
            prizeRoleId: prizeType === "ROLE" ? (role?.id ?? undefined) : undefined,
            winners,
            durationMs,
            requiredRoleId: requiredRole?.id ?? undefined,
            minLevel: minLevel ?? undefined,
          });
          if (!result.ok) {
            await ephemeral(interaction, result.error ?? "No se pudo crear el sorteo.");
            return;
          }
          await ephemeral(interaction, "Sorteo creado y publicado.");
          return;
        }
        if (subcommand === "listar") {
          const giveaways = await giveawayService.list(guildId);
          const lines = giveaways
            .slice(0, 10)
            .map(
              (entry) =>
                `\`${entry.id}\` - ${entry.prizeType} - ${entry.status} - ${
                  entry.entries.length
                } participantes`,
            );
          await ephemeral(
            interaction,
            lines.length > 0 ? lines.join("\n") : "No hay sorteos registrados.",
          );
          return;
        }
        if (subcommand === "cancelar") {
          const id = interaction.options.getString("id", true);
          const result = await giveawayService.cancel(guildId, id);
          await ephemeral(
            interaction,
            result.ok ? "Sorteo cancelado." : (result.error ?? "Error"),
          );
          return;
        }
        const id = interaction.options.getString("id", true);
        const result = await giveawayService.reroll(guildId, id);
        if (!result.ok) {
          await ephemeral(interaction, result.error ?? "No se pudo hacer el reroll.");
          return;
        }
        await ephemeral(
          interaction,
          `Reroll hecho. Ganadores: ${result.winners?.map((w) => `<@${w}>`).join(", ") || "nadie"}.`,
        );
      } catch (err) {
        await ephemeral(
          interaction,
          err instanceof Error ? err.message : "Error desconocido",
        );
      }
    },
  },
  {
    name: "misiones",
    builder: new SlashCommandBuilder()
      .setName("misiones")
      .setDescription("Misiones diarias con recompensas"),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const guildId = interaction.guildId!;
      const userId = interaction.member.user.id;
      const quests = await dailyQuestService.listWithProgress(guildId, userId);
      if (quests.length === 0) {
        await ephemeral(interaction, "Hoy no hay misiones disponibles.");
        return;
      }
      const lines = quests.map((quest) => {
        const done = quest.progress >= quest.target;
        const progress = `${quest.progress}/${quest.target}`;
        const reward = `+${quest.rewardCoins} monedas${
          quest.rewardGems > 0 ? `, +${quest.rewardGems} gemas` : ""
        }`;
        const state = quest.claimed ? "reclamada" : done ? "completa" : "pendiente";
        return `${quest.type}: ${progress} (${reward}) - ${state}`;
      });
      await ephemeral(interaction, `Misiones de hoy:\n${lines.join("\n")}`);
    },
  },
  {
    name: "reclamar-mision",
    builder: new SlashCommandBuilder()
      .setName("reclamar-mision")
      .setDescription("Reclama la recompensa de una mision completada")
      .addStringOption((option) =>
        option
          .setName("mision")
          .setDescription("Tipo de mision a reclamar")
          .setRequired(true)
          .addChoices(
            { name: "Mensajes", value: "MESSAGES" },
            { name: "Partidas jugadas", value: "GAMES_PLAYED" },
            { name: "Partidas ganadas", value: "GAMES_WON" },
            { name: "Daily", value: "DAILY_CLAIM" },
            { name: "Trabajo", value: "WORK" },
          ),
      ),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const guildId = interaction.guildId!;
      const userId = interaction.member.user.id;
      const type = interaction.options.getString("mision", true);
      const quests = await dailyQuestService.listWithProgress(guildId, userId);
      const quest = quests.find((entry) => entry.type === type);
      if (!quest) {
        await ephemeral(interaction, "No hay una mision de ese tipo hoy.");
        return;
      }
      const result = await dailyQuestService.claim(guildId, userId, quest.id);
      await ephemeral(interaction, result.message);
    },
  },
  {
    name: "logros",
    builder: new SlashCommandBuilder()
      .setName("logros")
      .setDescription("Mira tus logros e insignias"),
    async execute(interaction: ChatInputCommandInteraction) {
      if (!interaction.inGuild() || !interaction.member) {
        return;
      }
      const guildId = interaction.guildId!;
      const userId = interaction.member.user.id;
      const profile = await achievementService.profile(guildId, userId);
      const unlocked = profile.achievements.filter((entry) => entry.unlocked);
      const locked = profile.achievements.filter((entry) => !entry.unlocked);
      const lines = [
        `Logros: ${profile.unlocked}/${profile.total}`,
        "",
        ...unlocked.map((entry) => `${entry.emoji ?? ""} ${entry.name} - ${entry.description ?? ""}`),
        "",
        "Pendientes:",
        ...locked.map((entry) => `${entry.emoji ?? ""} ${entry.name}`),
      ];
      await ephemeral(interaction, lines.join("\n"));
    },
  },
];
