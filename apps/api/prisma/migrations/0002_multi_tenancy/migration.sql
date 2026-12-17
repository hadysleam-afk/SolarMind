-- Multi-tenancy: organizations, memberships, invitations, and an orgId on every
-- company-owned table.
--
-- Expand and contract in one migration: add the columns as nullable, move the data
-- that exists today into one organization owned by hadysleam@gmail.com, then make
-- the columns NOT NULL so no future row can exist without a company.

CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "memberships" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TECHNICIAN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "invitations" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TECHNICIAN',
    "invitedByUserId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "memberships_userId_key" ON "memberships"("userId");
CREATE UNIQUE INDEX "memberships_orgId_userId_key" ON "memberships"("orgId", "userId");
CREATE INDEX "memberships_orgId_idx" ON "memberships"("orgId");
CREATE UNIQUE INDEX "invitations_orgId_email_key" ON "invitations"("orgId", "email");
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

ALTER TABLE "solar_sites" ADD COLUMN "orgId" TEXT;
ALTER TABLE "solar_panels" ADD COLUMN "orgId" TEXT;
ALTER TABLE "inspections" ADD COLUMN "orgId" TEXT;
ALTER TABLE "measurements" ADD COLUMN "orgId" TEXT;
ALTER TABLE "maintenance_records" ADD COLUMN "orgId" TEXT;

-- The organization that owns everything that already exists.
INSERT INTO "organizations" ("id", "name", "createdAt", "updatedAt")
SELECT '00000000-0000-4000-8000-000000000001', 'Hady Sleam', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "users");

-- Its owner is hadysleam@gmail.com; anyone else who already has an account joins as
-- an engineer so no existing login is left without a company.
INSERT INTO "memberships" ("id", "userId", "orgId", "role", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text,
       u."id",
       '00000000-0000-4000-8000-000000000001',
       CASE WHEN lower(u."email") = 'hadysleam@gmail.com' THEN 'OWNER' ELSE 'ENGINEER' END,
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
FROM "users" u;

UPDATE "solar_sites" SET "orgId" = '00000000-0000-4000-8000-000000000001' WHERE "orgId" IS NULL;
UPDATE "solar_panels" p SET "orgId" = s."orgId" FROM "solar_sites" s WHERE p."siteId" = s."id" AND p."orgId" IS NULL;
UPDATE "inspections" i SET "orgId" = p."orgId" FROM "solar_panels" p WHERE i."panelId" = p."id" AND i."orgId" IS NULL;
UPDATE "measurements" m SET "orgId" = p."orgId" FROM "solar_panels" p WHERE m."panelId" = p."id" AND m."orgId" IS NULL;
UPDATE "maintenance_records" r SET "orgId" = p."orgId" FROM "solar_panels" p WHERE r."panelId" = p."id" AND r."orgId" IS NULL;

ALTER TABLE "solar_sites" ALTER COLUMN "orgId" SET NOT NULL;
ALTER TABLE "solar_panels" ALTER COLUMN "orgId" SET NOT NULL;
ALTER TABLE "inspections" ALTER COLUMN "orgId" SET NOT NULL;
ALTER TABLE "measurements" ALTER COLUMN "orgId" SET NOT NULL;
ALTER TABLE "maintenance_records" ALTER COLUMN "orgId" SET NOT NULL;

CREATE INDEX "solar_sites_orgId_idx" ON "solar_sites"("orgId");
CREATE INDEX "solar_panels_orgId_idx" ON "solar_panels"("orgId");
CREATE INDEX "inspections_orgId_idx" ON "inspections"("orgId");
CREATE INDEX "measurements_orgId_idx" ON "measurements"("orgId");
CREATE INDEX "maintenance_records_orgId_idx" ON "maintenance_records"("orgId");

ALTER TABLE "memberships" ADD CONSTRAINT "memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "solar_sites" ADD CONSTRAINT "solar_sites_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "solar_panels" ADD CONSTRAINT "solar_panels_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
