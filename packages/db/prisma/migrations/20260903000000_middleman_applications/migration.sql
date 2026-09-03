ALTER TABLE "Guild" ADD COLUMN "middlemanApplicationsOpen" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Guild" ADD COLUMN "middlemanApplicationRoleId" TEXT;
CREATE TABLE "MiddlemanApplicationReviewRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "MiddlemanApplicationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "MiddlemanApplicationAnnounceRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "MiddlemanApplicationAnnounceRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MiddlemanApplicationReviewRole_guildId_roleId_key" ON "MiddlemanApplicationReviewRole"("guildId", "roleId");
CREATE UNIQUE INDEX "MiddlemanApplicationAnnounceRole_guildId_roleId_key" ON "MiddlemanApplicationAnnounceRole"("guildId", "roleId");
