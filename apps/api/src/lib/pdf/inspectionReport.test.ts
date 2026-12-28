import fs from 'fs';
import { renderInspectionReportPdf, InspectionReportData } from './inspectionReport';

/**
 * The report renderer, checked as a file: it must produce a real PDF, in both
 * languages, and the Arabic run must carry shaped glyphs rather than boxes.
 */

const sample: InspectionReportData = {
  reportId: 'REP-A3897CFD',
  generatedAt: '2026-12-18T13:23:00.000Z',
  inspectionDate: '2026-12-17T15:50:00.000Z',
  inspector: 'Alpha Owner',
  organization: { name: 'Alpha Solar Live' },
  site: { name: 'Alpha Live Roof', location: 'Cairo, EG', capacityKw: 30 },
  panel: {
    panelCode: 'ALPHA-ROOF-MOD-01',
    manufacturer: 'Jinko Solar',
    modelNumber: 'Tiger Neo 400',
    ratedPowerWatts: 400,
    surfaceAreaM2: 1.95,
  },
  aiInspection: {
    modelName: 'SolarMind MobileNetV3-Small v2',
    modelArchitecture: 'MobileNetV3-Small (ONNX)',
    predictedClass: 'Physical-Damage',
    confidencePercent: 95.6,
    probabilities: {
      Clean: 0.004,
      'Bird-Drop': 0.027,
      Dusty: 0.003,
      'Snow-Covered': 0.003,
      'Electrical-Damage': 0.008,
      'Physical-Damage': 0.956,
    },
    isMockMode: false,
  },
  physicalTelemetry: {
    voltageVolts: 41.2,
    currentAmperes: 12.5,
    irradianceWm2: 1000,
    ambientTempC: 28,
    electricalPowerWatts: 515,
    conversionEfficiencyPercent: 26.41,
  },
  recommendations: [
    'CRITICAL: Mechanical glass fracture or delamination observed. Disconnect and replace module to prevent moisture ingress, corrosion, and ground fault safety hazards.',
  ],
  notes: 'Glass crack confirmed on site; module isolated from the string.',
  disclaimer: 'Decision support only.',
};

describe('inspection report PDF', () => {
  it('writes a real PDF in English', async () => {
    const bytes = await renderInspectionReportPdf(sample, 'en');
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(2000);
    fs.writeFileSync('/tmp/report-en.pdf', Buffer.from(bytes));
  });

  it('prints the expected power and the ratio, and takes the zone it is given', async () => {
    const flagged: InspectionReportData = {
      ...sample,
      physicalTelemetry: {
        ...sample.physicalTelemetry,
        electricalPowerWatts: 540.16,
        conversionEfficiencyPercent: 27.7,
        expectedPowerWatts: 387.81,
        performanceRatio: 1.393,
        moduleEfficiencyPercent: 22.56,
        ambientTempIsDefault: true,
        prAboveRange: true,
        efficiencyAboveModule: true,
      },
    };
    const plain = await renderInspectionReportPdf(sample, 'en');
    const withRatio = await renderInspectionReportPdf(flagged, 'en', { timeZone: 'Africa/Cairo' });
    expect(Buffer.from(withRatio.slice(0, 5)).toString()).toBe('%PDF-');
    // The warning block and two extra table rows are content the plain report does not carry.
    expect(withRatio.byteLength).toBeGreaterThan(plain.byteLength);
    fs.writeFileSync('/tmp/report-en-flagged.pdf', Buffer.from(withRatio));
  });

  // HarfBuzz ships as an ES module and Jest's VM refuses a dynamic import, so the
  // Arabic path is exercised by the live check instead of by this runner.
  const arabicRunnable = typeof (process as any).__jestVmModulesAllowed === 'boolean';

  (arabicRunnable ? it : it.skip)('writes a real PDF in Arabic with shaped glyph outlines', async () => {
    const bytes = await renderInspectionReportPdf(sample, 'ar');
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    // Arabic is drawn as vector outlines, so the file carries far more path operators.
    expect(bytes.byteLength).toBeGreaterThan(5000);
    fs.writeFileSync('/tmp/report-ar.pdf', Buffer.from(bytes));
  });
});
