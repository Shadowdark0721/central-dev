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
    description: "Solicita el rol de Staff de Soporte completando el formulario.",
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
  "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  "CENTRAL DEV",
  "POSTULACION --- STAFF DE SOPORTE",
  "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  "",
  "Lee antes de responder",
  "Esta postulacion forma parte del proceso de seleccion de Central Dev.",
  "Buscamos personas responsables, respetuosas, activas y capaces de resolver",
  "situaciones de manera correcta.",
  "Responde con sinceridad. Las postulaciones seran revisadas por la administracion.",
  "",
  "01 --- INFORMACION DEL POSTULANTE",
  "",
  "Nombre / Alias:",
  "Usuario de Discord:",
  "ID de Discord:",
  "Edad:",
  "Pais / Zona horaria:",
  "¿Cuanto tiempo llevas formando parte de Central Dev?",
  "",
  "02 --- MOTIVACION",
  "",
  "¿Por que quieres formar parte del Staff de Soporte de Central Dev?",
  "¿Que consideras que puedes aportar al equipo de soporte?",
  "¿Que significa para ti ser Staff dentro de una comunidad?",
  "",
  "03 --- ATENCION Y SOPORTE",
  "",
  "Un miembro llega molesto porque tuvo un problema y comienza a insultar.",
  "¿Como actuarias?",
  "Un usuario realiza una pregunta que no sabes responder.",
  "¿Que harias?",
  "Dos miembros solicitan ayuda al mismo tiempo.",
  "¿Como organizarias la situacion?",
  "Un usuario insiste en recibir un beneficio que no le corresponde.",
  "¿Como responderias?",
  "Si cometes un error al atender a un usuario, ¿como procederias?",
  "",
  "04 --- RESPONSABILIDAD",
  "",
  "¿Cuanto tiempo puedes dedicar a Central Dev diariamente?",
  "¿En que horarios sueles estar disponible?",
  "¿Estas dispuesto a seguir las normas y procedimientos internos del Staff?",
  "¿Estas dispuesto a recibir correcciones por parte de la administracion?",
  "",
  "05 --- CRITERIO",
  "",
  "¿Que harias si un amigo tuyo solicita ayuda y sabes que esta incumpliendo una norma?",
  "¿Que harias si consideras que otro Staff esta actuando incorrectamente?",
  "¿Como manejarias informacion interna del equipo de Staff?",
  "",
  "06 --- FINAL",
  "",
  "¿Por que deberiamos seleccionarte para el equipo de Soporte?",
  "¿Hay algo mas que quieras anadir a tu postulacion?",
  "",
  "DECLARACION",
  "Confirmo que la informacion proporcionada en esta postulacion es verdadera",
  "y entiendo que completar el formulario no garantiza mi aceptacion como",
  "Staff de Central Dev.",
  "En caso de ser seleccionado, acepto cumplir las normas y responsabilidades",
  "establecidas por la administracion.",
  "Confirmo mi postulacion.",
  "",
  "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
].join("\n");

export const MIDDLEMAN_APPLICATION_FORM = [
  "🛡️ CENTRAL DEV — POSTULACIÓN MIDDLEMAN",
  "",
  "Nombre / Alias, ID de Discord y edad:",
  "",
  "«»",
  "",
  "¿Cuánto tiempo llevas en Central Dev y cuál es tu disponibilidad?",
  "",
  "«»",
  "",
  "¿Por qué quieres formar parte del Middleman Department y qué puedes aportar?",
  "",
  "«»",
  "",
  "¿Qué experiencia tienes en moderación, mediación, atención al cliente o manejo de conflictos?",
  "",
  "«»",
  "",
  "¿Qué significa para ti ser imparcial y cómo actuarías si una de las partes involucradas fuera tu amigo?",
  "",
  "«»",
  "",
  "Caso: Un cliente y un desarrollador tienen versiones diferentes sobre un acuerdo y ambos presentan pruebas contradictorias. ¿Cómo actuarías?",
  "",
  "«»",
  "",
  "¿Aceptas mantener la confidencialidad de los casos, actuar profesionalmente y seguir las normas del departamento?",
  "",
  "«Sí / No»",
  "",
  "⚠️ IMPORTANTE",
].join("\n");

