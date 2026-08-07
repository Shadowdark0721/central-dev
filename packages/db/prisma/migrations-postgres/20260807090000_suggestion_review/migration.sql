-- AlterEnum
ALTER TYPE "SuggestionStatus" ADD VALUE 'IN_REVIEW';

-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "suggestionPanelMessageId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "suggestionReviewEnabled" BOOLEAN NOT NULL DEFAULT false;
