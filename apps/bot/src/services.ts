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
import { EconomyService } from "./modules/economy/EconomyService.js";
import { DailyService } from "./modules/economy/DailyService.js";
import { WorkService } from "./modules/economy/WorkService.js";
import { ShopService } from "./modules/economy/ShopService.js";

export type { ModerationAction } from "./modules/moderation/ModerationService.js";

export const applicationService = new ApplicationService();

export const suggestionService = new SuggestionService();

export const suggestionSetupService = new SuggestionSetupService();

export const moderationService = new ModerationService();

export const reviewService = new ReviewService();

export const welcomeService = new WelcomeService();

export const messageLogService = new MessageLogService();

export const activityService = new ActivityService();

export const economyService = new EconomyService();

export const dailyService = new DailyService(economyService);

export const workService = new WorkService(economyService);

export const shopService = new ShopService(economyService);

export const ticketService = new TicketService(
  new TranscriptService(),
  applicationService,
  reviewService,
);

export const panelService = new PanelService(ticketService);

export const setupService = new SetupService(panelService);

export const joinRoleService = new JoinRoleService();

export const reactionRoleService = new ReactionRoleService();
