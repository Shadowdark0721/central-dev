ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "middlemanApplicationsOpen" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Guild" ADD COLUMN IF NOT EXISTS "middlemanApplicationRoleId" TEXT;
CREATE TABLE IF NOT EXISTS "MiddlemanApplicationReviewRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "MiddlemanApplicationReviewRole_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "MiddlemanApplicationAnnounceRole" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "MiddlemanApplicationAnnounceRole_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MiddlemanApplicationReviewRole_guildId_roleId_key" ON "MiddlemanApplicationReviewRole"("guildId", "roleId");
CREATE UNIQUE INDEX IF NOT EXISTS "MiddlemanApplicationAnnounceRole_guildId_roleId_key" ON "MiddlemanApplicationAnnounceRole"("guildId", "roleId");
ALTER TABLE "MiddlemanApplicationReviewRole" ADD CONSTRAINT "MiddlemanApplicationReviewRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MiddlemanApplicationAnnounceRole" ADD CONSTRAINT "MiddlemanApplicationAnnounceRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
