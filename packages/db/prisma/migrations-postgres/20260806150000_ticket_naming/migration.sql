-- AlterTable
ALTER TABLE "TicketReason" ADD COLUMN "ticketCounter" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TicketReason" ADD COLUMN "ticketCycle" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN "reasonId" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "cycle" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
DROP INDEX "Ticket_guildId_number_key";
CREATE UNIQUE INDEX "Ticket_guildId_reasonId_cycle_number_key" ON "Ticket"("guildId", "reasonId", "cycle", "number");
CREATE INDEX "Ticket_guildId_reasonId_status_idx" ON "Ticket"("guildId", "reasonId", "status");
