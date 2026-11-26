-- Live stage is internal only: the public visibility flag is removed for good.
ALTER TABLE "Competition" DROP COLUMN "publicLiveStage";

-- Judged flag and per-attempt reopening support.
ALTER TABLE "Participant"
    ADD COLUMN "isJudged" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "judgedAt" TIMESTAMP(3),
    ADD COLUMN "reopenedAt" TIMESTAMP(3);

-- List filtering / leaderboard reads.
CREATE INDEX "Participant_competitionId_status_idx" ON "Participant"("competitionId", "status");
CREATE INDEX "Participant_competitionId_groupId_isJudged_idx" ON "Participant"("competitionId", "groupId", "isJudged");
CREATE INDEX "JudgeScore_participantId_idx" ON "JudgeScore"("participantId");

-- Existing participants whose judges had all submitted are considered judged.
UPDATE "Participant" p
SET "isJudged" = TRUE, "judgedAt" = NOW()
WHERE (SELECT COUNT(*) FROM "JudgeScore" s WHERE s."participantId" = p."id") > 0
  AND (
        SELECT COUNT(*) FROM "JudgeAssignment" a
        JOIN "User" u ON u."id" = a."userId"
        WHERE a."competitionId" = p."competitionId"
          AND a."isActive" = TRUE
          AND u."isActive" = TRUE
      ) > 0
  AND (SELECT COUNT(*) FROM "JudgeScore" s WHERE s."participantId" = p."id") >= (
        SELECT COUNT(*) FROM "JudgeAssignment" a
        JOIN "User" u ON u."id" = a."userId"
        WHERE a."competitionId" = p."competitionId"
          AND a."isActive" = TRUE
          AND u."isActive" = TRUE
      );
