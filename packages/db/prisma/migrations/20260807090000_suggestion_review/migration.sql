-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "suggestionPanelMessageId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "suggestionReviewEnabled" BOOLEAN NOT NULL DEFAULT false;
