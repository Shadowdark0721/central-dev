import type { Guild, ThreadChannel } from "discord.js";
import { logger } from "../../logger.js";
import { forumDeleteWarningService } from "../../services.js";
import { aiAssistant } from "./AiAssistantService.js";

type Rubric = { name: string; rule: string };

export const FORUM_RUBRICS: Record<string, Rubric> = {
  "1534738048888082492": {
    name: "portafolio",
    rule: "Mostrar trabajo propio terminado, con capturas o video. No se piden precios ni se busca equipo ni se venden productos.",
  },
  "1534738055389380748": {
    name: "comisiones",
    rule: "Encargo puntual a cambio de pago: alguien pide una tarea concreta o alguien ofrece hacerla por dinero.",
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

type Verdict = {
  veredicto?: string;
  foro?: string;
  confianza?: string;
  motivo?: string;
};

export class ForumClassifierService {
  private readonly autoDelete = process.env.AI_FORUM_AUTODELETE?.trim() === "true";

  async onThreadCreate(thread: ThreadChannel): Promise<void> {
    if (!aiAssistant.classifierEnabled) return;
    const parentId = thread.parentId;
    if (!parentId) return;
    const rubric = FORUM_RUBRICS[parentId];
    if (!rubric) return;
    const guild = thread.guild;
    if (!guild) return;

    const starter = await thread.fetchStarterMessage().catch(() => null);
    const text = (starter?.content ?? "").trim();
    if (text.length < 12) return;

    const others = Object.entries(FORUM_RUBRICS)
      .filter(([id]) => id !== parentId)
      .map(([, entry]) => `- ${entry.name}: ${entry.rule}`)
      .join("\n");

    const user = [
      `Foro actual: ${rubric.name}`,
      `Regla del foro actual: ${rubric.rule}`,
      "Otros foros:",
      others,
      "Texto del post:",
      text.slice(0, 1500),
    ].join("\n");

    let verdict: Verdict;
    try {
      const raw = await aiAssistant.classifyPost(user);
      if (!raw) return;
      verdict = JSON.parse(raw) as Verdict;
    } catch (error) {
      logger.warn({ err: error, threadId: thread.id }, "Fallo la clasificacion del post");
      return;
    }

    const target = String(verdict.foro ?? "").trim().toLowerCase();
    const confidence = String(verdict.confianza ?? "").trim().toLowerCase();
    if (String(verdict.veredicto ?? "").trim().toLowerCase() !== "fuera") return;
    if (confidence !== "alta") return;
    const destinationId = Object.entries(FORUM_RUBRICS).find(
      ([, entry]) => entry.name === target,
    )?.[0];
    if (!destinationId) return;
    if (destinationId === parentId) return;

    logger.info(
      {
        threadId: thread.id,
        from: rubric.name,
        to: target,
        motivo: verdict.motivo,
        autoDelete: this.autoDelete,
      },
      "Post clasificado fuera de lugar",
    );

    if (!this.autoDelete) return;
    await this.applyWarning(guild, thread, rubric.name, target, String(verdict.motivo ?? "foro incorrecto"));
  }

  private async applyWarning(
    guild: Guild,
    thread: ThreadChannel,
    from: string,
    to: string,
    motivo: string,
  ): Promise<void> {
    const ownerId = thread.ownerId;
    if (!ownerId) return;
    if (!aiAssistant.canAct()) return;
    const reason = `${motivo} (va en ${to}, no en ${from})`;
    const id = await forumDeleteWarningService
      .startSystemWarning(guild, thread, ownerId, reason, 1800)
      .catch((error: unknown) => {
        logger.warn({ err: error, threadId: thread.id }, "No se pudo iniciar el aviso automatico");
        return null;
      });
    if (id) aiAssistant.noteAction();
  }
}

export const forumClassifierService = new ForumClassifierService();
