-- The commercial layer: plans, trial state, invoicing, and single-use invitations.
--
-- Nothing here deletes or rewrites a record that already exists. Every company that is
-- live today keeps all of its data and is moved onto a plan with no limits, so the
-- product keeps working the moment this migration lands.

-- 1. Commercial state on the company.
ALTER TABLE "organizations" ADD COLUMN "plan" TEXT NOT NULL DEFAULT 'TRIAL';
ALTER TABLE "organizations" ADD COLUMN "subscriptionStatus" TEXT NOT NULL DEFAULT 'TRIALING';
ALTER TABLE "organizations" ADD COLUMN "trialEndsAt" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "currentPeriodStart" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "currentPeriodEnd" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "requestedPlan" TEXT;
ALTER TABLE "organizations" ADD COLUMN "billingEmail" TEXT;
ALTER TABLE "organizations" ADD COLUMN "billingNote" TEXT;

-- Every company that exists at this point was created before plans existed. It goes to
-- the top plan with no trial clock, so no existing customer is suddenly over a limit.
UPDATE "organizations"
SET "plan" = 'ENTERPRISE',
    "subscriptionStatus" = 'ACTIVE',
    "currentPeriodStart" = CURRENT_TIMESTAMP,
    "currentPeriodEnd" = CURRENT_TIMESTAMP + INTERVAL '1 year';

-- 2. Invitations become single-use tokens with an expiry.
ALTER TABLE "invitations" ADD COLUMN "tokenHash" TEXT;
ALTER TABLE "invitations" ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "invitations" ADD COLUMN "revokedAt" TIMESTAMP(3);
ALTER TABLE "invitations" ADD COLUMN "acceptedByUserId" TEXT;
CREATE UNIQUE INDEX "invitations_tokenHash_key" ON "invitations"("tokenHash");

-- An invitation that was never accepted was only ever an email claim: anybody who
-- registered with that address took the seat. Those invitations are closed, not carried
-- over with a token nobody holds. The company invites again from the Team page.
UPDATE "invitations" SET "expiresAt" = "createdAt" WHERE "acceptedAt" IS NULL;

-- 3. Invoices: what a company owes, issued by us and paid by transfer.
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'DUE',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");
CREATE UNIQUE INDEX "invoices_orgId_periodStart_plan_key" ON "invoices"("orgId", "periodStart", "plan");
CREATE INDEX "invoices_orgId_idx" ON "invoices"("orgId");

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_orgId_fkey"
    FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
