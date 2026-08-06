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
