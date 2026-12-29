/**
 * Sample payloads for the read-only demo of the two screens that carry the money:
 * the cleaning decision and the ranked priorities.
 *
 * The formulas below mirror apps/api/src/lib/economics.ts, which stays the source of
 * truth for a signed-in account; a demo visitor has no account, so the page computes
 * its worked example in the browser instead of asking the API. Every screen that
 * renders this data also renders the read-only demo banner, and the numbers are
 * described as sample values, never as a customer's measurements.
 */

const DEFAULT_SPECIFIC_YIELD = 4.5;
const DEFAULT_SOILING_RATE_PER_DAY = 0.005;

const SEVERITY: Record<string, number> = {
  Clean: 0,
  Dusty: 0.05,
  'Bird-Drop': 0.07,
  'Snow-Covered': 0.15,
  'Electrical-Damage': 0.35,
  'Physical-Damage': 0.6,
};

const DEMO_PRICE_PER_KWH = 0.05;
const DEMO_CURRENCY = 'USD';

export interface DemoCleaningInput {
  capacityKw: number;
  pricePerKwh: number;
  cleaningCostPerVisit: number;
  specificYield: number;
  soilingRate: number;
  currentLoss: number;
  currentIntervalDays: number | null;
  currency: string;
}

export const DEMO_CLEANING_DEFAULTS: DemoCleaningInput = {
  capacityKw: 5200,
  pricePerKwh: DEMO_PRICE_PER_KWH,
  cleaningCostPerVisit: 1500,
  specificYield: DEFAULT_SPECIFIC_YIELD,
  soilingRate: DEFAULT_SOILING_RATE_PER_DAY,
  currentLoss: 0.031,
  currentIntervalDays: 30,
  currency: DEMO_CURRENCY,
};

/** The cleaning decision recomputed from whatever the visitor typed, with the API's formulas. */
export const demoCleaningFrom = (input: DemoCleaningInput) => {
  const { capacityKw, pricePerKwh, cleaningCostPerVisit, specificYield, soilingRate, currentLoss, currency } = input;
  const currentIntervalDays = input.currentIntervalDays && input.currentIntervalDays > 0 ? input.currentIntervalDays : null;

  const dailyRevenue = capacityKw * specificYield * pricePerKwh;
  const dailyLoss = dailyRevenue * currentLoss;
  // A zero price, cost or soiling rate leaves the interval undefined, exactly as the API does.
  const canOptimise = cleaningCostPerVisit > 0 && dailyRevenue > 0 && soilingRate > 0;
  const optimalInterval = canOptimise ? Math.sqrt((2 * cleaningCostPerVisit) / (dailyRevenue * soilingRate)) : null;
  const lossAtOptimal = optimalInterval === null ? null : Math.min(1, soilingRate * optimalInterval);
  const costPerDay = (interval: number) =>
    cleaningCostPerVisit / Math.max(interval, 1) + dailyRevenue * Math.min(1, (soilingRate * Math.max(interval, 1)) / 2);
  const annualAtOptimal = optimalInterval === null ? null : costPerDay(optimalInterval) * 365;
  const annualAtCurrent = currentIntervalDays === null ? null : costPerDay(currentIntervalDays) * 365;
  const recommendation =
    lossAtOptimal === null ? 'NOT_ENOUGH_DATA' : currentLoss >= lossAtOptimal ? 'CLEAN_NOW' : 'WAIT';
  const safePrice = pricePerKwh > 0 ? pricePerKwh : 0;

  return {
    site: { id: 'site-demo-1', name: 'Sample site · 5.2 MW (demo)', capacityKw, currency },
    economics: {
      currency,
      pricePerKwh,
      cleaningCostPerVisit,
      specificYieldKwhPerKwpPerDay: specificYield,
      soilingRatePerDay: soilingRate,
      currentIntervalDays,
      updatedAt: null,
    },
    soiling: {
      isMeasuredSoiling: false,
      method:
        'Deviation from each module\'s best observed performance ratio, using readings between 600 and 1100 W/m² only. Sample values in the demo.',
      siteLossFraction: currentLoss,
      panelsMeasured: 84,
      panelsWithReadings: 90,
      readings: 1260,
      panels: [
        { panelId: 'p1', panelCode: 'NOOR-BLK-A04', lossPercent: 4.8, readings: 18, basis: 'Sample reading set' },
        { panelId: 'p2', panelCode: 'NOOR-BLK-B12', lossPercent: 4.1, readings: 17, basis: 'Sample reading set' },
        { panelId: 'p3', panelCode: 'HEL-STR01-MOD02', lossPercent: 2.6, readings: 21, basis: 'Sample reading set' },
        { panelId: 'p4', panelCode: 'HEL-STR01-MOD07', lossPercent: 1.9, readings: 15, basis: 'Sample reading set' },
      ],
    },
    decision: {
      dailyRevenueAtFullOutput: dailyRevenue,
      dailyRevenueLostToSoiling: dailyLoss,
      optimalIntervalDays: optimalInterval,
      lossAtOptimalCleaning: lossAtOptimal,
      annualCostAtOptimalInterval: annualAtOptimal,
      annualSavingsVersusCurrentInterval:
        annualAtCurrent !== null && annualAtOptimal !== null ? annualAtCurrent - annualAtOptimal : null,
      currentIntervalCostPerYear: annualAtCurrent,
      recommendation,
      daysUntilNextCleaning:
        recommendation === 'WAIT' && lossAtOptimal !== null
          ? Math.max(0, Math.ceil((lossAtOptimal - currentLoss) / soilingRate))
          : recommendation === 'CLEAN_NOW'
            ? 0
            : null,
      annualEnergyLossAtOptimalKwh:
        safePrice > 0 && lossAtOptimal !== null ? ((dailyRevenue * lossAtOptimal) / safePrice) * 365 : null,
      notes: ['Sample site for the read-only demo: the soiling figure, the price and the cleaning cost are made up for the example.'],
    },
    missing: [],
    defaults: {
      specificYieldKwhPerKwpPerDay: DEFAULT_SPECIFIC_YIELD,
      soilingRatePerDay: DEFAULT_SOILING_RATE_PER_DAY,
      usedSpecificYield: specificYield,
      usedSoilingRate: soilingRate,
      specificYieldIsDefault: true,
      soilingRateIsDefault: true,
    },
    demo: true,
  };
};

