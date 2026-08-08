export interface ChannelOverwriteSnapshot {
  id: string;
  type: number;
  allow: string;
  deny: string;
}

export interface GuildChannelStyle {
  categoryName: string;
  panelName: string;
  panelTopic: string | null;
  panelOverwrites: ChannelOverwriteSnapshot[];
  transcriptName: string;
  transcriptTopic: string | null;
  transcriptOverwrites: ChannelOverwriteSnapshot[];
  ticketNameTemplate: string | null;
  ticketOverwrites: ChannelOverwriteSnapshot[] | null;
  suggestionCategoryName?: string;
  suggestionPanelName?: string;
  suggestionPanelTopic?: string | null;
  suggestionPanelOverwrites?: ChannelOverwriteSnapshot[];
  suggestionName?: string;
  suggestionTopic?: string | null;
  suggestionOverwrites?: ChannelOverwriteSnapshot[];
  suggestionReviewName?: string;
  suggestionReviewTopic?: string | null;
  suggestionReviewOverwrites?: ChannelOverwriteSnapshot[];
  logsName?: string;
  logsTopic?: string | null;
  logsOverwrites?: ChannelOverwriteSnapshot[];
  activityAnnounceName?: string;
  activityAnnounceTopic?: string | null;
  activityAnnounceOverwrites?: ChannelOverwriteSnapshot[];
  capturedAt: string;
}
