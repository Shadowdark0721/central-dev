import { panelService } from "./services.js";

export interface PanelSyncResult {
  ok: boolean;
  reason?: string;
  action?: "edited" | "sent" | "republished";
  reasonCount?: number;
  messageId?: string;
}

export async function syncPanel(guildId: string): Promise<PanelSyncResult> {
  return panelService.sync(guildId);
}

export async function republishPanel(guildId: string): Promise<PanelSyncResult> {
  return panelService.republish(guildId);
}
