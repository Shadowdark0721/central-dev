import { panelService } from "./services.js";

export interface PanelSyncResult {
  ok: boolean;
  reason?: string;
}

export async function syncPanel(guildId: string): Promise<PanelSyncResult> {
  return panelService.sync(guildId);
}
