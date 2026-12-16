-- Replace participant age with a DD/MM/YYYY birthday, add passport photo fields,
-- and add the competition-level leaderboard photo visibility toggle.

-- AlterTable
ALTER TABLE "Competition" ADD COLUMN "showParticipantPhotos" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Participant" DROP COLUMN "age",
ADD COLUMN "birthday" TEXT,
ADD COLUMN "photoKey" TEXT,
ADD COLUMN "photoUpdatedAt" TIMESTAMP(3);
