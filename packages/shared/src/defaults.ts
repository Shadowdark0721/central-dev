import {
  GAME_DEFAULT_EDGE,
  GAME_IDS,
  type GameId,
  type ItemCategory,
  type Rarity,
} from "./constants.js";
import type {
  ApplicationQuestionDTO,
  ModerationRateLimits,
} from "./types.js";

export const DEFAULT_MODERATION_RATE_LIMITS: ModerationRateLimits = {
  ban: 2,
  kick: 3,
  mute: 3,
  warn: 5,
};

export function resolveModerationRateLimits(input: unknown): ModerationRateLimits {
  if (input && typeof input === "object") {
    const value = input as Partial<ModerationRateLimits>;
    return {
      ban: typeof value.ban === "number" ? value.ban : DEFAULT_MODERATION_RATE_LIMITS.ban,
      kick:
        typeof value.kick === "number"
          ? value.kick
          : DEFAULT_MODERATION_RATE_LIMITS.kick,
      mute:
        typeof value.mute === "number"
          ? value.mute
          : DEFAULT_MODERATION_RATE_LIMITS.mute,
      warn:
        typeof value.warn === "number"
          ? value.warn
          : DEFAULT_MODERATION_RATE_LIMITS.warn,
    };
  }
  return { ...DEFAULT_MODERATION_RATE_LIMITS };
}

export interface DefaultTicketReason {
  label: string;
  description: string;
  emoji: string;
  isApplication?: boolean;
}

export const DEFAULT_TICKET_REASONS: DefaultTicketReason[] = [
  {
    label: "Soporte General",
    description: "Ayuda general sobre el servidor y sus servicios.",
    emoji: "🙋",
  },
  {
    label: "Reportar Bug",
    description: "Algo no funciona como deberia.",
    emoji: "🐛",
  },
  {
    label: "Solicitar Feature",
    description: "Propone una funcionalidad nueva o una mejora.",
    emoji: "💡",
  },
  {
    label: "Verificacion Dev",
    description: "Solicita el rol Dev Verificado del servidor.",
    emoji: "🛡️",
  },
  {
    label: "Postulacion a staff",
    description: "Solicita el rol de moderador completando el formulario.",
    emoji: "📋",
    isApplication: true,
  },
  {
    label: "Otro",
    description: "Cualquier cosa que no encaje en las demas.",
    emoji: "❓",
  },
];

export const DEFAULT_APPLICATION_ACCEPT_IMAGE_URL =
  "https://i.pinimg.com/736x/80/00/3a/80003a8eef4d23662c6cfb66e499c7ae.jpg";

export const DEFAULT_APPLICATION_WELCOME_IMAGE_URL =
  "https://i.pinimg.com/736x/36/8c/29/368c29e1223a82108ca8683625302615.jpg";

export const DEFAULT_APPLICATION_REJECT_IMAGE_URL =
  "https://i.pinimg.com/736x/1c/e0/e0/1ce0e082e45866c9aec7fc046aad9759.jpg";

export const DEFAULT_APPLICATION_RECEIVED_IMAGE_URL =
  "https://i.pinimg.com/1200x/35/14/42/3514421156c990e4e6f549a8fce3a09a.jpg";

export function resolveApplicationImageUrls(input: {
  applicationAcceptImageUrl?: string | null;
  applicationRejectImageUrl?: string | null;
  applicationReceivedImageUrl?: string | null;
  applicationWelcomeImageUrl?: string | null;
}): {
  accept: string;
  reject: string;
  received: string;
  welcome: string;
} {
  return {
    accept:
      input.applicationAcceptImageUrl?.trim() ||
      DEFAULT_APPLICATION_ACCEPT_IMAGE_URL,
    reject:
      input.applicationRejectImageUrl?.trim() ||
      DEFAULT_APPLICATION_REJECT_IMAGE_URL,
    received:
      input.applicationReceivedImageUrl?.trim() ||
      DEFAULT_APPLICATION_RECEIVED_IMAGE_URL,
    welcome:
      input.applicationWelcomeImageUrl?.trim() ||
      DEFAULT_APPLICATION_WELCOME_IMAGE_URL,
  };
}

