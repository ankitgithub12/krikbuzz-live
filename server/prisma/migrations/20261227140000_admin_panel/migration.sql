-- AlterTable
ALTER TABLE "User" ADD COLUMN "mutedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "ballIntervalMs" INTEGER;
