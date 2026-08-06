import { TicketService } from "./modules/tickets/TicketService.js";
import { PanelService } from "./modules/tickets/PanelService.js";
import { TranscriptService } from "./modules/tickets/TranscriptService.js";
import { SetupService } from "./modules/setup/SetupService.js";
import { JoinRoleService } from "./modules/autoroles/JoinRoleService.js";
import { ReactionRoleService } from "./modules/autoroles/ReactionRoleService.js";
import { ApplicationService } from "./modules/applications/ApplicationService.js";

export const applicationService = new ApplicationService();

export const ticketService = new TicketService(
  new TranscriptService(),
  applicationService,
);

export const panelService = new PanelService(ticketService);

export const setupService = new SetupService(panelService);

export const joinRoleService = new JoinRoleService();

export const reactionRoleService = new ReactionRoleService();