export const STAFF_MODERATOR_APPLICATION_FORM = [
  "━━━━━━━━━━━━━━━━━━━━",
  "POSTULACIÓN A MODERADOR",
  "━━━━━━━━━━━━━━━━━━━━",
  "",
  "Usuario de Discord: ",
  "Edad: ",
  "País y zona horaria: ",
  "Tiempo en Central Dev: ",
  "",
  "¿Cuántas horas al día puedes estar activo moderando?: ",
  "",
  "¿Has sido moderador en otro servidor antes? (¿Cuál y qué tan grande era?): ",
  "",
  "¿Por qué quieres ser moderador de Central Dev?: ",
  "",
  "¿Qué harías en estas situaciones?",
  "1) Un usuario hace spam de invitaciones a otro servidor:",
  "2) Dos miembros están discutiendo fuerte en un canal público:",
  "3) Alguien comparte contenido NSFW en el chat general:",
  "4) Un usuario reporta que otro le robó un script:",
  "",
  "¿Conoces las reglas del servidor?: ",
  "",
  "¿Tienes experiencia con bots de moderación (Dyno, Carl-bot, MEE6, etc.)?: ",
  "",
  "¿Estás dispuesto a seguir las decisiones del equipo aunque no estés 100% de acuerdo?: ",
  "",
  "¿Tienes algún conflicto previo con algún miembro o mod del server? (Sé honesto, no te descalifica):",
  "",
  "Mensaje adicional para el equipo (opcional):",
  "",
  "━━━━━━━━━━━━━━━━━━━━",
].join("\n");

export const DEFAULT_MODERATOR_APPLICATION_QUESTIONS: ApplicationQuestionDTO[] =
  [
    {
      label: "Usuario de Discord",
      placeholder: "Tu usuario de Discord",
      required: true,
      maxLength: 100,
    },
    {
      label: "Edad",
      placeholder: "Tu edad",
      required: true,
      maxLength: 10,
    },
    {
      label: "Pais y zona horaria",
      placeholder: "Pais y zona horaria",
      required: true,
      maxLength: 120,
    },
    {
      label: "Tiempo en Central Dev",
      placeholder: "Cuanto tiempo llevas en Central Dev",
      required: true,
      maxLength: 200,
    },
    {
      label: "Horas al dia moderando",
      placeholder: "Cuantas horas al dia puedes estar activo moderando",
      required: true,
      maxLength: 120,
    },
    {
      label: "Mod en otro servidor?",
      placeholder:
        "Has sido moderador en otro servidor? Cual y que tan grande era?",
      required: true,
      maxLength: 500,
    },
    {
      label: "Por que quieres ser mod?",
      placeholder: "Por que quieres ser moderador de Central Dev?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "Caso: spam de invites",
      placeholder:
        "Un usuario hace spam de invitaciones a otro servidor. Que harias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "Caso: discusion fuerte",
      placeholder:
        "Dos miembros estan discutiendo fuerte en un canal publico. Que harias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "Caso: NSFW en general",
      placeholder:
        "Alguien comparte contenido NSFW en el chat general. Que harias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "Caso: robo de script",
      placeholder:
        "Un usuario reporta que otro le robo un script. Que harias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "Conoces las reglas?",
      placeholder: "Conoces las reglas del servidor?",
      required: true,
      maxLength: 200,
    },
    {
      label: "Exp. bots de moderacion",
      placeholder:
        "Tienes experiencia con bots de moderacion (Dyno, Carl-bot, MEE6, etc.)?",
      required: true,
      maxLength: 500,
    },
    {
      label: "Seguiras al equipo?",
      placeholder:
        "Estas dispuesto a seguir las decisiones del equipo aunque no estes 100% de acuerdo?",
      required: true,
      maxLength: 200,
    },
    {
      label: "Conflictos previos?",
      placeholder:
        "Tienes algun conflicto previo con algun miembro o mod? Se honesto, no te descalifica",
      required: true,
      maxLength: 500,
    },
    {
      label: "Mensaje adicional",
      placeholder: "Mensaje adicional para el equipo (opcional)",
      required: false,
      maxLength: 1024,
    },
  ];

export interface DefaultJob {
  name: string;
  minPay: number;
  maxPay: number;
  minLevel: number;
  cooldownMs: number;
}

