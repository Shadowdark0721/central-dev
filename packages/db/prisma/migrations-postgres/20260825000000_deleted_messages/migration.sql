CREATE TABLE IF NOT EXISTS "DeletedMessage" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'SINGLE',
    "bulkCount" INTEGER,
    "authorId" TEXT,
    "authorName" TEXT,
    "authorAvatarUrl" TEXT,
    "deletedById" TEXT,
    "deletedByName" TEXT,
    "deletedByAvatarUrl" TEXT,
    "content" TEXT,
    "attachmentsJson" JSONB,
    "embedsJson" JSONB,
    "stickersJson" JSONB,
    "messageCreatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "saved" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "DeletedMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DeletedMessage_guildId_createdAt_idx" ON "DeletedMessage"("guildId", "createdAt");

CREATE INDEX IF NOT EXISTS "DeletedMessage_guildId_channelId_createdAt_idx" ON "DeletedMessage"("guildId", "channelId", "createdAt");

CREATE INDEX IF NOT EXISTS "DeletedMessage_guildId_authorId_createdAt_idx" ON "DeletedMessage"("guildId", "authorId", "createdAt");

CREATE INDEX IF NOT EXISTS "DeletedMessage_saved_idx" ON "DeletedMessage"("saved");

ALTER TABLE "DeletedMessage" ADD CONSTRAINT "DeletedMessage_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
