CREATE TABLE "AiPermission" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "grantedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiPermission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AiPermission_guildId_userId_capability_key" ON "AiPermission"("guildId", "userId", "capability");
CREATE INDEX "AiPermission_guildId_capability_idx" ON "AiPermission"("guildId", "capability");

CREATE TABLE "AiStickerNote" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "stickerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiStickerNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AiStickerNote_guildId_stickerId_key" ON "AiStickerNote"("guildId", "stickerId");

ALTER TABLE "AiPermission" ADD CONSTRAINT "AiPermission_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiStickerNote" ADD CONSTRAINT "AiStickerNote_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
