-- AlterTable
ALTER TABLE "CmsContact" ALTER COLUMN "id" SET DEFAULT 'default';

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "createdById" TEXT;

-- AlterTable
ALTER TABLE "JudgeAssignment" ADD COLUMN     "canManageContent" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "createdById" TEXT;

-- CreateIndex
CREATE INDEX "Group_competitionId_createdById_idx" ON "Group"("competitionId", "createdById");

-- CreateIndex
CREATE INDEX "Question_competitionId_createdById_idx" ON "Question"("competitionId", "createdById");

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
