import type { ApplicationQuestionDTO } from "./types.js";

export interface DefaultTicketReason {
  label: string;
  description: string;
  emoji: string;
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
    label: "Otro",
    description: "Cualquier cosa que no encaje en las demas.",
    emoji: "❓",
  },
];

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
