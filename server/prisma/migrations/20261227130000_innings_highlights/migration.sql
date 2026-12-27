-- AlterTable
ALTER TABLE "Innings" ADD COLUMN "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[];
