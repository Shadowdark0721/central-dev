import type { Guild, ThreadChannel } from "discord.js";
import { logger } from "../../logger.js";
import { forumDeleteWarningService } from "../../services.js";
import { aiAssistant } from "./AiAssistantService.js";
import { FORUM_RUBRICS } from "./ForumRubrics.js";

export { FORUM_RUBRICS } from "./ForumRubrics.js";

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
    const files = starter?.attachments.size ?? 0;
    const embeds = starter?.embeds.length ?? 0;
    if (text.length < 12 && files === 0 && embeds === 0) return;

    const others = Object.entries(FORUM_RUBRICS)
      .filter(([id]) => id !== parentId)
      .map(([, entry]) => `- ${entry.name}: ${entry.rule}`)
      .join("\n");

    const user = [
      `Foro actual: ${rubric.name}`,
      `Regla del foro actual: ${rubric.rule}`,
      "Otros foros:",
      others,
      `Titulo del post: ${thread.name}`,
      `Adjuntos: ${files} archivos, ${embeds} embeds`,
      "Texto del post:",
      text.slice(0, 1500) || "(sin texto)",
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
