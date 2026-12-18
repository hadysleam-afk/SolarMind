import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, inspectionScope } from '../lib/authorization';
import { renderInspectionReportPdf } from '../lib/pdf/inspectionReport';

const router = Router();

/** The action each predicted class calls for, in both languages. */
const RECOMMENDATIONS: Record<string, { en: string; ar: string }> = {
  Clean: {
    en: 'Module operating under clean surface conditions. Maintain standard bi-monthly visual survey schedule.',
    ar: 'اللوح يعمل بسطح نظيف. حافظ على الفحص البصري الدوري كل شهرين.',
  },
  'Bird-Drop': {
    en: 'Localized organic fouling detected. Schedule manual soft-brush washing to prevent localized hot-spot cell stress.',
    ar: 'اتساخ عضوي موضعي. اعمل غسيل يدوي بفرشاة ناعمة لمنع إجهاد الخلية موضعيًا.',
  },
  Dusty: {
    en: 'Uniform particulate soiling layer identified. Automated or manual array wash recommended when soiling losses exceed threshold.',
    ar: 'طبقة غبار منتظمة على السطح. يوصى بغسيل المصفوفة عند تجاوز الفقد الحد المقبول.',
  },
  'Snow-Covered': {
    en: 'Severe cryogenic snow accumulation. Monitor natural snow shed or use non-abrasive snow rake if ambient temperature remains below freezing.',
    ar: 'تراكم ثلج كثيف. راقب سقوط الثلج طبيعيًا أو استخدم ممسحة غير كاشطة لو الحرارة تحت الصفر.',
  },
  'Electrical-Damage': {
    en: 'CRITICAL: Potential internal hot-spot, bypass diode failure, or string mismatch detected. Perform on-site thermal imaging and string IV tracer audit before re-energizing.',
    ar: 'حرج: احتمال نقطة ساخنة أو تلف دايوود تجاوز أو عدم توافق في السلسلة. اعمل تصوير حراري وفحص منحنى التيار والجهد قبل إعادة التوصيل.',
  },
  'Physical-Damage': {
    en: 'CRITICAL: Mechanical glass fracture or delamination observed. Disconnect and replace module to prevent moisture ingress, corrosion, and ground fault safety hazards.',
    ar: 'حرج: كسر في الزجاج أو انفصال طبقات. افصل اللوح واستبدله لمنع تسرب الرطوبة والتآكل ومخاطر الأرضي.',
  },
};


/**
 * One inspection report, assembled once. The JSON endpoint and the PDF endpoint both
 * read from here, so the paper and the screen always show the same numbers.
 */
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
    const action = prediction ? RECOMMENDATIONS[prediction.predictedClass] : undefined;
    const recommendations: string[] = action ? [action.en] : [];
    const recommendationsAr: string[] = action ? [action.ar] : [];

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
