CREATE TABLE IF NOT EXISTS "GhostPing" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GhostPing_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'GhostPing_guildId_fkey'
    ) THEN
        ALTER TABLE "GhostPing"
            ADD CONSTRAINT "GhostPing_guildId_fkey"
            FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "GhostPing_guildId_userId_key" ON "GhostPing"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "GhostPing_guildId_idx" ON "GhostPing"("guildId");
CREATE INDEX IF NOT EXISTS "GhostPing_userId_idx" ON "GhostPing"("userId");
