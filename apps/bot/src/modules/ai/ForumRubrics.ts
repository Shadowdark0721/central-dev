export type ForumRubric = { name: string; rule: string };

export const FORUM_RUBRICS: Record<string, ForumRubric> = {
  "1534738048888082492": {
    name: "portafolio",
    rule: "El autor se ofrece a si mismo para que lo contraten: muestra su trabajo, experiencia, servicios, portafolio, disponibilidad o precios, aunque diga \"comisiones abiertas\". Es la vitrina del que hace el trabajo. No se mueve nunca a comisiones.",
  },
  "1534738055389380748": {
    name: "comisiones",
    rule: "Trabajo puntual y acotado que se paga: el autor pide que alguien le haga algo concreto a cambio de pago, o cobra por un encargo puntual. Solo pago: si es gratis va a ayuda, y si es equipo para un proyecto completo o de largo plazo va a proyectos aunque pague. Si el autor se ofrece a si mismo, va a portafolio.",
  },
  "1534738061643223281": {
    name: "proyectos",
    rule: "Reclutar equipo para un proyecto completo o de largo plazo, con paga o sin paga, o buscar un proyecto al que unirse. Lo que manda es que sea equipo a largo plazo: si es una tarea puntual pagada va a comisiones y si es una tarea puntual gratis va a ayuda.",
  },
  "1534738068106510427": {
    name: "marketplace",
    rule: "Vender o comprar un producto o asset ya hecho, con precio.",
  },
  "1534738029850132621": {
    name: "ayuda",
    rule: "Dudas tecnicas concretas sobre desarrollo, errores o como hacer algo, y pedir que te resuelvan un problema puntual. Tambien pedidos de ayuda gratis o con pago opcional que no llegan a ser una comision paga.",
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

export function forumIdByName(name: string): string | undefined {
  return Object.entries(FORUM_RUBRICS).find(([, entry]) => entry.name === name)?.[0];
}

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