export interface DefaultBusiness {
  name: string;
  baseCost: number;
  basePayout: number;
  payoutIntervalMs: number;
  maxLevel: number;
}

export interface DefaultFish {
  name: string;
  rarity: Rarity;
  minLength: number;
  maxLength: number;
  baseValue: number;
  weight: { min: number; max: number };
}

export interface DefaultItem {
  name: string;
  description: string;
  priceCoins: number;
  priceGems: number;
  sellPrice: number;
  rarity: Rarity;
  category: ItemCategory;
  roleId?: string;
  effect: { type: string; value?: number; durationMs?: number } | null;
  stock: number | null;
  maxOwned: number;
}

export interface DefaultTriviaQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  category: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  reward: number;
}

export function defaultGamesConfig(): {
  game: GameId;
  houseEdgePercent: number;
}[] {
  return GAME_IDS.map((game) => ({
    game,
    houseEdgePercent: GAME_DEFAULT_EDGE[game],
  }));
}

export function defaultJobs(): DefaultJob[] {
  return [
    { name: "Limpiar canales", minPay: 50, maxPay: 120, minLevel: 1, cooldownMs: 3600_000 },
    { name: "Repartir volantes", minPay: 60, maxPay: 140, minLevel: 1, cooldownMs: 3600_000 },
    { name: "Cocinar en la plaza", minPay: 80, maxPay: 180, minLevel: 2, cooldownMs: 3600_000 },
    { name: "Construir estructuras", minPay: 100, maxPay: 220, minLevel: 3, cooldownMs: 3600_000 },
    { name: "Programar scripts", minPay: 120, maxPay: 260, minLevel: 4, cooldownMs: 3600_000 },
    { name: "Dirigir la comunidad", minPay: 150, maxPay: 320, minLevel: 5, cooldownMs: 3600_000 },
  ];
}

export function defaultBusinesses(): DefaultBusiness[] {
  return [
    { name: "Puesto de limonada", baseCost: 500, basePayout: 40, payoutIntervalMs: 3600_000, maxLevel: 5 },
    { name: "Taller mecanico", baseCost: 1500, basePayout: 110, payoutIntervalMs: 3600_000, maxLevel: 5 },
    { name: "Cafeteria", baseCost: 3000, basePayout: 200, payoutIntervalMs: 3600_000, maxLevel: 5 },
    { name: "Tienda de juegos", baseCost: 6000, basePayout: 380, payoutIntervalMs: 3600_000, maxLevel: 5 },
    { name: "Empresa de tecnologia", baseCost: 12000, basePayout: 700, payoutIntervalMs: 3600_000, maxLevel: 5 },
  ];
}

export function defaultFishCatalog(): DefaultFish[] {
  return [
    { name: "Sardina", rarity: "COMMON", minLength: 10, maxLength: 22, baseValue: 8, weight: { min: 0.1, max: 0.3 } },
    { name: "Carpa", rarity: "COMMON", minLength: 20, maxLength: 60, baseValue: 12, weight: { min: 0.5, max: 3 } },
    { name: "Pez Gato", rarity: "UNCOMMON", minLength: 30, maxLength: 90, baseValue: 25, weight: { min: 1, max: 8 } },
    { name: "Trucha", rarity: "UNCOMMON", minLength: 25, maxLength: 70, baseValue: 30, weight: { min: 0.5, max: 4 } },
    { name: "Salmon", rarity: "RARE", minLength: 50, maxLength: 100, baseValue: 60, weight: { min: 2, max: 10 } },
    { name: "Pez Lobo", rarity: "RARE", minLength: 40, maxLength: 120, baseValue: 75, weight: { min: 3, max: 15 } },
    { name: "Atun", rarity: "EPIC", minLength: 80, maxLength: 200, baseValue: 150, weight: { min: 10, max: 80 } },
    { name: "Pez Espada", rarity: "EPIC", minLength: 90, maxLength: 250, baseValue: 180, weight: { min: 20, max: 120 } },
    { name: "Pez Dorado", rarity: "LEGENDARY", minLength: 30, maxLength: 50, baseValue: 400, weight: { min: 0.2, max: 1 } },
    { name: "Tiburon Blanco", rarity: "MYTHIC", minLength: 250, maxLength: 600, baseValue: 1000, weight: { min: 300, max: 1100 } },
  ];
}

