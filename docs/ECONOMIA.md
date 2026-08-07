# Economia Central - Sistema de economia completo con minijuegos

Documento de diseno y plan de implementacion. Contiene toda la informacion necesaria para construir, probar y desplegar el sistema de economia del bot.

Estado: PLAN APROBADO. Sin codigo todavia.

---

## Tabla de contenidos

1. [Vision](#1-vision)
2. [Decisiones cerradas](#2-decisiones-cerradas)
3. [Arquitectura](#3-arquitectura)
4. [Modelos de datos Prisma](#4-modelos-de-datos-prisma)
5. [Contratos en shared](#5-contratos-en-shared)
6. [Servicios del bot](#6-servicios-del-bot)
7. [Framework de minijuegos MinigameEngine](#7-framework-de-minijuegos-minigameengine)
8. [Los 8 minijuegos](#8-los-8-minijuegos)
9. [Sistema de GIFs por API](#9-sistema-de-gifs-por-api)
10. [Comandos slash](#10-comandos-slash)
11. [API routes](#11-api-routes)
12. [Dashboard web](#12-dashboard-web)
13. [Seguridad y anti-abuso](#13-seguridad-y-anti-abuso)
14. [Economia e inflacion](#14-economia-e-inflacion)
15. [Fases de implementacion](#15-fases-de-implementacion)
16. [Testing y config local](#16-testing-y-config-local)

---

## 1. Vision

No es la economia tipica de Discord (coins + daily + casino instantaneo). Es un ecosistema con:

- Sesiones interactivas de minijuegos con botones dentro de embeds, igual de pulidas que los tickets y sugerencias ya existentes.
- Animacion en vivo por edicion progresiva de mensajes (el multiplicador del Crash subiendo, la ruleta girando).
- GIFs por API (Giphy) para dar sabor visual a cada evento (explosion del crash, pez capturado, carta tirada, boss de la mazmorra).
- Contabilidad de ledger inmutable a prueba de fraudes: todo movimiento de dinero queda registrado.
- Framework de juegos enchufable: anadir un minijuego nuevo son ~100 lineas.
- Moneda doble: coins + gemas.

La meta es que se SIENTA y se JUEGUE bien, no que sea un comando que escupe un resultado al azar en un segundo.

---

## 2. Decisiones cerradas

| Decision | Valor |
|---|---|
| Alcance | Plan completo: ledger + shop + framework + 8 minijuegos + jobs/negocios + leaderboards + dashboard |
| Minijuegos primera entrega | Crash, Mines, Blackjack, Roulette, Fishing, Dungeon, Trivia, Higher-Lower + quicks (coinflip, dice) |
| Dashboard | Completo: config, shop, juegos, jugadores, transacciones, ranking, jobs, trivia, peces |
| Moneda | Doble: coins (wallet + bank) y gemas (premium) |
| GIFs | Giphy API, key en `.env`, cache + fallback sin key |

---

## 3. Arquitectura

Monorepo pnpm de 5 paquetes. El sistema toca los 5 siguiendo los patrones ya establecidos (tickets, sugerencias, actividad):

```
packages/db/prisma/schema.prisma                nuevos modelos economia (espejo en schema.postgres.prisma)
packages/db/prisma/migrations/                  migraciones SQLite
packages/db/prisma/migrations-postgres/         migraciones espejo Postgres (Supabase prod)
packages/shared/src/constants.ts                ECONOMY_*, GAME_*, RARITY_*, cooldowns, limites
packages/shared/src/types.ts                    DTOs de economia
packages/shared/src/validators.ts               schemas zod de economia
packages/shared/src/defaults.ts                 items semilla, peces, preguntas trivia, negocios
apps/bot/src/modules/economy/                   servicios del sistema (ver seccion 6)
apps/bot/src/commands/economia.ts               slash wallet/shop/trabajo/leaderboard
apps/bot/src/commands/games.ts                  slash de los minijuegos
apps/bot/src/events/index.ts                    routing de customIds economy y minigame
apps/bot/src/economy.ts                         bridge API -> bot (como suggestions.ts / autoroles.ts)
apps/api/src/routes/economy.ts                  endpoints del dashboard
apps/web/src/pages/EconomyPage.tsx              pagina con tabs
apps/web/src/lib/api-client.ts                  metodos + mocks
```

Principios de diseno:

- Multi-tenant por guildId en todo (igual que tickets/sugerencias).
- Todo movimiento de dinero pasa por EconomyService dentro de una transaccion de Prisma; el ledger se escribe siempre.
- Nada se confia en memoria para el balance; el ledger permite auditoria y reconciliacion.
- Los contratos viven en packages/shared para que bot, api y web compartan tipos y validacion.

---

## 4. Modelos de datos Prisma

Se agregan en AMBOS schemas (schema.prisma SQLite local y schema.postgres.prisma Supabase prod) con migraciones espejo.

### 4.1 EconomyConfig (1:1 con Guild)

Config del sistema por servidor.

```prisma
model EconomyConfig {
  id                 String   @id @default(cuid())
  guildId            String   @unique
  currencyName       String   @default("monedas")
  currencyEmoji      String?
  gemName            String   @default("gemas")
  gemEmoji           String?
  dailyCoins         Int      @default(250)
  dailyStreakBonus   Int      @default(50)
  workCooldownMs     Int      @default(3600000)
  workMin            Int      @default(50)
  workMax            Int      @default(250)
  startingBalance    Int      @default(100)
  startingGems       Int      @default(0)
  transferTaxPercent Int      @default(2)
  maxWallet          Int      @default(1000000)
  maxBank            Int      @default(5000000)
  leaderboardPeriod  String   @default("WEEKLY") // WEEKLY | MONTHLY
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
  users              EconomyUser[]
  items              EconomyItem[]
  gameConfigs        EconomyGameConfig[]
  jobs               EconomyJob[]
  businesses         EconomyBusinessDefinition[]
  fish               EconomyFish[]
  triviaQuestions    EconomyTriviaQuestion[]
}
```

Los emojis de moneda son configurables por admin; la semilla no usa emojis (regla no-comments-no-emoji).

### 4.2 EconomyUser

Perfil de jugador por servidor.

```prisma
model EconomyUser {
  id           String   @id @default(cuid())
  guildId      String
  userId       String
  wallet       Int      @default(0)
  bank         Int      @default(0)
  gems         Int      @default(0)
  totalEarned  Int      @default(0)
  totalSpent   Int      @default(0)
  totalWagered Int      @default(0)
  totalWon     Int      @default(0)
  dailyStreak  Int      @default(0)
  lastDailyAt  DateTime?
  lastWorkAt   DateTime?
  xp           Int      @default(0)
  level        Int      @default(1)
  dungeonLevel Int      @default(1)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  config       EconomyConfig @relation(fields: [guildId], references: [guildId])
  transactions EconomyTransaction[]
  inventory    EconomyInventory[]
  sessions     GameSession[]
  records      GameRecord[]
  catches      FishCatch[]
  businesses   EconomyBusiness[]

  @@unique([guildId, userId])
  @@index([guildId, level])
}
```

### 4.3 EconomyTransaction (ledger)

Registro inmutable de todo movimiento de moneda.

```prisma
enum EconomyTransactionType {
  DAILY
  WORK
  JOB
  BUSINESS_PAYOUT
  SHOP_BUY
  SHOP_SELL
  TRANSFER_IN
  TRANSFER_OUT
  GAME_WAGER
  GAME_WIN
  GAME_LOSS
  GEM_REWARD
  ITEM_USE
  FISHING_SELL
  DUNGEON_LOOT
  TAX
  ADMIN_GRANT
  ADMIN_REVOKE
  ADMIN_RESET
  PRESTIGE
  REFUND
}

enum EconomyCurrency {
  COINS
  GEMS
}

model EconomyTransaction {
  id           String              @id @default(cuid())
  guildId      String
  userId       String? // null para impuestos/globales
  type         EconomyTransactionType
  currency     EconomyCurrency      @default(COINS)
  amount       Int // con signo: + credito / - debito
  balanceAfter Int
  meta         Json? // game, itemId, contraparte
  createdAt    DateTime            @default(now())

  @@index([guildId, userId, createdAt])
  @@index([guildId, createdAt])
  @@index([guildId, type])
}
```

### 4.4 EconomyItem + EconomyInventory

Catalogo del shop y bolsillo de items.

```prisma
model EconomyItem {
  id          String   @id @default(cuid())
  guildId     String
  name        String
  description String?
  priceCoins  Int      @default(0)
  priceGems   Int      @default(0)
  sellPrice   Int      @default(0) // 0 = no vendible
  rarity      String   @default("COMMON") // COMMON | UNCOMMON | RARE | EPIC | LEGENDARY
  category    String   @default("CONSUMABLE") // CONSUMABLE | ROLE | BOOSTER | COLLECTIBLE | LUCKY_BOX
  roleId      String?  // solo si category = ROLE
  effect      Json?    // { type: LUCK_BOOST | XP_BOOST | FISHING_BOOST | REROLL, value, durationMs }
  stock       Int?     // null = ilimitado, 0 = agotado
  maxOwned    Int      @default(1)
  enabled     Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  config    EconomyConfig  @relation(fields: [guildId], references: [guildId])
  inventory EconomyInventory[]

  @@index([guildId])
}

model EconomyInventory {
  id       String   @id @default(cuid())
  guildId  String
  userId   String
  itemId   String
  quantity Int      @default(0)
  item     EconomyItem @relation(fields: [itemId], references: [id])

  @@unique([guildId, userId, itemId])
  @@index([guildId, userId])
}
```

### 4.5 EconomyGameConfig

Toggle, limites y casa por juego.

```prisma
model EconomyGameConfig {
  id                  String @id @default(cuid())
  guildId             String
  game                String // CRASH | MINES | BLACKJACK | ROULETTE | FISHING | TRIVIA | HIGHERLOWER | DUNGEON | COINFLIP | DICE
  enabled             Boolean @default(true)
  minBet              Int     @default(10)
  maxBet              Int     @default(10000)
  houseEdgePercent    Int     @default(3) // 0-15
  config              EconomyConfig @relation(fields: [guildId], references: [guildId])

  @@unique([guildId, game])
}
```

### 4.6 GameSession + GameRecord

Sesiones de minijuego en curso y historial.

```prisma
model GameSession {
  id         String   @id @default(cuid())
  guildId    String
  channelId  String
  messageId  String?
  userId     String
  game       String
  betCoins   Int      @default(0)
  betGems    Int      @default(0)
  state      Json // estado serializado del juego
  status     String   @default("ACTIVE") // ACTIVE | FINISHED | TIMEOUT
  expiresAt  DateTime @default(now())
  createdAt  DateTime @default(now())
  finishedAt DateTime?

  @@index([guildId, status, expiresAt])
}

model GameRecord {
  id        String   @id @default(cuid())
  guildId   String
  userId    String
  game      String
  bet       Int
  payout    Int
  net       Int
  createdAt DateTime @default(now())

  @@index([guildId, userId, createdAt])
  @@index([guildId, createdAt])
}
```

### 4.7 EconomyJob + EconomyBusiness

Trabajos y negocios pasivos.

```prisma
model EconomyJob {
  id         String @id @default(cuid())
  guildId    String
  name       String
  minPay     Int
  maxPay     Int
  minLevel   Int    @default(1)
  cooldownMs Int    @default(3600000)
  enabled    Boolean @default(true)

  config EconomyConfig @relation(fields: [guildId], references: [guildId])

  @@unique([guildId, name])
}

model EconomyBusinessDefinition {
  id               String @id @default(cuid())
  guildId          String
  name             String
  baseCost         Int
  basePayout       Int
  payoutIntervalMs Int
  maxLevel         Int    @default(5)
  enabled          Boolean @default(true)

  config EconomyConfig @relation(fields: [guildId], references: [guildId])
  owned  EconomyBusiness[]

  @@unique([guildId, name])
}

model EconomyBusiness {
  id            String   @id @default(cuid())
  guildId       String
  ownerId       String
  definitionId  String
  level         Int      @default(1)
  lastPayoutAt  DateTime?
  nextPayoutAt  DateTime?
  createdAt     DateTime @default(now())

  owner      EconomyUser                @relation(fields: [ownerId], references: [id])
  definition EconomyBusinessDefinition @relation(fields: [definitionId], references: [id])

  @@unique([guildId, ownerId, definitionId])
}
```

### 4.8 Fishing y Trivia

```prisma
model EconomyFish {
  id        String @id @default(cuid())
  guildId   String
  name      String
  rarity    String // COMMON | UNCOMMON | RARE | EPIC | LEGENDARY | MYTHIC
  minLength Int
  maxLength Int
  baseValue Int
  weight    Json?  // { min, max }
  enabled   Boolean @default(true)
  config    EconomyConfig @relation(fields: [guildId], references: [guildId])

  @@unique([guildId, name])
}

model FishCatch {
  id        String   @id @default(cuid())
  guildId   String
  userId    String
  fishId    String
  length    Int
  weight    Float?
  soldFor   Int? // null = conservado
  createdAt DateTime @default(now())

  user EconomyUser @relation(fields: [userId], references: [id])
  fish EconomyFish @relation(fields: [fishId], references: [id])

  @@index([guildId, userId, createdAt])
}

model EconomyTriviaQuestion {
  id          String @id @default(cuid())
  guildId     String
  question    String
  options     Json // [ { index, text } ]
  answerIndex Int
  category    String
  difficulty  String @default("MEDIUM") // EASY | MEDIUM | HARD
  reward      Int    @default(0)
  enabled     Boolean @default(true)

  config EconomyConfig @relation(fields: [guildId], references: [guildId])

  @@index([guildId, category])
}
```

### 4.9 Migracion

- Tanto schema.prisma como schema.postgres.prisma llevan los mismos modelos.
- Una migracion init (p.ej. 20260807000000_economy_init) en migrations/ (SQLite) y su espejo en migrations-postgres/.
- Dev local: pnpm db:generate + prisma db push (con migrate dev para la historia).
- Prod Supabase: via Management API / SQL, igual que el resto del proyecto.

---

## 5. Contratos en packages/shared

### 5.1 constants.ts (nuevas)

```ts
export const ECONOMY_DEFAULTS = {
  startingBalance: 100,
  startingGems: 0,
  dailyCoins: 250,
  dailyStreakBonus: 50,
  workMin: 50,
  workMax: 250,
  workCooldownMs: 3600_000,
  transferTaxPercent: 2,
  maxWallet: 1_000_000,
  maxBank: 5_000_000,
  leaderboardPeriod: "WEEKLY",
} as const;

export const GAME_IDS = [
  "CRASH", "MINES", "BLACKJACK", "ROULETTE", "FISHING",
  "TRIVIA", "HIGHERLOWER", "DUNGEON", "COINFLIP", "DICE",
] as const;
export type GameId = (typeof GAME_IDS)[number];

export const GAME_DEFAULT_EDGE: Record<GameId, number> = {
  CRASH: 3, MINES: 5, BLACKJACK: 2, ROULETTE: 5, FISHING: 0, TRIVIA: 0,
  HIGHERLOWER: 4, DUNGEON: 0, COINFLIP: 0, DICE: 0,
};

export const RARITIES = ["COMMON","UNCOMMON","RARE","EPIC","LEGENDARY","MYTHIC"] as const;
export type Rarity = (typeof RARITIES)[number];

export const MIN_BET = 10;
export const MAX_BET = 100_000;
export const SESSION_TTL_MS = 15 * 60 * 1000;
export const SESSION_CLEANUP_INTERVAL_MS = 60 * 1000;
export const CRASH_TICK_MS = 1000;
```

### 5.2 types.ts (DTOs de economia)

- EconomyConfigDTO
- EconomyProfileDTO (userId, username, wallet, bank, gems, totalEarned/Spent/Wagered/Won, dailyStreak, level, xp, dungeonLevel, netWorth)
- EconomyTransactionDTO (id, type, currency, amount, balanceAfter, meta, createdAt)
- EconomyItemDTO (id, name, description, priceCoins, priceGems, sellPrice, rarity, category, roleId, effect, stock, maxOwned, enabled)
- EconomyInventoryEntryDTO (itemId, name, rarity, category, quantity)
- EconomyGameConfigDTO (game, enabled, minBet, maxBet, houseEdgePercent)
- EconomyJobDTO / EconomyBusinessDTO
- EconomyFishDTO / FishCatchDTO
- EconomyTriviaQuestionDTO
- LeaderboardEntryDTO (userId, username, total, rank)
- GameResultDTO (game, bet, payout, net, message)

### 5.3 validators.ts (schemas zod)

- economyConfigSchema (todos los campos del config, opcionales y acotados)
- shopItemSchema (name, description, priceCoins, priceGems, sellPrice, rarity, category, roleId validado como snowflake, effect, stock nullable, maxOwned)
- gameConfigSchema (enabled, minBet, maxBet, houseEdge 0-25)
- adjustBalanceSchema (currency COINS|GEMS, amount -1M..1M, reason)
- betSchema (amount >= MIN_BET, currency)

### 5.4 defaults.ts (semillas)

- defaultGamesConfig(): crea los 10 EconomyGameConfig con GAME_DEFAULT_EDGE.
- defaultTriviaPack(): pack inicial de preguntas generales.
- defaultFishCatalog(): peces por rareza con rangos de talla.
- defaultBusinesses() y defaultJobs().
- defaultItems(): pocion de suerte, llave de cofre, etc. (seed opcional por admin).

---

## 6. Servicios del bot (apps/bot/src/modules/economy/)

### 6.1 EconomyService.ts (nucleo / ledger)

Metodos publicos, todos dentro de transacciones:

- ensureUser(guild, userId): crea si no existe con startingBalance.
- getProfile(guild, userId): usuario + config + netWorth.
- getConfig(guild) / setConfig(guild, patch): con zod + AuditLog CONFIG_UPDATED.
- credit(guild, userId, amount, type, meta): suma, escribe ledger amount>0.
- debit(guild, userId, amount, type, meta): resta, exige saldo, escribe ledger amount<0.
- transfer(from, to, guild, amount): aplica transferTaxPercent; ledger TRANSFER_OUT/IN; el impuesto al servidor (TAX con userId null).
- adjustBalance(guild, userId, {currency, amount, reason}): admin, ledger ADMIN_GRANT/ADMIN_REVOKE + AuditLog.
- resetUser(guild, userId): ledger ADMIN_RESET, balance 0, borra inventario/sesiones.
- canAfford(guild, userId, amount, currency).

Reglas: nunca usar balances en memoria; las incidencias de carrera se evitan con $transaction + una update condicional (UPDATE ... WHERE balance >= amount); balanceAfter se calcula del saldo tras el cambio.

### 6.2 DailyService.ts

- claim(guild, userId): si lastDailyAt es de ayer -> dailyStreak+1; si hace mas de 2 dias -> resetea a 1; si es hoy -> rechaza (cooldown).
- Pago: dailyCoins + dailyStreak * dailyStreakBonus.
- Ledger DAILY; RateLimiter por guild:userId:DAILY.

### 6.3 WorkService.ts

- Empleos del servidor (EconomyJob) desbloqueables por nivel.
- Coge un job aleatorio entre los disponibles; paga rand(minPay,maxPay); cooldown cooldownMs.
- Ledger WORK; RateLimiter por guild:userId:WORK.

### 6.4 BusinessService.ts

- Compra definicion a baseCost, crea EconomyBusiness con level 1 y nextPayoutAt.
- Mejora: sube de nivel con costo creciente.
- Pago pasivo (job diario / sweep): recorre nextPayoutAt, paga basePayout * level (BUSINESS_PAYOUT) y avanza nextPayoutAt.

### 6.5 ShopService.ts

- list(guild): items enabled.
- buy(guild, userId, itemId, qty): valida enabled, stock, maxOwned, saldo. Si category=ROLE y roleId, agrega el rol via Discord (require ManageRoles, el rol del bot por encima). Si LUCKY_BOX, abre y asigna premio. Escribe inventario (upsert) y ledger SHOP_BUY.
- sell(guild, userId, itemId, qty): si sellPrice>0, paga y ledger SHOP_SELL.
- use(guild, userId, itemId): aplica el efecto, ledger ITEM_USE; los boosters expiran por durationMs.
- grantItem(guild, userId, itemId, qty): admin sin costo.

### 6.6 LeaderboardService

- Ranking por EconomyUser (wallet, gems, netWorth).
- Periodos WEEKLY/MONTHLY con reset programado.
- top(guild, period, limit): LeaderboardEntryDTO[].

---

## 7. Framework de minijuegos MinigameEngine

### Interfaz

```ts
interface Minigame {
  id: GameId;
  name: string;
  description: string;
  defaultEdge?: number;
  start(ctx: GameContext): Promise<PartialEmbed>;
  handleButton(ctx: GameContext, action: string, data?: string): Promise<PartialEmbed | void>;
  onTimeout(ctx: GameContext): Promise<PartialEmbed | void>;
}
```

GameContext provee: session, user, bet, gifEngine, economyService, reply/update helpers, logger.

### GameManager

- create(guild, channel, user, game, bet): valida enabled, min/max bet, canAfford, sin sesion activa del mismo juego. Debita GAME_WAGER, crea GameSession ACTIVE con expiresAt, llama game.start y publica con deferReply.
- handleCustomId(customId, interaction): parsea minigame:<sessionId>:<action>:<data>; verifica que la sesion exista, este ACTIVE, no este expirada, y que session.userId == interaction.user.id (defense-in-depth). Delega en game.handleButton.
- resolve(session, winner/refund): guard con UPDATE ... WHERE status=ACTIVE, paga con ledger, marca FINISHED, deshabilita botones.
- register(game) / list(): registro de juegos.

### Cleanup (timeout)

Job cada SESSION_CLEANUP_INTERVAL_MS: GameSession WHERE status=ACTIVE AND expiresAt<now. Por cada una llama game.onTimeout (devuelve apuesta REFUND si no hubo payout, edita el embed final con botones apagados) y marca TIMEOUT.

### Encoded customId

Formato compacto (limite 100 chars):

```
minigame:<sessionId>:<action>:<data?>:<nonce>
```

Ejemplo: minigame:cm8x1abcd:grid:2:4 (Mines, fila 2 col 4), minigame:...:hit, minigame:...:cashout.

---

## 8. Los 8 minijuegos

Cada juego: embed interactivo + botones + GIF + payout con house edge configurable.

### 8.1 Crash

- /crash 100 -> embed multiplicador 1.00x con boton Cashout y barra de progreso.
- En vivo: edicion del mensaje cada CRASH_TICK_MS mostrando el multiplicador y la barra (~1 edit/s, dentro del limite de Discord).
- Punto de explosion precalculado con crypto.randomBytes; distribucion tal que P(explote en x) favorezca a la casa.
- Cashout: bet * mult_actual * (1 - edge) a coins (GAME_WIN).
- Explosion: GIF de explosion, los demas pierden su apuesta (GAME_LOSS), botones apagados.

### 8.2 Mines

- Grid 5x5 = 25 casillas, renderizado en 5 filas x 5 botones (limite exacto de Discord).
- Apuesta + slider de bombas (por defecto 3).
- Revelar gema sube multiplicador (tabla por gemas y bombas); bomba -> perder.
- Cashout siempre disponible -> paga bet x multiplicador tabla.

### 8.3 Blackjack

- Dealer con IA (stand en 17), sin split/double-split en v1.
- Botones Hit / Stand / Double (Double solo con 2 cartas y saldo).
- Pago: gana 1:1, blackjack natural 1.5:1, empuje devuelve la apuesta.
- GIF/representacion de cartas; el dealer destapa al final.

### 8.4 Roulette

- Apuesta a color (1:1), par/impar (1:1), mitad 1-18/19-36 (1:1) o numero (35:1).
- GIF de ruleta girando mientras se anima; resultado y pago.
- House edge reflejado en la tabla de pagos (cero doble zero elimina el borde, se configura la presencia del 0).

### 8.5 Fishing

- /fishing inicia sesion: el pez "pica" en ventana random (2-6 s) y aparece el boton Atrapalo.
- Exito por timing de reaccion + boosters del inventario.
- Si exito: tira rareza, GIF del pez, FishCatch, menu Conservar / Vender (sellPrice).
- Si falla: el pez escapa.
- Coleccion /album completable por rareza.

### 8.6 Dungeon / Adventure

- /dungeon inicia en tu dungeonLevel; cada etapa embed con encuentro y GIF.
- Botones Atacar / Defender / Huir / Usar-item (consume pociones del inventario).
- HP y poder escalan con dungeonLevel; morir pierde el botin de la etapa en curso; ganar la etapa 5 (boss) sube dungeonLevel y da gemas.
- Eventos aleatorios: cofre, trampa, herida.
- Loot coins + chance item del catalogo.

### 8.7 Trivia

- Pregunta aleatoria de EconomyTriviaQuestion (admin via dashboard / pack default).
- Botones A-D, timer visual editado cada 1s hasta ~20s.
- Acertar -> reward (coins config); fallar -> pierde la apuesta. Racha de 3+ con bonus.
- Por habilidad (edge 0).

### 8.8 Higher-Lower

- Se muestra una carta, botones Mayor / Menor / Cashout.
- Acierto multiplica, fallo pierde. House edge en la tabla de multiplicadores.

### Quicks

- /coinflip, /dice: instantaneos con GIF de moneda/dado, pagos simples sin edge (0).

---

## 9. Sistema de GIFs por API

### 9.1 Servicio GifEngine

class GifEngine {
  constructor(apiKey?: string) { this.key = apiKey; this.cache = new Map(); }
  async getGif(searchTerm: string, options): Promise<string | null> { ... }
}

- Giphy API: GET https://api.giphy.com/v1/gifs/search?api_key=KEY&q=TERM&limit=1&rating=r.
- Cache en memoria (Map con TTL) por termino para evitar rate limits.
- Fallback obligatorio: sin key o fallo de red -> null, el juego sigue con embed estatico.
- Mapeo de eventos -> terminos: crash -> "explosion", ruleta -> "roulette wheel spinning", pez -> nombre del pez, boss -> "dragon boss", cofre -> "chest opening", etc.

### 9.2 Config

- key en .env: GIPHY_API_KEY (gitignored, nunca en el repo).
- Sin key el sistema funciona igual (degradacion a embeds estaticos).

---

## 10. Comandos slash

- /economia balance|pay|daily|work|jobs|businesses|shop|inventory|use|sell|leaderboard|stats
- /crash /mines /blackjack /roulette /fishing /trivia /higher-lower /dungeon /coinflip /dice
- /economia-admin (owner y roles admin, defaultMemberPermissions O): grant, revoke, adjust, reset, item add/remove, game toggle. Re-verificacion en cada handler (defense-in-depth).

Los comandos de minijuego y economia comparten RateLimiter con la reglas existentes (RateLimiterService del bot).

---

## 11. API routes

Todas bajo /api/guilds/:guildId/economy/, detras de requireGuildAdmin y validators zod:

- GET/PUT /config
- GET /leaderboard?period=
- GET /transactions?userId=&type=&page=
- GET/POST/PUT/DELETE /items
- GET/PUT /games (config por juego)
- GET/POST/PUT/DELETE /jobs
- GET/POST /businesses
- GET/POST /fish , GET /fish (catalog) y GET /fish/catches
- GET/POST/PUT/DELETE /trivia/questions
- GET /players/:userId, POST /players/:userId/adjust, POST /players/:userId/reset

Bridge apps/bot/src/economy.ts: get config, leaderboard, ajustar, reset, sync items, etc. El dashboard necesita el bot online para lo que requiere Discord (roles, efectos).

---

## 12. Dashboard web

Pagina EconomyPage con tabs:

- Config (moneda, daily, impuestos, cooldowns, limites).
- Shop: tabla + modal (DiscordPicker para rol, editor de efectos, stock).
- Games: toggle por juego + edge + min/max bet.
- Jugadores: lookup, detalle, ajustar balance con razon (y ledger).
- Transacciones: tabla filtrable por tipo/usuario (paginada).
- Ranking: preview.
- Trabajos / Negocios: CRUD.
- Trivia: CRUD de preguntas.
- Peces: CRUD del catalogo.

La pagina usa los componentes existentes (Card, Button, Modal, TabBar) y el api class de apiClient.

---

## 13. Seguridad y anti-abuso

- Ledger inmutable; balance derivable; no hay "se resta de memoria".
- Transacciones atomicas: incidencias de carrera evitan con UPDATE condicional (balance >= amount), nunca lectura->escritura sin transaccion.
- RateLimiter por guild:userId:action (DAILY, WORK, cada juego).
- Min/max bet por juego; cannot bet above wallet; no aceptar gemas al azar en juegos de coins.
- Idempotencia por sesion: cada boton keyed por sessionId, sin doble payout, botones deshabilitados al resolver.
- RNG server-side con crypto para fairness; house edge configurable.
- Timeout job devuelve apuesta/refund.
- GIFs desde URLs validadas (https) y cacheadas.

---

## 14. Economia e inflacion

Sinks para contrarrestar la inflacion (toda economia necesita donde "quemar" moneda):

- Impuesto a transfers (transferTaxPercent).
- Costos de shop y consumibles (los items se gastan y se consumen).
- Compra de roles como drenador fuerte de moneda.
- House edge de los juegos (configurable por juego).
- Costos de level-up de negocios y recompra de recursos.

Esto mantiene el balance entre lo que entrena el sistema (daily, work, juegos, negocios) y lo que se retira.

---

## 15. Fases de implementacion

Cada fase = un commit con humor (sin emojis) pusheado a main cuando llega el siguiente mensaje del usuario.

Fase 0: Reindexar el conocimiento de codebase (grafo atrasado), verificar limites de discord.js v14.27 (max 5 rows, max 5 botones/fila, customId <=100 chars, ~5 edits/seg) y crear la API key de Giphy en `.env`.

Fase 1: Modelos Prisma (ambos schemas) + migraciones + pnpm db:generate + prisma db push local + shared (constants/types/validators/defaults) + EconomyService (ledger) + comandos balance/pay/statement/daily/work + pruebas en Central Dev Tests.

Fase 2: Shop + inventario + items + roles + EconomyGameConfig.

Fase 3: MinigameEngine + quicks (coinflip/dice/higher-lower) + GifEngine.

Fase 4: Crash + Mines.

Fase 5: Blackjack + Roulette.

Fase 6: Fishing + Trivia.

Fase 7: Dungeon + Negocios pasivos + Leaderboards.

Fase 8: API routes + pagina Economy (dashboard) + herramientas admin + ampliar simulateFlow.

Cada fase termina con pnpm -r build en verde. Al llegar el siguiente mensaje del usuario, commit con humor y push a main.

---

## 16. Testing y config local

- pnpm -r build en verde por fase (build de db, shared, bot, api, web).
- Pruebas manuales en la guild Central Dev Tests (ID 1534393063961788476) con BOT_PROFILE=test y START_BOT=true.
- simulateFlow.ts ampliado para flujos de interacciones (botones, modales) de los juegos.
- Migraciones espejo listas para aplicar en Supabase via Management API en produccion.
- Mocks de api-client.ts para el dashboard sin backend.

---

## Anexo: modelo economico y definiciones

- **Coins**: moneda de gasto/diario/trabajo/juegos/shop. Empieza a partir de startingBalance en wallet.
- **Gems**: moneda premium/exclusiva. Se obtienen de recompensas especiales, bosses del dungeon y ajustes admin. Gasto exclusivo en items/roles raros.
- **Wallet vs Bank**: el bot usa coins de la wallet para gastar; la banca esta separada (en v1 el bank no genera interes; se puede usar de ahorro).
- **House edge**: porcentaje medio que la casa retiene por juego. Aplica al payout esperado (0 en los juegos de habilidad como Fishing/Trivia).
- **Timeouts**: las sesiones abandonadas se cierran y se devuelve la apuesta.

---

Fin del documento. Este es el contrato unico de diseno para la implementacion del sistema de economia.
