-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "announcementChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationRoleId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationQuestions" JSONB;
ALTER TABLE "Guild" ADD COLUMN "applicationAcceptImageUrl" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationRejectImageUrl" TEXT;

-- AlterTable
ALTER TABLE "TicketReason" ADD COLUMN "isApplication" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ApplicationReviewRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "ApplicationReviewRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationAnnounceRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "ApplicationAnnounceRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reasonId" TEXT,
    "reasonLabel" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "announced" BOOLEAN NOT NULL DEFAULT false,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationReviewRole_guildId_roleId_key" ON "ApplicationReviewRole"("guildId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationAnnounceRole_guildId_roleId_key" ON "ApplicationAnnounceRole"("guildId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "Application_ticketId_key" ON "Application"("ticketId");

-- CreateIndex
CREATE INDEX "Application_guildId_status_idx" ON "Application"("guildId", "status");

-- AddForeignKey
ALTER TABLE "ApplicationReviewRole" ADD CONSTRAINT "ApplicationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationAnnounceRole" ADD CONSTRAINT "ApplicationAnnounceRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
