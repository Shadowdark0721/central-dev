export type ForumRubric = { name: string; rule: string };

export const FORUM_RUBRICS: Record<string, ForumRubric> = {
  "1534738048888082492": {
    name: "portafolio",
    rule: "Mostrar trabajo propio ya terminado o la propia experiencia, con capturas, video, ejemplos o adjuntos. Puede incluir precios, disponibilidad y contacto. Solo va a comisiones si no muestra trabajo ni adjuntos y unicamente ofrece hacer encargos.",
  },
  "1534738055389380748": {
    name: "comisiones",
    rule: "Ofrecer hacer un trabajo a cambio de pago, o pedir que alguien lo haga. Es para encargos, no para vitrinas de trabajo terminado.",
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
    rule: "Dudas tecnicas concretas sobre desarrollo, errores o como hacer algo.",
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

export function forumIdByName(name: string): string | null {
  const entry = Object.entries(FORUM_RUBRICS).find(([, rubric]) => rubric.name === name);
  return entry ? entry[0] : null;
}
