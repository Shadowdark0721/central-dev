-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "announcementChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationAcceptImageUrl" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationQuestions" JSONB;
ALTER TABLE "Guild" ADD COLUMN "applicationRejectImageUrl" TEXT;
ALTER TABLE "Guild" ADD COLUMN "applicationRoleId" TEXT;

-- CreateTable
CREATE TABLE "ApplicationReviewRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ApplicationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ApplicationAnnounceRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "ApplicationAnnounceRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reasonId" TEXT,
    "reasonLabel" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" DATETIME,
    "announced" BOOLEAN NOT NULL DEFAULT false,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Application_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_TicketReason" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "emoji" TEXT,
    "roleId" TEXT,
    "categoryId" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isApplication" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "ticketCounter" INTEGER NOT NULL DEFAULT 0,
    "ticketCycle" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TicketReason_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TicketReason" ("categoryId", "createdAt", "description", "emoji", "enabled", "guildId", "id", "label", "roleId", "sortOrder", "ticketCounter", "ticketCycle", "updatedAt") SELECT "categoryId", "createdAt", "description", "emoji", "enabled", "guildId", "id", "label", "roleId", "sortOrder", "ticketCounter", "ticketCycle", "updatedAt" FROM "TicketReason";
DROP TABLE "TicketReason";
ALTER TABLE "new_TicketReason" RENAME TO "TicketReason";
CREATE INDEX "TicketReason_guildId_idx" ON "TicketReason"("guildId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationReviewRole_guildId_roleId_key" ON "ApplicationReviewRole"("guildId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationAnnounceRole_guildId_roleId_key" ON "ApplicationAnnounceRole"("guildId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "Application_ticketId_key" ON "Application"("ticketId");

-- CreateIndex
CREATE INDEX "Application_guildId_status_idx" ON "Application"("guildId", "status");
