import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { prisma } from "@central-dev/db";
import { GAME_IDS, type GameId } from "@central-dev/shared";
import { economyService, shopService } from "../services.js";
import { isGuildAdmin } from "../util/admin.js";

function currencyName(currency: "COINS" | "GEMS"): string {
  return currency === "GEMS" ? "gemas" : "monedas";
}

function userMention(userId: string): string {
  return `<@${userId}>`;
}

export const economiaAdminCommands = [
  {
    name: "economia-admin",
    builder: new SlashCommandBuilder()
      .setName("economia-admin")
      .setDescription("Herramientas de administracion de la economia")
      .setDefaultMemberPermissions(0n)
      .addSubcommand((sub) =>
        sub
          .setName("grant")
          .setDescription("Da monedas o gemas a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario que recibe")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("monto")
              .setDescription("Cantidad a dar")
              .setMinValue(1)
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("moneda")
              .setDescription("Moneda (monedas por defecto)")
              .addChoices(
                { name: "Monedas", value: "COINS" },
                { name: "Gemas", value: "GEMS" },
              ),
          )
          .addStringOption((option) =>
            option
              .setName("razon")
              .setDescription("Motivo del ajuste"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("revoke")
          .setDescription("Quita monedas o gemas a un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario al que se quita")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("monto")
              .setDescription("Cantidad a quitar")
              .setMinValue(1)
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("moneda")
              .setDescription("Moneda (monedas por defecto)")
              .addChoices(
                { name: "Monedas", value: "COINS" },
                { name: "Gemas", value: "GEMS" },
              ),
          )
          .addStringOption((option) =>
            option
              .setName("razon")
              .setDescription("Motivo del ajuste"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("adjust")
          .setDescription("Ajusta el balance con monto con signo")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a ajustar")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("monto")
              .setDescription("Positivo para dar, negativo para quitar")
              .setRequired(true),
          )
          .addStringOption((option) =>
            option
              .setName("moneda")
              .setDescription("Moneda (monedas por defecto)")
              .addChoices(
                { name: "Monedas", value: "COINS" },
                { name: "Gemas", value: "GEMS" },
              ),
          )
          .addStringOption((option) =>
            option
              .setName("razon")
              .setDescription("Motivo del ajuste"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("reset")
          .setDescription("Resetea saldo, inventario y rachas de un usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Usuario a resetear")
              .setRequired(true),
          ),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("item")
          .setDescription("Da o quita items del inventario")
          .addSubcommand((sub) =>
            sub
              .setName("give")
              .setDescription("Da un item a un usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario que recibe")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("item")
                  .setDescription("Nombre del item")
                  .setRequired(true),
              )
              .addIntegerOption((option) =>
                option
                  .setName("cantidad")
                  .setDescription("Cantidad (1 por defecto)"),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("take")
              .setDescription("Quita un item a un usuario")
              .addUserOption((option) =>
                option
                  .setName("usuario")
                  .setDescription("Usuario al que se quita")
                  .setRequired(true),
              )
              .addStringOption((option) =>
                option
                  .setName("item")
                  .setDescription("Nombre del item")
                  .setRequired(true),
              )
              .addIntegerOption((option) =>
                option
                  .setName("cantidad")
                  .setDescription("Cantidad (1 por defecto)"),
              ),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("game")
          .setDescription("Activa o configura un minijuego")
          .addStringOption((option) =>
            option
              .setName("juego")
              .setDescription("Juego a configurar")
              .setRequired(true)
              .addChoices(
                ...GAME_IDS.map((game) => ({
                  name: game,
                  value: game,
                })),
              ),
          )
          .addBooleanOption((option) =>
            option.setName("activado").setDescription("Activado o desactivado"),
          )
          .addIntegerOption((option) =>
            option
              .setName("min")
              .setDescription("Apuesta minima")
              .setMinValue(1),
          )
          .addIntegerOption((option) =>
            option
              .setName("max")
              .setDescription("Apuesta maxima")
              .setMinValue(1),
          )
          .addIntegerOption((option) =>
            option
              .setName("edge")
              .setDescription("Ventaja de la casa en porcentaje (0-25)")
              .setMinValue(0)
              .setMaxValue(25),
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
          content: "Solo el owner o un admin puede usar esta herramienta.",
          flags: "Ephemeral",
        });
        return;
      }
      const guildId = interaction.guildId!;
      const subcommand = interaction.options.getSubcommand();

      try {
        if (subcommand === "grant" || subcommand === "revoke") {
          const target = interaction.options.getUser("usuario", true);
          const amount = interaction.options.getInteger("monto", true);
          const currency = (interaction.options.getString("moneda") ??
            "COINS") as "COINS" | "GEMS";
          const reason = interaction.options.getString("razon") ?? undefined;
          await interaction.deferReply({ flags: "Ephemeral" });
          const sign = subcommand === "grant" ? 1 : -1;
          const result = await economyService.adjustBalance(guildId, target.id, {
            currency,
            amount: amount * sign,
            reason,
          });
          const verb = subcommand === "grant" ? "distes" : "quitaste";
          await interaction.editReply({
            content: `${verb} ${amount} ${currencyName(currency)} a ${userMention(
              target.id,
            )}. Balance actual: ${result.balance}.`,
          });
          return;
        }

        if (subcommand === "adjust") {
          const target = interaction.options.getUser("usuario", true);
          const amount = interaction.options.getInteger("monto", true);
          const currency = (interaction.options.getString("moneda") ??
            "COINS") as "COINS" | "GEMS";
          const reason = interaction.options.getString("razon") ?? undefined;
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await economyService.adjustBalance(guildId, target.id, {
            currency,
            amount,
            reason,
          });
          await interaction.editReply({
            content: `Ajustaste ${amount > 0 ? "+" : ""}${amount} ${currencyName(
              currency,
            )} a ${userMention(target.id)}. Balance actual: ${result.balance}.`,
          });
          return;
        }

        if (subcommand === "reset") {
          const target = interaction.options.getUser("usuario", true);
          await interaction.deferReply({ flags: "Ephemeral" });
          await economyService.resetUser(guildId, target.id);
          await interaction.editReply({
            content: `${userMention(target.id)} fue reseteado: saldo, inventario y rachas en cero.`,
          });
          return;
        }

        const group = interaction.options.getSubcommandGroup();
        if (group === "item") {
          const target = interaction.options.getUser("usuario", true);
          const itemName = interaction.options.getString("item", true).trim();
          const qty = interaction.options.getInteger("cantidad") ?? 1;
          const rows = await shopService.list(guildId);
          const match = rows.find(({ item }) =>
            item.name.toLowerCase() === itemName.toLowerCase(),
          );
          if (!match) {
            await interaction.reply({
              content: `No hay un item llamado "${itemName}". Mira /economia shop.`,
              flags: "Ephemeral",
            });
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          if (subcommand === "give") {
            const result = await shopService.grantItem(
              guildId,
              target.id,
              match.item.id,
              qty,
            );
            await interaction.editReply({ content: result.message });
            return;
          }
          const result = await shopService.takeItem(
            guildId,
            target.id,
            match.item.id,
            qty,
          );
          await interaction.editReply({ content: result.message });
          return;
        }

        if (subcommand === "game") {
          const game = interaction.options.getString("juego", true) as GameId;
          const patch: {
            enabled?: boolean;
            minBet?: number;
            maxBet?: number;
            houseEdgePercent?: number;
          } = {};
          const enabled = interaction.options.getBoolean("activado");
          const min = interaction.options.getInteger("min");
          const max = interaction.options.getInteger("max");
          const edge = interaction.options.getInteger("edge");
          if (enabled !== null) patch.enabled = enabled;
          if (min !== null) patch.minBet = min;
          if (max !== null) patch.maxBet = max;
          if (edge !== null) patch.houseEdgePercent = edge;
          await interaction.deferReply({ flags: "Ephemeral" });
          await economyService.setGameConfig(guildId, game, patch);
          const config = await economyService.getGameConfig(guildId, game);
          await interaction.editReply({
            content: `${game}: ${
              config.enabled ? "activado" : "desactivado"
            } | apuesta ${config.minBet}-${config.maxBet} | edge ${config.houseEdgePercent}%`,
          });
          return;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        if (interaction.deferred || interaction.replied) {
          await interaction
            .editReply({ content: message })
            .catch(() => undefined);
        } else {
          await interaction
            .reply({ content: message, flags: "Ephemeral" })
            .catch(() => undefined);
        }
      }
    },
  },
];