export function defaultItems(): DefaultItem[] {
  return [
    {
      name: "Pocion de suerte",
      description: "Sube tu suerte en los minijuegos por 30 minutos.",
      priceCoins: 500,
      priceGems: 0,
      sellPrice: 200,
      rarity: "UNCOMMON",
      category: "BOOSTER",
      effect: { type: "LUCK_BOOST", value: 20, durationMs: 1800_000 },
      stock: null,
      maxOwned: 5,
    },
    {
      name: "Llave de cofre",
      description: "Abre un cofre del dungeon o del inventario.",
      priceCoins: 350,
      priceGems: 0,
      sellPrice: 120,
      rarity: "COMMON",
      category: "CONSUMABLE",
      effect: null,
      stock: null,
      maxOwned: 10,
    },
    {
      name: "Caja misteriosa",
      description: "Al abrirla da un premio aleatorio, desde monedas hasta un item raro.",
      priceCoins: 800,
      priceGems: 0,
      sellPrice: 0,
      rarity: "RARE",
      category: "LUCKY_BOX",
      effect: null,
      stock: null,
      maxOwned: 3,
    },
    {
      name: "Tarjeta de coleccion",
      description: "Un item de coleccion sin uso mas alla de presumir.",
      priceCoins: 200,
      priceGems: 0,
      sellPrice: 100,
      rarity: "COMMON",
      category: "COLLECTIBLE",
      effect: null,
      stock: null,
      maxOwned: 99,
    },
  ];
}

export function defaultTriviaPack(): DefaultTriviaQuestion[] {
  return [
    {
      question: "Cual es el planeta mas grande del sistema solar?",
      options: ["Tierra", "Marte", "Jupiter", "Saturno"],
      answerIndex: 2,
      category: "Ciencia",
      difficulty: "EASY",
      reward: 50,
    },
    {
      question: "Cuantos lados tiene un hexagono?",
      options: ["5", "6", "7", "8"],
      answerIndex: 1,
      category: "Matematicas",
      difficulty: "EASY",
      reward: 40,
    },
    {
      question: "Quien pinto la Mona Lisa?",
      options: ["Miguel Angel", "Leonardo da Vinci", "Picasso", "Van Gogh"],
      answerIndex: 1,
      category: "Arte",
      difficulty: "EASY",
      reward: 50,
    },
    {
      question: "Cual es el oceano mas grande del mundo?",
      options: ["Atlantico", "Indico", "Artico", "Pacifico"],
      answerIndex: 3,
      category: "Geografia",
      difficulty: "EASY",
      reward: 45,
    },
    {
      question: "En que anio llego el hombre a la Luna?",
      options: ["1965", "1969", "1972", "1959"],
      answerIndex: 1,
      category: "Historia",
      difficulty: "MEDIUM",
      reward: 60,
    },
    {
      question: "Cual es el metal mas abundante en la corteza terrestre?",
      options: ["Hierro", "Cobre", "Aluminio", "Oro"],
      answerIndex: 2,
      category: "Ciencia",
      difficulty: "MEDIUM",
      reward: 65,
    },
    {
      question: "Que lenguaje de programacion creo Guido van Rossum?",
      options: ["Java", "Python", "Ruby", "Go"],
      answerIndex: 1,
      category: "Programacion",
      difficulty: "MEDIUM",
      reward: 70,
    },
    {
      question: "Cuantos huesos tiene el cuerpo humano adulto?",
      options: ["206", "189", "225", "198"],
      answerIndex: 0,
      category: "Ciencia",
      difficulty: "HARD",
      reward: 90,
    },
    {
      question: "Cual es la velocidad aproximada de la luz en km/s?",
      options: ["150000", "300000", "450000", "600000"],
      answerIndex: 1,
      category: "Ciencia",
      difficulty: "HARD",
      reward: 100,
    },
    {
      question: "Quien escribio Cien Anios de Soledad?",
      options: ["Borges", "Neruda", "Garcia Marquez", "Cortazar"],
      answerIndex: 2,
      category: "Literatura",
      difficulty: "EASY",
      reward: 55,
    },
  ];
}
