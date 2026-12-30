-- Human review of a model prediction. The model's answer stays untouched; the technician's
-- decision is stored beside it, so the pair can be exported and used for retraining.
ALTER TABLE "predictions"
  ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "reviewedClass" TEXT,
  ADD COLUMN "reviewedByUserId" TEXT,
  ADD COLUMN "reviewNote" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "needsReview" BOOLEAN NOT NULL DEFAULT false;

-- Existing predictions get the same rule new ones do: below the threshold means a human
-- should look before anyone acts on it.
UPDATE "predictions" SET "needsReview" = true WHERE "confidence" < 0.6;

CREATE INDEX "predictions_needsReview_idx" ON "predictions"("needsReview");
CREATE INDEX "predictions_reviewStatus_idx" ON "predictions"("reviewStatus");
