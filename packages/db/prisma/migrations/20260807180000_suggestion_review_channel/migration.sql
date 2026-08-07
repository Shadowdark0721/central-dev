-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "suggestionReviewChannelId" TEXT;

-- AlterTable
ALTER TABLE "Suggestion" ADD COLUMN "reviewMessageId" TEXT;
