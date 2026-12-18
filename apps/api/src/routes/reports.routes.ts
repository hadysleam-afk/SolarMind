import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, inspectionScope } from '../lib/authorization';
import { renderInspectionReportPdf } from '../lib/pdf/inspectionReport';

const router = Router();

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

    // The same actions in Arabic, so an Arabic report is not half English.
    const RECOMMENDATIONS_AR: Record<string, string> = {
      Clean: 'اللوح يعمل بسطح نظيف. حافظ على الفحص البصري الدوري كل شهرين.',
      'Bird-Drop': 'اتساخ عضوي موضعي. اعمل غسيل يدوي بفرشاة ناعمة لمنع إجهاد الخلية موضعيًا.',
      Dusty: 'طبقة غبار منتظمة على السطح. يوصى بغسيل المصفوفة عند تجاوز الفقد الحد المقبول.',
      'Snow-Covered': 'تراكم ثلج كثيف. راقب سقوط الثلج طبيعيًا أو استخدم ممسحة غير كاشطة لو الحرارة تحت الصفر.',
      'Electrical-Damage': 'حرج: احتمال نقطة ساخنة أو تلف دايوود تجاوز أو عدم توافق في السلسلة. اعمل تصوير حراري وفحص منحنى التيار والجهد قبل إعادة التوصيل.',
      'Physical-Damage': 'حرج: كسر في الزجاج أو انفصال طبقات. افصل اللوح واستبدله لمنع تسرب الرطوبة والتآكل ومخاطر الأرضي.',
    };
    const recommendationsAr: string[] = prediction ? [RECOMMENDATIONS_AR[prediction.predictedClass] || RECOMMENDATIONS_AR.Clean] : [];

    // Generate formal engineering recommendations based on class and physical metrics
    let recommendations: string[] = [];
    if (prediction) {
      switch (prediction.predictedClass) {
        case 'Clean':
          recommendations.push('Module operating under clean surface conditions. Maintain standard bi-monthly visual survey schedule.');
          break;
        case 'Bird-Drop':
          recommendations.push('Localized organic fouling detected. Schedule manual soft-brush washing to prevent localized hot-spot cell stress.');
          break;
        case 'Dusty':
          recommendations.push('Uniform particulate soiling layer identified. Automated or manual array wash recommended when soiling losses exceed threshold.');
          break;
        case 'Snow-Covered':
          recommendations.push('Severe cryogenic snow accumulation. Monitor natural snow shed or use non-abrasive snow rake if ambient temperature remains below freezing.');
          break;
        case 'Electrical-Damage':
          recommendations.push('CRITICAL: Potential internal hot-spot, bypass diode failure, or string mismatch detected. Perform on-site thermal imaging and string IV tracer audit before re-energizing.');
          break;
        case 'Physical-Damage':
          recommendations.push('CRITICAL: Mechanical glass fracture or delamination observed. Disconnect and replace module to prevent moisture ingress, corrosion, and ground fault safety hazards.');
          break;
      }
    }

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