export const DEFAULT_MODERATOR_APPLICATION_QUESTIONS: ApplicationQuestionDTO[] =
  [
    {
      label: "01 - Nombre / Alias",
      placeholder: "Tu nombre o alias",
      required: true,
      maxLength: 100,
    },
    {
      label: "01 - Usuario de Discord",
      placeholder: "Tu usuario de Discord",
      required: true,
      maxLength: 100,
    },
    {
      label: "01 - ID de Discord",
      placeholder: "Tu ID de Discord",
      required: true,
      maxLength: 30,
    },
    {
      label: "01 - Edad",
      placeholder: "Tu edad",
      required: true,
      maxLength: 10,
    },
    {
      label: "01 - Pais / Zona horaria",
      placeholder: "Pais y zona horaria",
      required: true,
      maxLength: 120,
    },
    {
      label: "01 - Tiempo en Central Dev",
      placeholder: "Cuanto tiempo llevas formando parte de Central Dev",
      required: true,
      maxLength: 200,
    },
    {
      label: "02 - Por que quieres ser Staff de Soporte?",
      placeholder: "Por que quieres formar parte del Staff de Soporte de Central Dev?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "02 - Que puedes aportar al equipo?",
      placeholder: "Que consideras que puedes aportar al equipo de soporte?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "02 - Que significa ser Staff?",
      placeholder: "Que significa para ti ser Staff dentro de una comunidad?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "03 - Miembro insultando",
      placeholder:
        "Un miembro llega molesto y comienza a insultar. Como actuarias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "03 - Pregunta que no sabes",
      placeholder:
        "Un usuario realiza una pregunta que no sabes responder. Que harias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "03 - Dos miembros a la vez",
      placeholder:
        "Dos miembros solicitan ayuda al mismo tiempo. Como organizarias la situacion?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "03 - Beneficio que no corresponde",
      placeholder:
        "Un usuario insiste en recibir un beneficio que no le corresponde. Como responderias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "03 - Error propio",
      placeholder:
        "Si cometes un error al atender a un usuario, como procederias?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "04 - Tiempo diario",
      placeholder: "Cuanto tiempo puedes dedicar a Central Dev diariamente?",
      required: true,
      maxLength: 200,
    },
    {
      label: "04 - Horarios disponibles",
      placeholder: "En que horarios sueles estar disponible?",
      required: true,
      maxLength: 200,
    },
    {
      label: "04 - Seguir normas internas",
      placeholder:
        "Estas dispuesto a seguir las normas y procedimientos internos del Staff?",
      required: true,
      maxLength: 200,
    },
    {
      label: "04 - Recibir correcciones",
      placeholder:
        "Estas dispuesto a recibir correcciones por parte de la administracion?",
      required: true,
      maxLength: 200,
    },
    {
      label: "05 - Amigo incumpliendo norma",
      placeholder:
        "Que harias si un amigo tuyo solicita ayuda y sabes que esta incumpliendo una norma?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "05 - Otro Staff actuando mal",
      placeholder:
        "Que harias si consideras que otro Staff esta actuando incorrectamente?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "05 - Manejo de info interna",
      placeholder:
        "Como manejarias informacion interna del equipo de Staff?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "06 - Por que seleccionarte",
      placeholder:
        "Por que deberiamos seleccionarte para el equipo de Soporte?",
      required: true,
      maxLength: 1024,
    },
    {
      label: "06 - Algo mas que anadir",
      placeholder: "Hay algo mas que quieras anadir a tu postulacion?",
      required: false,
      maxLength: 1024,
    },
    {
      label: "Declaracion: Confirmo mi postulacion",
      placeholder:
        "Confirmo que la informacion es verdadera y acepto las normas",
      required: true,
      maxLength: 200,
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
