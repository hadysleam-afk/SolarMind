-- Whether the ambient temperature on a reading was measured or filled in by the app.
-- A report that prints an assumption as a measurement is a false record, and the value
-- alone cannot say which it is: 28 °C is both a plausible reading and the studio's default.
ALTER TABLE "measurements" ADD COLUMN "ambientTempAssumed" BOOLEAN NOT NULL DEFAULT false;
