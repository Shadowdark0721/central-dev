-- CreateTable
CREATE TABLE "EconomyConfig" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "currencyName" TEXT NOT NULL DEFAULT 'monedas',
    "currencyEmoji" TEXT,
    "gemName" TEXT NOT NULL DEFAULT 'gemas',
    "gemEmoji" TEXT,
    "dailyCoins" INTEGER NOT NULL DEFAULT 250,
    "dailyStreakBonus" INTEGER NOT NULL DEFAULT 50,
    "workCooldownMs" INTEGER NOT NULL DEFAULT 3600000,
    "workMin" INTEGER NOT NULL DEFAULT 50,
    "workMax" INTEGER NOT NULL DEFAULT 250,
    "startingBalance" INTEGER NOT NULL DEFAULT 100,
    "startingGems" INTEGER NOT NULL DEFAULT 0,
    "transferTaxPercent" INTEGER NOT NULL DEFAULT 2,
    "maxWallet" INTEGER NOT NULL DEFAULT 1000000,
    "maxBank" INTEGER NOT NULL DEFAULT 5000000,
    "leaderboardPeriod" TEXT NOT NULL DEFAULT 'WEEKLY',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EconomyConfig_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyUser" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wallet" INTEGER NOT NULL DEFAULT 0,
    "bank" INTEGER NOT NULL DEFAULT 0,
    "gems" INTEGER NOT NULL DEFAULT 0,
    "totalEarned" INTEGER NOT NULL DEFAULT 0,
    "totalSpent" INTEGER NOT NULL DEFAULT 0,
    "totalWagered" INTEGER NOT NULL DEFAULT 0,
    "totalWon" INTEGER NOT NULL DEFAULT 0,
    "dailyStreak" INTEGER NOT NULL DEFAULT 0,
    "lastDailyAt" DATETIME,
    "lastWorkAt" DATETIME,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "dungeonLevel" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EconomyUser_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT,
    "type" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'COINS',
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "meta" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EconomyItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceCoins" INTEGER NOT NULL DEFAULT 0,
    "priceGems" INTEGER NOT NULL DEFAULT 0,
    "sellPrice" INTEGER NOT NULL DEFAULT 0,
    "rarity" TEXT NOT NULL DEFAULT 'COMMON',
    "category" TEXT NOT NULL DEFAULT 'CONSUMABLE',
    "roleId" TEXT,
    "effect" JSONB,
    "stock" INTEGER,
    "maxOwned" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EconomyItem_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyInventory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "EconomyInventory_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "EconomyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyGameConfig" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "minBet" INTEGER NOT NULL DEFAULT 10,
    "maxBet" INTEGER NOT NULL DEFAULT 10000,
    "houseEdgePercent" INTEGER NOT NULL DEFAULT 3,
    CONSTRAINT "EconomyGameConfig_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GameSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "userId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "betCoins" INTEGER NOT NULL DEFAULT 0,
    "betGems" INTEGER NOT NULL DEFAULT 0,
    "state" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME
);

-- CreateTable
CREATE TABLE "GameRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "bet" INTEGER NOT NULL,
    "payout" INTEGER NOT NULL,
    "net" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EconomyJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minPay" INTEGER NOT NULL,
    "maxPay" INTEGER NOT NULL,
    "minLevel" INTEGER NOT NULL DEFAULT 1,
    "cooldownMs" INTEGER NOT NULL DEFAULT 3600000,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EconomyJob_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyBusinessDefinition" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "baseCost" INTEGER NOT NULL,
    "basePayout" INTEGER NOT NULL,
    "payoutIntervalMs" INTEGER NOT NULL,
    "maxLevel" INTEGER NOT NULL DEFAULT 5,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EconomyBusinessDefinition_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyBusiness" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "lastPayoutAt" DATETIME,
    "nextPayoutAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EconomyBusiness_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "EconomyUser" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EconomyBusiness_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "EconomyBusinessDefinition" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyFish" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "minLength" INTEGER NOT NULL,
    "maxLength" INTEGER NOT NULL,
    "baseValue" INTEGER NOT NULL,
    "weight" JSONB,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EconomyFish_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FishCatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fishId" TEXT NOT NULL,
    "length" INTEGER NOT NULL,
    "weight" REAL,
    "soldFor" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FishCatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "EconomyUser" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FishCatch_fishId_fkey" FOREIGN KEY ("fishId") REFERENCES "EconomyFish" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EconomyTriviaQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "answerIndex" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL DEFAULT 'MEDIUM',
    "reward" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EconomyTriviaQuestion_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "EconomyConfig" ("guildId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "EconomyConfig_guildId_key" ON "EconomyConfig"("guildId");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyUser_guildId_userId_key" ON "EconomyUser"("guildId", "userId");

-- CreateIndex
CREATE INDEX "EconomyUser_guildId_level_idx" ON "EconomyUser"("guildId", "level");

-- CreateIndex
CREATE INDEX "EconomyTransaction_guildId_userId_createdAt_idx" ON "EconomyTransaction"("guildId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "EconomyTransaction_guildId_createdAt_idx" ON "EconomyTransaction"("guildId", "createdAt");

-- CreateIndex
CREATE INDEX "EconomyTransaction_guildId_type_idx" ON "EconomyTransaction"("guildId", "type");

-- CreateIndex
CREATE INDEX "EconomyItem_guildId_idx" ON "EconomyItem"("guildId");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyInventory_guildId_userId_itemId_key" ON "EconomyInventory"("guildId", "userId", "itemId");

-- CreateIndex
CREATE INDEX "EconomyInventory_guildId_userId_idx" ON "EconomyInventory"("guildId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyGameConfig_guildId_game_key" ON "EconomyGameConfig"("guildId", "game");

-- CreateIndex
CREATE INDEX "GameSession_guildId_status_expiresAt_idx" ON "GameSession"("guildId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "GameRecord_guildId_userId_createdAt_idx" ON "GameRecord"("guildId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "GameRecord_guildId_createdAt_idx" ON "GameRecord"("guildId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyJob_guildId_name_key" ON "EconomyJob"("guildId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyBusinessDefinition_guildId_name_key" ON "EconomyBusinessDefinition"("guildId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyBusiness_guildId_ownerId_definitionId_key" ON "EconomyBusiness"("guildId", "ownerId", "definitionId");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyFish_guildId_name_key" ON "EconomyFish"("guildId", "name");

-- CreateIndex
CREATE INDEX "FishCatch_guildId_userId_createdAt_idx" ON "FishCatch"("guildId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "EconomyTriviaQuestion_guildId_category_idx" ON "EconomyTriviaQuestion"("guildId", "category");
