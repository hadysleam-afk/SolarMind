import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, inspectionScope } from '../lib/authorization';
import { renderInspectionReportPdf } from '../lib/pdf/inspectionReport';
import { recommendationsFor } from '../lib/reportRecommendations';
import { DEFAULT_NOCT, cellTemperature, expectedPowerWatts } from '../lib/economics';
import { readStoredImage } from '../lib/uploads';

const router = Router();

/** An IANA zone the runtime understands, or nothing. */
const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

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

    // What the module should have made at these conditions, from the module's own data sheet
    // and the same NOCT model the physics lab uses. Without it the report prints a measured
    // wattage next to a conversion efficiency and no way to see that the pair is impossible:
    // 540 W on a 440 W module reads as a fact instead of as a suspect reading.
    const panel = inspection.panel;
    const cellTemp =
      measurement === null
        ? null
        : measurement.cellTemp ?? cellTemperature(measurement.ambientTemp, measurement.irradiance, DEFAULT_NOCT);
    const expectedW =
      measurement && typeof panel.ratedPowerWatts === 'number' && typeof panel.tempCoeffPmax === 'number'
        ? expectedPowerWatts(panel.ratedPowerWatts, panel.tempCoeffPmax, measurement.irradiance, cellTemp as number)
        : null;
    const performanceRatio =
      measurement && expectedW !== null && expectedW > 0 ? measurement.electricalPower / expectedW : null;
    const moduleEfficiencyPercent =
      typeof panel.surfaceAreaM2 === 'number' && panel.surfaceAreaM2 > 0
        ? (panel.ratedPowerWatts / (panel.surfaceAreaM2 * 1000)) * 100
        : null;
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
      imagePath: inspection.imagePath,
      imageFilename: inspection.originalFilename,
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
            // The cell temperature the derating was worked out at, whether it was measured or
            // estimated from ambient and irradiance by the NOCT model.
            cellTempUsedC: cellTemp,
            expectedPowerWatts: expectedW === null ? null : Math.round(expectedW * 100) / 100,
            performanceRatio: performanceRatio === null ? null : Math.round(performanceRatio * 1000) / 1000,
            moduleEfficiencyPercent:
              moduleEfficiencyPercent === null ? null : Math.round(moduleEfficiencyPercent * 100) / 100,
            // 25.0 °C is the column default: the app fills it in when the inspector leaves the
            // field empty, so a reading at exactly that value may be an assumption, not a
            // measurement, and the report says so instead of printing it as fact.
            // Rows written before the flag existed fall back to the column default, which the app
            // filled in when the field was left empty.
            ambientTempIsDefault: measurement.ambientTempAssumed === true || measurement.ambientTemp === 25,
            prAboveRange: performanceRatio !== null && performanceRatio > 1.05,
            efficiencyAboveModule:
              moduleEfficiencyPercent !== null && measurement.efficiencyPercent > moduleEfficiencyPercent + 0.5,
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

    // The screen prints the timestamps in the inspector's own zone. The server runs in UTC,
    // so the paper takes the zone the browser sends instead of printing a second, shifted time.
    const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
    const timeZone = tz && isTimeZone(tz) ? tz : undefined;

    // The photo is the evidence the rest of the report describes; without it the record does
    // not support a warranty claim. The upload directory is cleared by a redeploy, so the copy
    // stored with the record is the one that lasts.
    const onDisk = readStoredImage(report.imagePath);
    const stored = onDisk
      ? null
      : await prisma.inspectionImage.findUnique({ where: { inspectionId: report.inspectionId } });
    const image = onDisk ?? (stored ? { data: Buffer.from(stored.data), mime: stored.mime } : null);

    const pdf = await renderInspectionReportPdf(
      { ...report, organization: { name: req.org!.name } },
      lang,
      { timeZone, image }
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${report.reportId}-${lang}.pdf"`);
    res.setHeader('Content-Length', String(pdf.byteLength));
    return res.end(Buffer.from(pdf));
  } catch (err) {
    next(err);
  }
});


/** A CSV cell: quoted when it holds a comma, a quote or a newline; quotes doubled. */
const csvCell = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * GET /api/v1/reports/corrections.csv
 *
 * Every prediction a technician corrected, with the model's own answer beside it. This is the
 * file a retraining run starts from, so it carries the image path and both classes.
 */
router.get('/corrections.csv', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const rows = await prisma.prediction.findMany({
      where: { reviewStatus: 'CORRECTED', inspection: { orgId: req.org!.id } },
      include: {
        inspection: {
          select: {
            id: true,
            imagePath: true,
            panel: { select: { panelCode: true } },
            site: { select: { name: true } },
          },
        },
      },
      orderBy: { reviewedAt: 'desc' },
      take: 5000,
    });

    const header = [
      'inspection_id',
      'panel_code',
      'site',
      'image_path',
      'predicted_class',
      'confidence',
      'corrected_class',
      'review_note',
      'reviewed_at',
    ].join(',');

    const body = rows
      .map(r =>
        [
          r.inspection.id,
          r.inspection.panel?.panelCode,
          r.inspection.site?.name,
          r.inspection.imagePath,
          r.predictedClass,
          r.confidence,
          r.reviewedClass,
          r.reviewNote,
          r.reviewedAt ? r.reviewedAt.toISOString() : '',
        ]
          .map(csvCell)
          .join(',')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="solarmind-corrections.csv"');
    return res.send(`${header}\n${body}${body ? '\n' : ''}`);
  } catch (err) {
    next(err);
  }
});

export default router;
