import type { Guild, Message, ThreadChannel } from "discord.js";
import { EmbedBuilder } from "discord.js";
import { logger } from "../../logger.js";
import { forumDeleteWarningService } from "../../services.js";
import { aiAssistant } from "./AiAssistantService.js";
import { FORUM_RUBRICS, buildClassifierPayload, type ForumPostBody } from "./ForumRubrics.js";

export { FORUM_RUBRICS } from "./ForumRubrics.js";

type Verdict = {
  veredicto?: string;
  foro?: string;
  confianza?: string;
  motivo?: string;
  pago?: string;
  precio_justo?: string;
};

export type { Verdict };

type PostBody = ForumPostBody;

const PAYMENT_WINDOW_SECONDS = 3600;
const DODGE_WINDOW_SECONDS = 300;
const REVIEW_COOLDOWN_MS = 20000;
const MAX_REVIEWS = 8;
const PAYMENT_FORUM = "comisiones";

export class ForumClassifierService {
  private readonly autoDelete = process.env.AI_FORUM_AUTODELETE?.trim() === "true";
  private readonly warnOnly = process.env.AI_FORUM_WARN_ONLY?.trim() === "true";
  private readonly reviews = new Map<string, { at: number; count: number }>();
  private readonly advised = new Set<string>();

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

    const verdict = await this.classify(rubric.name, rubric.rule, parentId, thread.name, {
      text,
      files,
      embeds,
    });
    if (!verdict) return;

