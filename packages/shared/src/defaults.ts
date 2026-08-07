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
