-- Two changes that make a promise the application alone could not keep.

-- 1. Signing out must end the session. A token carries the version it was issued with;
--    this column is bumped on sign-out, which retires every token issued before it.
ALTER TABLE "users" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- 2. A reading must not be able to point at another company's panel. The API checks this
--    today, but only a constraint makes it true for every writer, including a direct one.
--    A panel is referenced together with its company, so the pair has to be unique first.
CREATE UNIQUE INDEX IF NOT EXISTS "solar_panels_id_orgId_key" ON "solar_panels"("id", "orgId");

ALTER TABLE "measurements" DROP CONSTRAINT IF EXISTS "measurements_panelId_fkey";
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_panelId_orgId_fkey"
  FOREIGN KEY ("panelId", "orgId") REFERENCES "solar_panels"("id", "orgId")
  ON DELETE CASCADE ON UPDATE CASCADE
  -- NOT VALID: every new or changed row is checked from now on, while rows written before
  -- this migration are left alone. Checking them here would fail the whole deploy if even
  -- one old row crossed companies, and the fix for that is a data decision, not a schema
  -- one. Once the existing rows are known to be clean, run:
  --   ALTER TABLE "measurements" VALIDATE CONSTRAINT "measurements_panelId_orgId_fkey";
  -- and the constraint becomes total. This query lists any rows that would block it:
  --   SELECT m.id FROM measurements m JOIN solar_panels p ON p.id = m."panelId"
  --    WHERE p."orgId" <> m."orgId";
  NOT VALID;
