import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type User,
} from "discord.js";
import {
  EMBED_COLOR,
  RARITY_COLORS,
  type Rarity,
} from "@central-dev/shared";
import {
  businessService,
  dailyService,
  economyService,
  leaderboardService,
  shopService,
  workService,
} from "../services.js";
import { isGuildAdmin } from "../util/admin.js";
import { EconomyError } from "../modules/economy/EconomyService.js";

function memberOrSelf(
  interaction: ChatInputCommandInteraction,
  member: GuildMember,
): User {
  const target = interaction.options.getUser("usuario");
  return target ?? member.user;
}

export const economiaCommands = [
  {
    name: "economia",
    builder: new SlashCommandBuilder()
      .setName("economia")
      .setDescription("Sistema de economia del servidor")
      .addSubcommand((sub) =>
        sub
          .setName("balance")
          .setDescription("Ve el balance de un usuario o el tuyo")
          .addUserOption((option) =>
            option.setName("usuario").setDescription("Usuario a consultar"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("pay")
          .setDescription("Transfiere monedas a otro usuario")
          .addUserOption((option) =>
            option
              .setName("usuario")
              .setDescription("Destinatario")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option
              .setName("monto")
              .setDescription("Cantidad de monedas")
              .setMinValue(1)
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("daily").setDescription("Reclama tu recompensa diaria"),
      )
      .addSubcommand((sub) =>
        sub.setName("work").setDescription("Trabaja y gana monedas"),
      )
      .addSubcommand((sub) =>
        sub.setName("jobs").setDescription("Lista los trabajos disponibles"),
      )
      .addSubcommand((sub) =>
        sub
          .setName("leaderboard")
          .setDescription("Top de usuarios por monedas o gemas")
          .addStringOption((option) =>
            option
              .setName("criterio")
              .setDescription("Criterio del ranking")
              .addChoices(
                { name: "Wallet", value: "wallet" },
                { name: "Gemas", value: "gems" },
                { name: "Patrimonio", value: "netWorth" },
              ),
          )
          .addStringOption((option) =>
            option
              .setName("periodo")
              .setDescription("Solo usuarios con actividad en ese periodo")
              .addChoices(
                { name: "Ultima semana", value: "WEEKLY" },
                { name: "Ultimo mes", value: "MONTHLY" },
              ),
          )
          .addIntegerOption((option) =>
            option
              .setName("cantidad")
              .setDescription("Cantidad de puestos (1-25, por defecto 10)")
              .setMinValue(1)
              .setMaxValue(25),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("stats").setDescription("Resumen de tu actividad economica"),
      )
      .addSubcommand((sub) =>
        sub
          .setName("shop")
          .setDescription("Mira el catalogo del shop")
          .addIntegerOption((option) =>
            option.setName("pagina").setDescription("Pagina del catalogo"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("inventory")
          .setDescription("Ve tu inventario")
          .addUserOption((option) =>
            option.setName("usuario").setDescription("Usuario a consultar"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("buy")
          .setDescription("Compra un item del shop")
          .addStringOption((option) =>
            option
              .setName("item")
              .setDescription("Nombre del item")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option.setName("cantidad").setDescription("Cantidad a comprar"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("sell")
          .setDescription("Vende un item de tu inventario")
          .addStringOption((option) =>
            option
              .setName("item")
              .setDescription("Nombre del item")
              .setRequired(true),
          )
          .addIntegerOption((option) =>
            option.setName("cantidad").setDescription("Cantidad a vender"),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("use")
          .setDescription("Usa un item de tu inventario")
          .addStringOption((option) =>
            option
              .setName("item")
              .setDescription("Nombre del item")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("setup").setDescription("Siembra los datos por defecto de la economia (admin)"),
      )
      .addSubcommandGroup((group) =>
        group
          .setName("businesses")
          .setDescription("Tus negocios pasivos: generan monedas con el tiempo")
          .addSubcommand((sub) =>
            sub.setName("list").setDescription("Tus negocios y las ganancias pendientes"),
          )
          .addSubcommand((sub) =>
            sub
              .setName("buy")
              .setDescription("Compra un negocio")
              .addStringOption((option) =>
                option
                  .setName("negocio")
                  .setDescription("Nombre del negocio")
                  .setRequired(true),
              ),
          )
          .addSubcommand((sub) =>
            sub
              .setName("upgrade")
              .setDescription("Mejora un negocio al siguiente nivel")
              .addStringOption((option) =>
                option
                  .setName("negocio")
                  .setDescription("Nombre del negocio")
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
      const subcommand = interaction.options.getSubcommand();
      const guildId = interaction.guildId!;

      try {
        if (subcommand === "balance") {
          const target = memberOrSelf(interaction, member);
          const { config, user, netWorth } = await economyService.getProfile(
            guildId,
            target.id,
          );
          const name =
            target.id === member.id
              ? member.displayName
              : (await interaction.guild!.members
                  .fetch(target.id)
                  .catch(() => null))?.displayName ?? target.username;
          const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle(`Economia de ${name}`)
            .addFields(
              { name: "Wallet", value: `${user.wallet} ${config.currencyName}`, inline: true },
              { name: "Banco", value: `${user.bank} ${config.currencyName}`, inline: true },
              { name: "Gemas", value: `${user.gems} ${config.gemName}`, inline: true },
              { name: "Patrimonio neto", value: String(netWorth), inline: true },
              { name: "Nivel", value: String(user.level), inline: true },
              { name: "Racha diaria", value: String(user.dailyStreak), inline: true },
            );
          await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
          return;
        }

        if (subcommand === "pay") {
          const target = interaction.options.getUser("usuario", true);
          const amount = interaction.options.getInteger("monto", true);
          if (target.id === member.id) {
            await interaction.reply({
              content: "No podes transferirte plata a vos mismo.",
              flags: "Ephemeral",
            });
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await economyService.transfer(
            member.id,
            target.id,
            guildId,
            amount,
          );
          const config = await economyService.getConfig(guildId);
          await interaction.editReply({
            content: `Transferiste ${amount} ${config.currencyName} a <@${target.id}>. Impuesto aplicado: ${result.tax}. Tu saldo: ${result.senderBalance}.`,
          });
          return;
        }

        if (subcommand === "daily") {
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await dailyService.claim(guildId, member.id);
          await interaction.editReply({ content: result.message });
          return;
        }

        if (subcommand === "work") {
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await workService.work(guildId, member.id);
          await interaction.editReply({ content: result.message });
          return;
        }

        if (subcommand === "jobs") {
          const jobs = await workService.listJobs(guildId, member.id);
          const config = await economyService.getConfig(guildId);
          const lines =
            jobs.length === 0
              ? "Sin trabajos configurados."
              : jobs
                  .map(
                    (job) =>
                      `${job.name}: ${job.minPay}-${job.maxPay} ${config.currencyName} (nivel ${job.minLevel})`,
                  )
                  .join("\n");
          const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle("Trabajos disponibles")
            .setDescription(lines);
          await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
          return;
        }

        if (subcommand === "leaderboard") {
          const by = interaction.options.getString("criterio") ?? "wallet";
          const period = interaction.options.getString("periodo");
          const limit = interaction.options.getInteger("cantidad") ?? 10;
          await interaction.deferReply({ flags: "Ephemeral" });
          const entries =
            period === "WEEKLY" || period === "MONTHLY"
              ? await leaderboardService.top(
                  guildId,
                  period,
                  by as "wallet" | "gems" | "netWorth",
                  limit,
                )
              : await economyService.getLeaderboard(
                  guildId,
                  by as "wallet" | "gems" | "netWorth",
                  limit,
                );
          const config = await economyService.getConfig(guildId);
          const label =
            by === "gems" ? config.gemName : by === "netWorth" ? "patrimonio" : config.currencyName;
          const lines =
            entries.length === 0
              ? "Sin jugadores con saldo todavia."
              : entries
                  .map((entry, index) => `${index + 1}. <@${entry.userId}> - ${entry.total} ${label}`)
                  .join("\n");
          const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle(`Ranking por ${label}`)
            .setDescription(lines);
          await interaction.editReply({ embeds: [embed] });
          return;
        }

        if (subcommand === "stats") {
          const { user } = await economyService.getProfile(guildId, member.id);
          const transactions = await economyService.getTransactions(guildId, member.id, 10);
          const recent =
            transactions.length === 0
              ? "Sin movimientos todavia."
              : transactions
                  .map(
                    (tx) =>
                      `${tx.amount > 0 ? "+" : ""}${tx.amount} (${tx.type})`,
                  )
                  .join(", ");
          const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle("Estadisticas de economia")
            .addFields(
              { name: "Total ganado", value: String(user.totalEarned), inline: true },
              { name: "Total gastado", value: String(user.totalSpent), inline: true },
              { name: "Total apostado", value: String(user.totalWagered), inline: true },
              { name: "Total ganado en juegos", value: String(user.totalWon), inline: true },
              { name: "Ultimos movimientos", value: recent },
            );
          await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
          return;
        }

        if (subcommand === "shop") {
          const page = Math.max(1, interaction.options.getInteger("pagina") ?? 1);
          const pageSize = 8;
          const config = await economyService.getConfig(guildId);
          const rows = await shopService.list(guildId);
          const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
          const slice = rows.slice((page - 1) * pageSize, page * pageSize);
          const lines =
            slice.length === 0
              ? "El shop esta vacio."
              : slice
                  .map(({ item, owned }) => {
                    const price = item.priceCoins > 0
                      ? `${item.priceCoins} ${config.currencyName}`
                      : `${item.priceGems} ${config.gemName}`;
                    const rarity = item.rarity as Rarity;
                    return `**${item.name}** (${rarity.toLowerCase()}) - ${price}${item.sellPrice > 0 ? ` / venta ${item.sellPrice}` : ""}${owned > 0 ? ` / tenes ${owned}` : ""}\n${item.description ?? ""}`;
                  })
                  .join("\n\n");
          const embed = new EmbedBuilder()
            .setColor(RARITY_COLORS.COMMON)
            .setTitle("Shop del servidor")
            .setDescription(lines)
            .setFooter({ text: `Pagina ${page}/${totalPages}` });
          await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
          return;
        }

        if (subcommand === "inventory") {
          const target = memberOrSelf(interaction, member);
          const rows = await shopService.getInventory(guildId, target.id);
          const lines =
            rows.length === 0
              ? "Inventario vacio."
              : rows
                  .map(
                    (row) =>
                      `${row.quantity}x ${row.name} (${row.rarity.toLowerCase()})${row.sellPrice > 0 ? ` - venta ${row.sellPrice}` : ""}`,
                  )
                  .join("\n");
          const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle(`Inventario de ${target.username}`)
            .setDescription(lines);
          await interaction.reply({ embeds: [embed], flags: "Ephemeral" });
          return;
        }

        if (subcommand === "buy" || subcommand === "sell" || subcommand === "use") {
          const itemName = interaction.options.getString("item", true).trim();
          const qty = interaction.options.getInteger("cantidad") ?? 1;
          await interaction.deferReply({ flags: "Ephemeral" });
          const rows = await shopService.list(guildId);
          const match = rows.find(({ item }) =>
            item.name.toLowerCase() === itemName.toLowerCase(),
          );
          if (!match) {
            await interaction.editReply({
              content: `No hay un item llamado "${itemName}". Mira /economia shop.`,
            });
            return;
          }
          let result: { ok: boolean; message: string };
          if (subcommand === "buy") {
            result = await shopService.buy(interaction.guild!, member, match.item.id, qty);
          } else if (subcommand === "sell") {
            result = await shopService.sell(guildId, member.id, match.item.id, qty);
          } else {
            result = await shopService.use(guildId, member.id, match.item.id);
          }
          await interaction.editReply({ content: result.message });
          return;
        }

        if (interaction.options.getSubcommandGroup() === "businesses") {
          const businessSub = interaction.options.getSubcommand();
          await interaction.deferReply({ flags: "Ephemeral" });
          if (businessSub === "list") {
            const config = await economyService.getConfig(guildId);
            const result = await businessService.list(guildId, member.id);
            const ownedLines =
              result.owned.length === 0
                ? "Todavia no tenes negocios. Compra uno con /economia businesses buy."
                : result.owned
                    .map(
                      (entry) =>
                        `**${entry.definition.name}** nivel ${entry.level}/${entry.definition.maxLevel} - ${entry.definition.basePayout * entry.level} ${config.currencyName}/ciclo`,
                    )
                    .join("\n");
            const catalogLines = result.definitions
              .map((definition) => {
                const state =
                  definition.owned && definition.owned.level > 0
                    ? `nivel ${definition.owned.level}`
                    : `comprar ${definition.baseCost}`;
                return `${definition.name} - ${definition.basePayout} ${config.currencyName}/ciclo (${state})`;
              })
              .join("\n");
            const embed = new EmbedBuilder()
              .setColor(EMBED_COLOR)
              .setTitle("Tus negocios")
              .setDescription(
                `${ownedLines}\n\n**Catalogo disponible**\n${catalogLines}`,
              );
            await interaction.editReply({ embeds: [embed] });
            return;
          }
          const name = interaction.options.getString("negocio", true).trim();
          const result = await businessService.list(guildId, member.id);
          if (businessSub === "buy") {
            const definition = result.definitions.find(
              (entry) => entry.name.toLowerCase() === name.toLowerCase(),
            );
            if (!definition) {
              await interaction.editReply({
                content: `No hay un negocio llamado "${name}". Mira /economia businesses list.`,
              });
              return;
            }
            const message = await businessService.buy(
              guildId,
              member.id,
              definition.id,
            );
            await interaction.editReply({ content: message });
            return;
          }
          if (businessSub === "upgrade") {
            const owned = result.owned.find(
              (entry) =>
                entry.definition.name.toLowerCase() === name.toLowerCase(),
            );
            if (!owned) {
              await interaction.editReply({
                content: `No tenes un negocio llamado "${name}".`,
              });
              return;
            }
            const message = await businessService.upgrade(
              guildId,
              member.id,
              owned.definitionId,
            );
            await interaction.editReply({ content: message });
            return;
          }
          return;
        }

        if (subcommand === "setup") {
          if (!(await isGuildAdmin(member))) {
            await interaction.reply({
              content: "Solo el owner o un admin puede sembrar los datos de la economia.",
              flags: "Ephemeral",
            });
            return;
          }
          await interaction.deferReply({ flags: "Ephemeral" });
          const result = await economyService.seedDefaults(guildId);
          await interaction.editReply({
            content: `Economia sembrada: ${result.games} juegos, ${result.jobs} trabajos, ${result.businesses} negocios, ${result.fish} peces, ${result.items} items, ${result.trivia} preguntas de trivia.`,
          });
          return;
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Error desconocido";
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
