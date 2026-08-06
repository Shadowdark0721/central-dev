-- AlterTable
ALTER TABLE "ReactionRoleMessage" ADD COLUMN "embedColor" INTEGER;

-- AlterTable
ALTER TABLE "TicketMessage" ADD COLUMN "attachmentUrls" JSONB;
ALTER TABLE "TicketMessage" ADD COLUMN "authorAvatarUrl" TEXT;
ALTER TABLE "TicketMessage" ADD COLUMN "authorName" TEXT;
