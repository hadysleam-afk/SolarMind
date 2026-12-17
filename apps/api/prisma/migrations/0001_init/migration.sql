-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ENGINEER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solar_sites" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "capacityKw" DOUBLE PRECISION NOT NULL,
    "installationDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "solar_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solar_panels" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "panelCode" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "modelNumber" TEXT NOT NULL,
    "ratedPowerWatts" DOUBLE PRECISION NOT NULL DEFAULT 400.0,
    "ratedVmp" DOUBLE PRECISION NOT NULL DEFAULT 41.0,
    "ratedImp" DOUBLE PRECISION NOT NULL DEFAULT 9.76,
    "ratedVoc" DOUBLE PRECISION NOT NULL DEFAULT 49.5,
    "ratedIsc" DOUBLE PRECISION NOT NULL DEFAULT 10.3,
    "surfaceAreaM2" DOUBLE PRECISION NOT NULL DEFAULT 1.95,
    "tempCoeffPmax" DOUBLE PRECISION NOT NULL DEFAULT -0.38,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "solar_panels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspections" (
    "id" TEXT NOT NULL,
    "panelId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inspectionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "imagePath" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "predictions" (
    "id" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "modelArchitecture" TEXT NOT NULL,
    "predictedClass" TEXT NOT NULL,
    "classIndex" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "probabilitiesJson" TEXT NOT NULL,
    "inferenceTimeMs" DOUBLE PRECISION NOT NULL,
    "isMock" BOOLEAN NOT NULL DEFAULT false,
    "statusNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "predictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measurements" (
    "id" TEXT NOT NULL,
    "panelId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "voltage" DOUBLE PRECISION NOT NULL,
    "current" DOUBLE PRECISION NOT NULL,
    "irradiance" DOUBLE PRECISION NOT NULL,
    "ambientTemp" DOUBLE PRECISION NOT NULL DEFAULT 25.0,
    "cellTemp" DOUBLE PRECISION,
    "electricalPower" DOUBLE PRECISION NOT NULL,
    "solarInputPower" DOUBLE PRECISION NOT NULL,
    "efficiencyPercent" DOUBLE PRECISION NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_records" (
    "id" TEXT NOT NULL,
    "panelId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actionTaken" TEXT NOT NULL,
    "findings" TEXT,
    "resolvedStatus" TEXT NOT NULL DEFAULT 'RESOLVED',
    "maintenanceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_versions" (
    "id" TEXT NOT NULL,
    "modelKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "architecture" TEXT NOT NULL,
    "reportedValAccuracy" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "weightsFile" TEXT NOT NULL,
    "isLoaded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "solar_panels_panelCode_key" ON "solar_panels"("panelCode");

-- CreateIndex
CREATE UNIQUE INDEX "predictions_inspectionId_key" ON "predictions"("inspectionId");

-- CreateIndex
CREATE UNIQUE INDEX "model_versions_modelKey_key" ON "model_versions"("modelKey");

-- AddForeignKey
ALTER TABLE "solar_sites" ADD CONSTRAINT "solar_sites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solar_panels" ADD CONSTRAINT "solar_panels_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "solar_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "solar_panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "solar_panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "inspections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "solar_panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

