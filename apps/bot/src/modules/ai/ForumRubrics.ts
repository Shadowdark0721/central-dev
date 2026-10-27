export type ForumRubric = { name: string; rule: string };

export const FORUM_RUBRICS: Record<string, ForumRubric> = {
  "1534738048888082492": {
    name: "portafolio",
    rule: "Mostrar trabajo propio ya terminado o la propia experiencia, con capturas, video, ejemplos o adjuntos. Puede incluir precios, disponibilidad y contacto. Solo va a comisiones si no muestra trabajo ni adjuntos y unicamente ofrece hacer encargos.",
  },
  "1534738055389380748": {
    name: "comisiones",
    rule: "Ofrecer hacer un trabajo a cambio de pago, o pedir que alguien lo haga. Debe decir cuanto se paga: monto y moneda (Robux, USD o porcentaje). Si no dice monto, o si el monto es una miseria para el trabajo pedido, no es una comision real: va a ayuda con pago opcional. Si es gratis, va a ayuda. No es para vitrinas de trabajo terminado.",
  },
  "1534738061643223281": {
    name: "proyectos",
    rule: "Reclutar equipo para un proyecto completo o de largo plazo, con paga o sin paga. Tambien buscar un proyecto al que unirse.",
  },
  "1534738068106510427": {
    name: "marketplace",
    rule: "Vender o comprar un producto o asset ya hecho, con precio.",
  },
  "1534738029850132621": {
    name: "ayuda",
    rule: "Dudas tecnicas concretas sobre desarrollo, errores o como hacer algo. Tambien pedidos de ayuda gratis o con pago opcional que no llegan a ser una comision paga.",
  },
  "1541694008898883584": {
    name: "tutoriales",
    rule: "Guias y tutoriales paso a paso que ensenan algo.",
  },
  "1534738074226000023": {
    name: "recursos",
    rule: "Compartir assets, plugins, plantillas o documentacion para descargar o consultar.",
  },
  "1535045787074035833": {
    name: "promo-juegos",
    rule: "Promocionar un juego propio de Roblox, con link y capturas.",
  },
};

export const MAIN_FORUMS = ["portafolio", "comisiones", "proyectos"];

export type ForumPostBody = { text: string; files: number; embeds: number };

export function buildClassifierPayload(
  forumName: string,
  forumRule: string,
  parentId: string,
  threadName: string,
  post: ForumPostBody,
): string {
  const others = Object.entries(FORUM_RUBRICS)
    .filter(([id]) => id !== parentId)
    .map(([, entry]) => `- ${entry.name}: ${entry.rule}`)
    .join("\n");

  return [
    `Foro actual: ${forumName}`,
    `Regla del foro actual: ${forumRule}`,
    "Otros foros:",
    others,
    `Titulo del post: ${threadName}`,
    `Adjuntos: ${post.files} archivos, ${post.embeds} embeds`,
    "Texto del post:",
    post.text.slice(0, 1500) || "(sin texto)",
  ].join("\n");
}
