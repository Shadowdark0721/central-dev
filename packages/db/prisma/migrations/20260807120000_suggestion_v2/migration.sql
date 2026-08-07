-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "suggestionPanelChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "suggestionDmEnabled" BOOLEAN NOT NULL DEFAULT false;
