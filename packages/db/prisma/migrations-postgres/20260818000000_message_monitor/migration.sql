CREATE TABLE IF NOT EXISTS "MessageMonitor" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MessageMonitor_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'MessageMonitor_guildId_fkey'
    ) THEN
        ALTER TABLE "MessageMonitor"
            ADD CONSTRAINT "MessageMonitor_guildId_fkey"
            FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "MessageMonitor_guildId_userId_key" ON "MessageMonitor"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "MessageMonitor_guildId_idx" ON "MessageMonitor"("guildId");
CREATE INDEX IF NOT EXISTS "MessageMonitor_userId_idx" ON "MessageMonitor"("userId");
