-- A reading is a field record, not a by-product of a calculation.
--
-- The physics service can be asleep when an inspector uploads. Until now the measurement
-- was only written when that service answered, so the voltage, current, irradiance and
-- ambient temperature the inspector typed were silently lost. The calculated columns
-- become nullable, and the reading says whether its maths ran.

ALTER TABLE "measurements" ALTER COLUMN "electricalPower" DROP NOT NULL;
ALTER TABLE "measurements" ALTER COLUMN "solarInputPower" DROP NOT NULL;
ALTER TABLE "measurements" ALTER COLUMN "efficiencyPercent" DROP NOT NULL;

ALTER TABLE "measurements" ADD COLUMN "expectedPowerWatts" DOUBLE PRECISION;
ALTER TABLE "measurements" ADD COLUMN "performanceRatio" DOUBLE PRECISION;
ALTER TABLE "measurements" ADD COLUMN "calculationStatus" TEXT NOT NULL DEFAULT 'COMPUTED';
ALTER TABLE "measurements" ADD COLUMN "calculationNote" TEXT;

-- Every measurement that exists was written by a successful calculation.
UPDATE "measurements" SET "calculationStatus" = 'COMPUTED' WHERE "calculationStatus" IS NULL;
