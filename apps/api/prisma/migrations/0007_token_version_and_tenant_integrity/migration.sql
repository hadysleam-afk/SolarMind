-- Two changes that make a promise the application alone could not keep.

-- 1. Signing out must end the session. A token carries the version it was issued with;
--    this column is bumped on sign-out, which retires every token issued before it.
ALTER TABLE "users" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- 2. A reading must not be able to point at another company's panel. The API checks this
--    today, but only a constraint makes it true for every writer, including a direct one.
--    A panel is referenced together with its company, so the pair has to be unique first.
CREATE UNIQUE INDEX "solar_panels_id_orgId_key" ON "solar_panels"("id", "orgId");

ALTER TABLE "measurements" DROP CONSTRAINT "measurements_panelId_fkey";
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_panelId_orgId_fkey"
  FOREIGN KEY ("panelId", "orgId") REFERENCES "solar_panels"("id", "orgId")
  ON DELETE CASCADE ON UPDATE CASCADE;