    if (rubric.name === PAYMENT_FORUM) {
      if (await this.handlePayment(guild, thread, verdict)) return;
    }
    await this.handleWrongForum(guild, thread, rubric.name, verdict);
  }

  async revalidate(thread: ThreadChannel, dry = false): Promise<Verdict | null> {
    if (!aiAssistant.classifierEnabled) return null;
    const parentId = thread.parentId;
    if (!parentId) return null;
    const rubric = FORUM_RUBRICS[parentId];
    if (!rubric) return null;
    const guild = thread.guild;
    if (!guild) return null;

    const post = await this.readPost(thread, thread.ownerId ?? "");
    if (!post.text && post.files === 0 && post.embeds === 0) return null;

    const verdict = await this.classify(rubric.name, rubric.rule, parentId, thread.name, post);
    if (!verdict) return null;
    if (dry) return verdict;

    if (rubric.name === PAYMENT_FORUM) {
      if (await this.handlePayment(guild, thread, verdict)) return verdict;
    }
    await this.handleWrongForum(guild, thread, rubric.name, verdict);
    return verdict;
  }

  async onPosterMessage(message: Message): Promise<void> {
    if (!this.autoDelete) return;
    if (!aiAssistant.classifierEnabled) return;
    if (!message.guild || message.author.bot) return;
    if (!message.channel.isThread()) return;
    const thread = message.channel;
    const parentId = thread.parentId;
    if (!parentId) return;
    const rubric = FORUM_RUBRICS[parentId];
    if (!rubric || rubric.name !== PAYMENT_FORUM) return;

    const warning = await forumDeleteWarningService.activePaymentWarning(
      message.guild.id,
      thread.id,
      message.author.id,
    );
    if (!warning) return;

    const state = this.reviews.get(warning.id) ?? { at: 0, count: 0 };
    if (Date.now() - state.at < REVIEW_COOLDOWN_MS) return;
    if (state.count >= MAX_REVIEWS) return;
    this.reviews.set(warning.id, { at: Date.now(), count: state.count + 1 });

    const post = await this.readPost(thread, message.author.id);
    const verdict = await this.classify(
      rubric.name,
      rubric.rule,
      parentId,
      thread.name,
      post,
    );
    if (!verdict) return;

    const pago = this.token(verdict.pago);
    const justo = this.token(verdict.precio_justo);
    const motivo = String(verdict.motivo ?? "").trim() || "sin detalle";

    if (pago === "gratis" || justo === "no") {
      this.reviews.delete(warning.id);
      await forumDeleteWarningService.escalateToDodge(
        warning.id,
        `No es una comision real: ${motivo}`,
        DODGE_WINDOW_SECONDS,
      );
      return;
    }
    if (pago === "declarado" && justo === "si") {
      this.reviews.delete(warning.id);
      await forumDeleteWarningService.cancelByPoster(
        warning.id,
        message.author.id,
        `Aclaro el pago: ${motivo}`,
      );
    }
  }

  private async handleWrongForum(
    guild: Guild,
    thread: ThreadChannel,
    from: string,
    verdict: Verdict,
  ): Promise<boolean> {
    const target = this.token(verdict.foro);
    const confidence = this.token(verdict.confianza);
    if (this.token(verdict.veredicto) !== "fuera") return false;
    if (confidence !== "alta") return false;
    const destinationId = Object.entries(FORUM_RUBRICS).find(
      ([, entry]) => entry.name === target,
    )?.[0];
    if (!destinationId) return false;
    if (destinationId === thread.parentId) return false;

    logger.info(
      {
        threadId: thread.id,
        from,
        to: target,
        motivo: verdict.motivo,
        autoDelete: this.autoDelete,
      },
      "Post clasificado fuera de lugar",
    );
    if (!this.autoDelete) {
      if (this.warnOnly) await this.sendAdvisory(thread, from, target, verdict);
      return true;
    }

    await this.startWarning(
      guild,
      thread,
      "FORUM",
      `${String(verdict.motivo ?? "foro incorrecto")} (va en ${target}, no en ${from})`,
      1800,
    );
    return true;
  }

  private async sendAdvisory(
    thread: ThreadChannel,
    from: string,
    target: string,
    verdict: Verdict,
  ): Promise<void> {
    const ownerId = thread.ownerId;
    if (!ownerId) return;
    const key = `${thread.id}:${target}`;
    if (this.advised.has(key)) return;
    this.advised.add(key);

    const motivo = String(verdict.motivo ?? "").trim();
    const embed = new EmbedBuilder()
      .setColor(0xf0b232)
      .setTitle("Post fuera de foro")
      .setDescription(
        `<@${ownerId}>, este post va en el foro de ${target}, no en ${from}.` +
          (motivo ? `\nMotivo: ${motivo}.` : "") +
          "\nEste aviso no borra nada: solo indica donde corresponde publicarlo.",
      )
      .setTimestamp(new Date());

    await thread
      .send({ embeds: [embed], allowedMentions: { users: [ownerId] } })
      .catch((error: unknown) => {
        logger.warn({ err: error, threadId: thread.id }, "No se pudo enviar el aviso de foro");
      });
  }

  private async handlePayment(
    guild: Guild,
    thread: ThreadChannel,
    verdict: Verdict,
  ): Promise<boolean> {
    if (!this.autoDelete) return false;
    const pago = this.token(verdict.pago);
    const justo = this.token(verdict.precio_justo);
    const motivo = String(verdict.motivo ?? "").trim() || "sin detalle";

    if (pago === "gratis" || justo === "no") {
      await this.startWarning(
        guild,
        thread,
        "DODGE",
        `No es una comision real: ${motivo}`,
        DODGE_WINDOW_SECONDS,
      );
      return true;
    }
    if (pago === "sin_monto" || (pago === "declarado" && justo !== "si")) {
      await this.startWarning(
        guild,
        thread,
        "PAYMENT",
        `Falta el monto: ${motivo}`,
        PAYMENT_WINDOW_SECONDS,
      );
      return true;
    }
    return false;
  }

  private async startWarning(
    guild: Guild,
    thread: ThreadChannel,
    kind: "FORUM" | "PAYMENT" | "DODGE",
    reason: string,
    durationSeconds: number,
  ): Promise<void> {
    const ownerId = thread.ownerId;
    if (!ownerId) return;
    if (!aiAssistant.canAct()) return;
    const id = await forumDeleteWarningService
      .startSystemWarning(guild, thread, ownerId, reason, durationSeconds, { kind })
      .catch((error: unknown) => {
        logger.warn({ err: error, threadId: thread.id }, "No se pudo iniciar el aviso automatico");
        return null;
      });
    if (id) aiAssistant.noteAction();
  }

  private async classify(
    forumName: string,
    forumRule: string,
    parentId: string,
    threadName: string,
    post: PostBody,
  ): Promise<Verdict | null> {
    const user = buildClassifierPayload(forumName, forumRule, parentId, threadName, post);

    try {
      const raw = await aiAssistant.classifyPost(user);
      if (!raw) return null;
      return JSON.parse(raw) as Verdict;
    } catch (error) {
      logger.warn({ err: error, threadName }, "Fallo la clasificacion del post");
      return null;
    }
  }

  private async readPost(thread: ThreadChannel, ownerId: string): Promise<PostBody> {
    const messages = await thread.messages.fetch({ limit: 10 }).catch(() => null);
    if (!messages) return { text: "", files: 0, embeds: 0 };
    const ordered = [...messages.values()]
      .filter((message) => !ownerId || message.author.id === ownerId)
      .sort((a, b) => a.createdTimestamp - b.createdTimestamp);
    const text = ordered
      .map((message) => message.content.trim())
      .filter((line) => line.length > 0)
      .join("\n");
    return {
      text,
      files: ordered.reduce((total, message) => total + message.attachments.size, 0),
      embeds: ordered.reduce((total, message) => total + message.embeds.length, 0),
    };
  }

  private token(value: unknown): string {
    return String(value ?? "").trim().toLowerCase();
  }
}

export const forumClassifierService = new ForumClassifierService();
