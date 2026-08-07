import { TicketService } from "./modules/tickets/TicketService.js";
import { PanelService } from "./modules/tickets/PanelService.js";
import { TranscriptService } from "./modules/tickets/TranscriptService.js";
import { SetupService } from "./modules/setup/SetupService.js";
import { JoinRoleService } from "./modules/autoroles/JoinRoleService.js";
import { ReactionRoleService } from "./modules/autoroles/ReactionRoleService.js";
import { ApplicationService } from "./modules/applications/ApplicationService.js";
import { SuggestionService } from "./modules/suggestions/SuggestionService.js";
import { SuggestionSetupService } from "./modules/suggestions/SuggestionSetupService.js";
import { ModerationService } from "./modules/moderation/ModerationService.js";
import { ReviewService } from "./modules/reviews/ReviewService.js";
import { WelcomeService } from "./modules/welcome/WelcomeService.js";
import { MessageLogService } from "./modules/messageLog/MessageLogService.js";
import { ActivityService } from "./modules/activity/ActivityService.js";

export type { ModerationAction } from "./modules/moderation/ModerationService.js";

export const applicationService = new ApplicationService();

export const suggestionService = new SuggestionService();

export const suggestionSetupService = new SuggestionSetupService();

export const moderationService = new ModerationService();

export const reviewService = new ReviewService();

export const welcomeService = new WelcomeService();

export const messageLogService = new MessageLogService();

export const activityService = new ActivityService();

export const ticketService = new TicketService(
  new TranscriptService(),
  applicationService,
  reviewService,
);

export const panelService = new PanelService(ticketService);

export const setupService = new SetupService(panelService);

export const joinRoleService = new JoinRoleService();

export const reactionRoleService = new ReactionRoleService();
