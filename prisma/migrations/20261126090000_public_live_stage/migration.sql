-- Public live stage access: toggle the public card button and store its 6-character code.
ALTER TABLE "Competition" ADD COLUMN "publicLiveStage" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Competition" ADD COLUMN "liveStageCode" TEXT;
