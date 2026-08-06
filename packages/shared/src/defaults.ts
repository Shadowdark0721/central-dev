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
    label: "Ayuda API",
    description: "Consultas sobre la API y sus endpoints.",
    emoji: "🔌",
  },
  {
    label: "Ayuda Frontend/Web",
    description: "Problemas o dudas sobre el dashboard y el frontend.",
    emoji: "🎨",
  },
  {
    label: "Base de Datos",
    description: "Consultas sobre esquema, migraciones o datos.",
    emoji: "🗄️",
  },
  {
    label: "Despliegue/Deploy",
    description: "Problemas con builds, Render o el pipeline.",
    emoji: "🚀",
  },
  {
    label: "Accesos y Permisos",
    description: "Roles, permisos o acceso a canales.",
    emoji: "🔑",
  },
  {
    label: "Pago/Billing",
    description: "Facturacion, planes o recibos.",
    emoji: "💳",
  },
  {
    label: "Otro",
    description: "Cualquier cosa que no encaje en las demas.",
    emoji: "❓",
  },
];