const DEMO_FAULTS = [
  { inspectionId: 'demo-ins-1', panelCode: 'NOOR-BLK-B12', siteName: 'Sample site', predictedClass: 'Physical-Damage', daysOpen: 34, ratedPowerWatts: 540 },
  { inspectionId: 'demo-ins-2', panelCode: 'NOOR-BLK-A04', siteName: 'Sample site', predictedClass: 'Electrical-Damage', daysOpen: 21, ratedPowerWatts: 540 },
  { inspectionId: 'demo-ins-3', panelCode: 'HEL-STR01-MOD02', siteName: 'Sample site', predictedClass: 'Bird-Drop', daysOpen: 12, ratedPowerWatts: 540 },
  { inspectionId: 'demo-ins-4', panelCode: 'NOOR-BLK-C07', siteName: 'Sample site', predictedClass: 'Dusty', daysOpen: 9, ratedPowerWatts: 540 },
  { inspectionId: 'demo-ins-5', panelCode: 'HEL-STR01-MOD07', siteName: 'Sample site', predictedClass: 'Dusty', daysOpen: 6, ratedPowerWatts: 540 },
  { inspectionId: 'demo-ins-6', panelCode: 'TEL-SOLV-014', siteName: 'Sample site', predictedClass: 'Snow-Covered', daysOpen: 3, ratedPowerWatts: 540 },
];

/** Open faults ranked by the revenue they are expected to cost, the same way the API ranks them. */
/** The demo's opening example: the same function, with the defaults above. */
export const demoCleaningPayload = () => demoCleaningFrom(DEMO_CLEANING_DEFAULTS);

export const demoPrioritiesPayload = () => {
  const items = DEMO_FAULTS.map(fault => {
    const severity = SEVERITY[fault.predictedClass] ?? 0;
    const affectedCapacityKw = fault.ratedPowerWatts / 1000;
    const dailyEnergyLossKwh = severity * affectedCapacityKw * DEFAULT_SPECIFIC_YIELD;
    const dailyLoss = dailyEnergyLossKwh * DEMO_PRICE_PER_KWH;
    return {
      inspectionId: fault.inspectionId,
      panelCode: fault.panelCode,
      siteName: fault.siteName,
      predictedClass: fault.predictedClass,
      severity,
      severityWeight: severity,
      lossFraction: severity,
      basis: 'ESTIMATED' as const,
      basisNote:
        'Demo row: no reading behind it, so it is ordered by its class weight and carries no money figure.',
      affectedCapacityKw,
      daysOpen: fault.daysOpen,
      dailyEnergyLossKwh,
      dailyLoss: null,
      expectedLoss: null,
      currency: DEMO_CURRENCY,
      rank: 0,
    };
  })
    .sort((a, b) => (b.lossFraction ?? 0) * b.affectedCapacityKw - (a.lossFraction ?? 0) * a.affectedCapacityKw)
    .map((item, index) => ({ ...item, rank: index + 1 }));

  return {
    items,
    totals: {
      expectedLoss: 0,
      expectedLossBasis: 'UNAVAILABLE' as const,
      measuredIssues: 0,
      estimatedIssues: items.length,
    },
    note:
      'Sample faults for the read-only demo, ranked the same way a signed-in site is. Six faults on one sample site, so this total is small on purpose: the money is at site scale, and the cleaning decision screen shows it for a 5.2 MW site. The panels, dates and prices are made up for the example.',
    demo: true,
  };
};
