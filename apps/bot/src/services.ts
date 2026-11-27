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
import { BoostService } from "./modules/boost/BoostService.js";
import { MessageLogService } from "./modules/messageLog/MessageLogService.js";
import { ActivityService } from "./modules/activity/ActivityService.js";
import { EconomyService } from "./modules/economy/EconomyService.js";
import { DailyService } from "./modules/economy/DailyService.js";
import { WorkService } from "./modules/economy/WorkService.js";
import { ShopService } from "./modules/economy/ShopService.js";
import { GifEngine } from "./modules/economy/GifEngine.js";
import { MinigameEngine } from "./modules/economy/MinigameEngine.js";
import { coinflipGame } from "./modules/economy/games/CoinflipGame.js";
import { diceGame } from "./modules/economy/games/DiceGame.js";
import { higherLowerGame } from "./modules/economy/games/HigherLowerGame.js";
import { crashGame } from "./modules/economy/games/CrashGame.js";
import { minesGame } from "./modules/economy/games/MinesGame.js";
import { blackjackGame } from "./modules/economy/games/BlackjackGame.js";
import { rouletteGame } from "./modules/economy/games/RouletteGame.js";
import { fishingGame } from "./modules/economy/games/FishingGame.js";
import { triviaGame } from "./modules/economy/games/TriviaGame.js";
import { dungeonGame } from "./modules/economy/games/DungeonGame.js";
import { BusinessService } from "./modules/economy/BusinessService.js";
import { LeaderboardService } from "./modules/economy/LeaderboardService.js";
import { GiveawayService } from "./modules/retention/GiveawayService.js";
import { DailyQuestService } from "./modules/retention/DailyQuestService.js";
import { AchievementService } from "./modules/retention/AchievementService.js";
import { SeasonalEventService } from "./modules/retention/SeasonalEventService.js";
import { BackupService } from "./modules/backups/BackupService.js";
import { BackupScheduleService } from "./modules/backups/BackupScheduleService.js";
import { XpService } from "./modules/levels/XpService.js";
import { AutomodService } from "./modules/automod/AutomodService.js";
import { PollService } from "./modules/polls/PollService.js";
import { TagService } from "./modules/tags/TagService.js";
import { AppealService } from "./modules/appeals/AppealService.js";
import { VoiceCounterService } from "./modules/voiceCounters/VoiceCounterService.js";
import { ForcedNickService } from "./modules/moderation/ForcedNickService.js";
import { ForcedMuteService } from "./modules/moderation/ForcedMuteService.js";
import { ForcedForumService } from "./modules/moderation/ForcedForumService.js";
import { ForumPurgeService } from "./modules/moderation/ForumPurgeService.js";
import { ForumDeleteWarningService } from "./modules/moderation/ForumDeleteWarningService.js";
import { MessageMonitorService } from "./modules/moderation/MessageMonitorService.js";
import { GhostPingService } from "./modules/moderation/GhostPingService.js";
import { OwnerChatModerationService } from "./modules/moderation/OwnerChatModerationService.js";
import { config } from "./env.js";
import { BanVoteService } from "./modules/moderation/BanVoteService.js";
import { DeletedMessagesService } from "./modules/deletedMessages/DeletedMessageService.js";
import { ReputationService } from "./modules/reputation/ReputationService.js";

export type { ModerationAction } from "./modules/moderation/ModerationService.js";

export const applicationService = new ApplicationService();

export const suggestionService = new SuggestionService();

export const suggestionSetupService = new SuggestionSetupService();

export const moderationService = new ModerationService();

export const banVoteService = new BanVoteService(moderationService);

export const forcedNickService = new ForcedNickService();

export const forcedMuteService = new ForcedMuteService();

export { tempBanService } from "./modules/moderation/TempBanService.js";

export const forcedForumService = new ForcedForumService();

export const forumPurgeService = new ForumPurgeService();

export const forumDeleteWarningService = new ForumDeleteWarningService();

export const messageMonitorService = new MessageMonitorService();

export const ghostPingService = new GhostPingService();

export const ownerChatModerationService = new OwnerChatModerationService({
  moderationService,
  forcedMuteService,
  ghostPingService,
  messageMonitorService,
  strictReplies: config.antiPingStrict,
  antiPingEnabled: config.antiPingEnabled,
});

export const reviewService = new ReviewService();

export const welcomeService = new WelcomeService();

export const boostService = new BoostService();

export const messageLogService = new MessageLogService();

export const activityService = new ActivityService();

export const economyService = new EconomyService();

export const dailyService = new DailyService(economyService);

export const workService = new WorkService(economyService);

export const shopService = new ShopService(economyService);

export const gifEngine = new GifEngine(process.env.GIPHY_API_KEY);

export const businessService = new BusinessService(economyService);

export const leaderboardService = new LeaderboardService(economyService);

export const gameManager = new MinigameEngine(economyService, gifEngine);

gameManager.register(coinflipGame);
gameManager.register(diceGame);
gameManager.register(higherLowerGame);
gameManager.register(crashGame);
gameManager.register(minesGame);
gameManager.register(blackjackGame);
gameManager.register(rouletteGame);
gameManager.register(fishingGame);
gameManager.register(triviaGame);
gameManager.register(dungeonGame);

export const reputationService = new ReputationService();

export { communityFeedService } from "./modules/community/feed.js";

export const ticketService = new TicketService(
  new TranscriptService(),
  applicationService,
  reviewService,
  reputationService,
);

reviewService.setCloseHandler(async (guild, channel, actor) => {
  await ticketService.finalizeClose(guild, channel, actor, "review");
});

export const panelService = new PanelService(ticketService);

export const setupService = new SetupService(panelService);

export const joinRoleService = new JoinRoleService();

export const reactionRoleService = new ReactionRoleService();

export const giveawayService = new GiveawayService(economyService);

export const dailyQuestService = new DailyQuestService(economyService);

export const achievementService = new AchievementService(economyService);

export const seasonalEventService = new SeasonalEventService(leaderboardService);

export const backupService = new BackupService();

export const backupScheduleService = new BackupScheduleService(backupService);

export const xpService = new XpService();

export const automodService = new AutomodService();

export const pollService = new PollService();

export const tagService = new TagService();

export const voiceCounterService = new VoiceCounterService();

export const appealService = new AppealService(ticketService);

export const deletedMessagesService = new DeletedMessagesService();
