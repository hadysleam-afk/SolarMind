-- What electricity and cleaning cost a site, in the customer's own currency.
-- Every column here is customer input; the calculation reads it and never invents it.

CREATE TABLE "site_economics" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "pricePerKwh" DOUBLE PRECISION NOT NULL,
    "cleaningCostPerVisit" DOUBLE PRECISION NOT NULL,
    "specificYieldKwhPerKwpPerDay" DOUBLE PRECISION,
    "soilingRatePerDay" DOUBLE PRECISION,
    "currentIntervalDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "site_economics_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "site_economics_siteId_key" ON "site_economics"("siteId");
CREATE INDEX "site_economics_orgId_idx" ON "site_economics"("orgId");

ALTER TABLE "site_economics" ADD CONSTRAINT "site_economics_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "solar_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "site_economics" ADD CONSTRAINT "site_economics_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
