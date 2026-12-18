import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, inspectionScope } from '../lib/authorization';
import { renderInspectionReportPdf } from '../lib/pdf/inspectionReport';
import { recommendationsFor } from '../lib/reportRecommendations';

const router = Router();

export const loadInspectionReport = async (orgId: string, inspectionId: string): Promise<any | null> => {
  try {
    const inspection = await prisma.inspection.findFirst({
      where: { id: inspectionId, ...inspectionScope(orgId) },
      include: {
        panel: {
          include: { site: true },
        },
        prediction: true,
        measurements: {
          orderBy: { measuredAt: 'desc' },
          take: 1,
        },
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (!inspection) {
      return null;
    }

    const measurement = inspection.measurements[0] || null;
    const prediction = inspection.prediction;
    const probabilities = prediction ? JSON.parse(prediction.probabilitiesJson || '{}') : {};

    // One action per predicted class, written once in both languages. The English and the
    // Arabic report are built from the same entry, so they cannot drift apart or fall out of
    // step the way two hand-kept lists do.
    const action = recommendationsFor(prediction?.predictedClass);
    const recommendations: string[] = action ? action.en : [];
    const recommendationsAr: string[] = action ? action.ar : [];

    const report = {
      reportId: `REP-${inspection.id.slice(0, 8).toUpperCase()}`,
      generatedAt: new Date().toISOString(),
      inspectionId: inspection.id,
      inspectionDate: inspection.inspectionDate,
      inspector: inspection.user?.name || 'Solar Energy Operations Engineer',
      site: {
        id: inspection.panel.site.id,
        name: inspection.panel.site.name,
        location: inspection.panel.site.location,
        capacityKw: inspection.panel.site.capacityKw,
      },
      panel: {
        id: inspection.panel.id,
        panelCode: inspection.panel.panelCode,
        manufacturer: inspection.panel.manufacturer,
        modelNumber: inspection.panel.modelNumber,
        ratedPowerWatts: inspection.panel.ratedPowerWatts,
        surfaceAreaM2: inspection.panel.surfaceAreaM2,
        tempCoeffPmax: inspection.panel.tempCoeffPmax,
        ratedVmp: inspection.panel.ratedVmp,
        ratedImp: inspection.panel.ratedImp,
        status: inspection.panel.status,
      },
      aiInspection: {
        modelName: prediction?.modelName || 'N/A',
        modelArchitecture: prediction?.modelArchitecture || 'N/A',
        predictedClass: prediction?.predictedClass || 'Unclassified',
        confidencePercent: prediction ? Math.round(prediction.confidence * 1000) / 10 : 0,
        probabilities,
        isMockMode: prediction?.isMock ?? false,
        statusNote: prediction?.statusNote || 'Standard inference',
      },
      physicalTelemetry: measurement
        ? {
            voltageVolts: measurement.voltage,
            currentAmperes: measurement.current,
            irradianceWm2: measurement.irradiance,
            ambientTempC: measurement.ambientTemp,
            cellTempC: measurement.cellTemp,
            electricalPowerWatts: measurement.electricalPower,
            solarInputPowerWatts: measurement.solarInputPower,
            conversionEfficiencyPercent: measurement.efficiencyPercent,
            isSimulated: measurement.isSimulated,
            notes: measurement.notes,
          }
        : null,
      recommendations,
      recommendationsAr,
      notes: inspection.notes || 'No supplemental notes recorded by inspector.',
      notesAr: inspection.notes || 'لا توجد ملاحظات إضافية مسجلة من الفاحص.',
      disclaimer:
        'IMPORTANT LEGAL & ENGINEERING NOTICE: SolarMind AI image predictions and physical computations are provided as automated decision-support indicators. They do not constitute a certified electrical engineering diagnostic or warranty claim authorization. High-voltage photovoltaic systems require physical validation by certified solar technicians.',
    };

    return report;
  } catch {
    return null;
  }
};

// GET /api/v1/reports/inspection/:id
router.get('/inspection/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const report = await loadInspectionReport(req.org!.id, req.params.id);
    if (!report) return notFound(res, 'Inspection record');
    return res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/reports/inspection/:id/pdf?lang=ar|en
router.get('/inspection/:id/pdf', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const lang = req.query.lang === 'ar' ? 'ar' : 'en';
    const report = await loadInspectionReport(req.org!.id, req.params.id);
    if (!report) return notFound(res, 'Inspection record');

    const pdf = await renderInspectionReportPdf({ ...report, organization: { name: req.org!.name } }, lang);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${report.reportId}-${lang}.pdf"`);
    res.setHeader('Content-Length', String(pdf.byteLength));
    return res.end(Buffer.from(pdf));
  } catch (err) {
    next(err);
  }
});

export default router;
