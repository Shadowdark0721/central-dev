import type { FastifyInstance } from "fastify";
import { authRoutes } from "./auth.js";
import { guildRoutes } from "./guilds.js";
import { reasonRoutes } from "./reasons.js";
import { ticketRoutes } from "./tickets.js";
import { panelRoutes } from "./panel.js";
import { transcriptRoutes } from "./transcripts.js";
import { autoroleRoutes } from "./autoroles.js";
import { resourcesRoutes } from "./resources.js";
import { setupRoutes } from "./setup.js";
import { applicationRoutes } from "./applications.js";
import { suggestionRoutes } from "./suggestions.js";
import { moderationRoutes } from "./moderation.js";
import { reviewRoutes } from "./reviews.js";
import { activityRoutes } from "./activity.js";
import { auditRoutes } from "./audit.js";
import { deletedMessagesRoutes } from "./deletedMessages.js";
import { economyRoutes } from "./economy.js";
import { retentionRoutes } from "./retention.js";
import { backupRoutes } from "./backups.js";
import { communityRoutes } from "./community.js";
import { assetRoutes } from "./assets.js";
import { messagePreviewRoutes } from "./messagePreview.js";
import { devRoutes } from "./dev.js";
import { accessRoutes } from "./access.js";
import { reputationRoutes } from "./reputation.js";

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/health", async () => ({
    status: "ok",
    commit: (process.env.RENDER_GIT_COMMIT ?? "local").slice(0, 7),
    startedAt: new Date(process.uptime() * -1000 + Date.now()).toISOString(),
  }));

  const api = app.register(
    async (instance) => {
      await authRoutes(instance);
      await guildRoutes(instance);
      await reasonRoutes(instance);
      await ticketRoutes(instance);
      await panelRoutes(instance);
      await transcriptRoutes(instance);
      await autoroleRoutes(instance);
      await resourcesRoutes(instance);
      await setupRoutes(instance);
      await applicationRoutes(instance);
      await suggestionRoutes(instance);
      await moderationRoutes(instance);
      await reviewRoutes(instance);
      await activityRoutes(instance);
      await auditRoutes(instance);
      await deletedMessagesRoutes(instance);
      await economyRoutes(instance);
      await retentionRoutes(instance);
      await backupRoutes(instance);
      await communityRoutes(instance);
      await assetRoutes(instance);
      await messagePreviewRoutes(instance);
      await devRoutes(instance);
      await accessRoutes(instance);
      await reputationRoutes(instance);
    },
    { prefix: "/api" },
  );
  await api;
}
