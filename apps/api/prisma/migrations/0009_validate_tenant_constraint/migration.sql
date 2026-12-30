-- 0007 added the composite tenant key as NOT VALID so the deploy would not block on
-- rows written before it existed. New and changed rows have been checked since then;
-- this validates the constraint against the rows that came before, so the guarantee
-- covers the whole table rather than everything from 0007 onwards.
--
-- VALIDATE CONSTRAINT only reads the table under a SHARE UPDATE EXCLUSIVE lock: reads
-- and writes continue while it runs, and on a consistent table it is a metadata change.
ALTER TABLE "measurements" VALIDATE CONSTRAINT "measurements_panelId_orgId_fkey";
