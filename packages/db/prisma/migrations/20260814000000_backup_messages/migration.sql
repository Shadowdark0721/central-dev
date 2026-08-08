-- AlterTable
ALTER TABLE "GuildBackup" ADD COLUMN "includeMessages" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "GuildBackup" ADD COLUMN "iconBase64" TEXT;
ALTER TABLE "GuildBackup" ADD COLUMN "iconContentType" TEXT;
ALTER TABLE "GuildBackup" ADD COLUMN "structureJson" TEXT NOT NULL DEFAULT '{}';
