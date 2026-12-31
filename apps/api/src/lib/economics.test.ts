import {
  cellTemperature,
  cleaningDecision,
  costPerDay,
  defectCounterStopsAt,
  estimateSoilingLoss,
  isDefectResolved,
  expectedPowerWatts,
  optimalInterval,
  rankPriorities,
  severityFor,
} from './economics';

/**
 * The arithmetic behind the cleaning decision and the fault ranking, checked against
 * numbers worked out by hand.
 */

const close = (actual: number | null, expected: number, digits = 4) => {
  expect(actual).not.toBeNull();
  expect(Number((actual as number).toFixed(digits))).toBe(Number(expected.toFixed(digits)));
};

describe('module performance', () => {
  it('expects rated power at STC', () => {
    close(expectedPowerWatts(400, -0.38, 1000, 25), 400);
  });

  it('derates for a hot cell', () => {
    // 400 × (1 + (−0.38/100) × (45 − 25)) = 400 × 0.924 = 369.6
    close(expectedPowerWatts(400, -0.38, 1000, 45), 369.6);
  });

  it('scales with irradiance', () => {
    close(expectedPowerWatts(400, -0.38, 500, 25), 200);
  });

  it('estimates cell temperature with the NOCT model', () => {
    // 25 + (45 − 20)/800 × 1000 = 56.25
    close(cellTemperature(25, 1000, 45), 56.25);
    close(cellTemperature(20, 800, 45), 45);
  });
});

describe('soiling from the module’s own readings', () => {
  const at = (days: number, ratio: number, irradiance = 850) => ({
    measuredAt: new Date(Date.UTC(2026, 0, 1 + days)),
    performanceRatio: ratio,
    irradiance,
  });

  it('refuses to answer on fewer than two readings', () => {
    const result = estimateSoilingLoss([at(0, 0.9)]);
    expect(result.lossFraction).toBeNull();
    expect(result.readings).toBe(1);
    expect(result.basis).toContain('at least two');
  });

  it('compares the latest readings with the best state the module showed', () => {
    const result = estimateSoilingLoss([at(0, 0.9), at(10, 0.85), at(20, 0.8)], 1);
    close(result.baselineRatio, 0.9);
    close(result.recentRatio, 0.8);
    // 1 − 0.8/0.9 = 0.1111
    close(result.lossFraction, 0.1111);
    expect(result.readings).toBe(3);
    expect(result.windowDays).toBe(20);
  });

  it('averages the last five readings by default', () => {
    const result = estimateSoilingLoss([at(0, 0.9), at(10, 0.85), at(20, 0.8)]);
    close(result.recentRatio, 0.85);
    // 1 − 0.85/0.9 = 0.0556
    close(result.lossFraction, 0.0556);
  });

  it('never reports a negative loss on a module that is improving', () => {
    // Best state 0.9, recent average of all three readings 0.85 → 5.56% shortfall, never below zero.
    const result = estimateSoilingLoss([at(0, 0.8), at(10, 0.85), at(20, 0.9)]);
    expect(result.lossFraction as number).toBeGreaterThanOrEqual(0);
    close(result.lossFraction, 0.0556);
  });
});

describe('cleaning interval', () => {
  // 100 kW site, 4.5 kWh/kWp/day, 0.20 per kWh → 90 per day at full output
  const dailyRevenue = 100 * 4.5 * 0.2;
  const cleaningCost = 200;
  const soilingRate = 0.005;

  it('picks the interval that minimises cleaning cost plus lost output', () => {
    // sqrt(2 × 200 / (90 × 0.005)) = sqrt(888.888…) = 29.8142 days
    close(optimalInterval(cleaningCost, dailyRevenue, soilingRate), 29.8142);
  });

  it('costs the same at the optimum from both sides', () => {
    const tStar = optimalInterval(cleaningCost, dailyRevenue, soilingRate) as number;
    const cost = costPerDay(tStar, cleaningCost, dailyRevenue, soilingRate);
    // Cleaning cost 200/29.8142 = 6.7082 and lost output 90 × 0.005 × 29.8142/2 = 6.7082
    close(cost, 13.4164);
    close(cleaningCost / tStar, 6.7082);
  });

  it('refuses to optimise without a price, a cost and a soiling rate', () => {
    expect(optimalInterval(0, dailyRevenue, soilingRate)).toBeNull();
    expect(optimalInterval(cleaningCost, 0, soilingRate)).toBeNull();
    expect(optimalInterval(cleaningCost, dailyRevenue, 0)).toBeNull();
  });
});

describe('cleaning decision', () => {
  const base = {
    capacityKw: 100,
    pricePerKwh: 0.2,
    cleaningCostPerVisit: 200,
    specificYieldKwhPerKwpPerDay: 4.5,
    soilingRatePerDay: 0.005,
    currentLossFraction: 0.06,
  };

  it('says clean now when the loss already passed the optimal threshold', () => {
    // T* = 29.8142 days → loss at that point = 0.005 × 29.8142 = 0.1491
    const result = cleaningDecision({ ...base, currentLossFraction: 0.2 });
    expect(result.recommendation).toBe('CLEAN_NOW');
    close(result.lossAtOptimalCleaning, 0.1491);
    close(result.dailyRevenueLostToSoiling, 18); // 90 × 0.2
  });

  it('says wait, and for how long, when the loss is below the threshold', () => {
    const result = cleaningDecision({ ...base, currentLossFraction: 0.05 });
    expect(result.recommendation).toBe('WAIT');
    // (0.1491 − 0.05) / 0.005 = 19.8 → 20 days
    expect(result.daysUntilNextCleaning).toBe(20);
  });

  it('turns the annual saving against the customer’s own interval into money', () => {
    const result = cleaningDecision({ ...base, currentLossFraction: 0.05, currentIntervalDays: 60 });
    const tStar = result.optimalIntervalDays as number;
    const optimalPerYear = costPerDay(tStar, 200, 90, 0.005) * 365;
    const currentPerYear = costPerDay(60, 200, 90, 0.005) * 365;

    close(result.annualCostAtOptimalInterval, optimalPerYear);
    close(result.currentIntervalCostPerYear, currentPerYear);
    close(result.annualSavingsVersusCurrentInterval, currentPerYear - optimalPerYear);
    // Cleaning every 60 days is worse than every ~30: 90 × 0.005 × 60/2 = 13.5/day lost
    expect(result.annualSavingsVersusCurrentInterval as number).toBeGreaterThan(0);
  });

  it('does not invent a saving when the customer has not said how often they clean', () => {
    const result = cleaningDecision({ ...base, currentLossFraction: 0.05 });
    expect(result.annualSavingsVersusCurrentInterval).toBeNull();
    expect(result.currentIntervalCostPerYear).toBeNull();
    expect(result.notes.join(' ')).toContain('Enter the interval you clean on today');
  });
});

describe('readings that cannot be true', () => {
  const at = (days: number, ratio: number, irradiance = 850) => ({
    measuredAt: new Date(Date.UTC(2026, 0, 1 + days)),
    performanceRatio: ratio,
    irradiance,
  });

  it('drops a reading above what the module can produce instead of using it as the baseline', () => {
    // The 1.29 reading is a sensor or entry error (129% of expected power).
    const result = estimateSoilingLoss([at(0, 0.98), at(1, 0.95), at(2, 0.93), at(3, 1.29)]);
    expect(result.droppedReadings).toBe(1);
    expect(result.readings).toBe(3);
    // best plausible 0.98, recent window holds all three: (0.98 + 0.95 + 0.93) / 3 = 0.9533
    // 1 − 0.9533 / 0.98 = 0.0272
    close(result.lossFraction, 0.0272);
  });

  it('leaves out readings outside the usable irradiance window', () => {
    const result = estimateSoilingLoss([
      at(0, 0.72, 250),
      at(1, 0.95, 900),
      at(2, 0.93, 950),
      at(3, 0.6, 1105),
    ]);
    expect(result.droppedOutOfWindow).toBe(2);
    expect(result.readings).toBe(2);
    close(result.baselineRatio, 0.95);
    // baseline 0.95, both usable readings in the recent window: mean 0.94, so 1 - 0.94/0.95
    close(result.lossFraction, 0.0105);
    expect(result.isMeasuredSoiling).toBe(false);
  });

  it('says there is not enough data when every reading is impossible', () => {
    const result = estimateSoilingLoss([at(0, 1.35), at(1, 1.4)]);
    expect(result.lossFraction).toBeNull();
    expect(result.droppedReadings).toBe(2);
    expect(result.basis).toContain('Not enough usable readings');
  });
});

describe('fault ranking', () => {
  const item = (id: string, predictedClass: string, ratedPowerWatts: number, daysAgo: number) => ({
    inspectionId: id,
    predictedClass,
    panelCode: `PANEL-${id}`,
    siteName: 'Site',
    ratedPowerWatts,
    inspectionDate: new Date(Date.now() - daysAgo * 86400000),
    pricePerKwh: 5,
  });

  it('multiplies severity, affected capacity, price and days open', () => {
    const [first] = rankPriorities([item('a', 'Physical-Damage', 400, 2)], 'EGP');
    expect(first.severity).toBe(0.6);
    expect(first.affectedCapacityKw).toBe(0.4);
    expect(first.daysOpen).toBe(2);
    // 0.6 × 0.4 kW × 4.5 sun-hours = 1.08 kWh a day, × 5 per kWh = 5.4, × 2 days = 10.8
    close(first.dailyEnergyLossKwh, 1.08);
    close(first.dailyLoss, 5.4);
    close(first.expectedLoss, 10.8);
    expect(first.currency).toBe('EGP');
  });

  it('carries how many inspections stand behind one defect row', () => {
    const base = item('a', 'Physical-Damage', 400, 2);
    const [row] = rankPriorities([{ ...base, inspectionCount: 12 }], 'EGP');
    expect(row.inspectionCount).toBe(12);
    const [single] = rankPriorities([base], 'EGP');
    expect(single.inspectionCount).toBe(1);
  });

  it('puts the bigger expected loss first, not the newest fault', () => {
    const ranked = rankPriorities(
      [item('new', 'Physical-Damage', 400, 2), item('old', 'Electrical-Damage', 400, 30)],
      'EGP'
    );
    expect(ranked[0].inspectionId).toBe('old');
    expect(ranked[0].rank).toBe(1);
    // Electrical: 0.35 × 0.4 × 4.5 × 5 × 30 = 94.5 vs Physical: 0.6 × 0.4 × 4.5 × 5 × 2 = 10.8
    close(ranked[0].expectedLoss, 94.5);
    close(ranked[1].expectedLoss, 10.8);
  });

  it('ranks without a price but refuses to state money', () => {
    const ranked = rankPriorities(
      [
        { ...item('a', 'Physical-Damage', 400, 2), pricePerKwh: null },
        { ...item('b', 'Clean', 400, 200), pricePerKwh: null },
      ],
      null
    );
    expect(ranked[0].inspectionId).toBe('a');
    expect(ranked[0].expectedLoss).toBeNull();
    expect(ranked[0].dailyLoss).toBeNull();
  });

  it('uses the site\'s own sun hours instead of the default', () => {
    const [item5] = rankPriorities(
      [{ ...item('a', 'Physical-Damage', 400, 1), specificYieldKwhPerKwpPerDay: 6 }],
      'EGP'
    );
    // 0.6 × 0.4 kW × 6 = 1.44 kWh a day, × 5 = 7.2
    close(item5.dailyEnergyLossKwh, 1.44);
    close(item5.dailyLoss, 7.2);
  });

  it('puts the longer-open fault first when two weigh the same', () => {
    const ranked = rankPriorities(
      [item('today', 'Dusty', 400, 0), item('yesterday', 'Dusty', 400, 1)],
      'EGP'
    );
    expect(ranked[0].inspectionId).toBe('yesterday');
    expect(ranked[1].inspectionId).toBe('today');
  });

  it('scores a clean module at zero severity', () => {
    expect(severityFor('Clean')).toBe(0);
    expect(severityFor(null)).toBe(0);
    expect(severityFor('Dusty')).toBe(0.05);
  });
});

describe('a defect stops costing money when the job closes', () => {
  const wo = (status: string, completedAt?: Date) => ({ status, completedAt });

  it('drops the defect from the open list once the work order is verified', () => {
    expect(isDefectResolved([wo('OPEN')])).toBe(false);
    expect(isDefectResolved([wo('IN_PROGRESS')])).toBe(false);
    expect(isDefectResolved([wo('DONE')])).toBe(false);
    expect(isDefectResolved([wo('VERIFIED')])).toBe(true);
    expect(isDefectResolved([wo('CANCELED')])).toBe(true);
  });

  it('stops the counter on the day the work was completed, not when it was verified', () => {
    const completed = new Date(Date.UTC(2026, 11, 1));
    const now = new Date(Date.UTC(2026, 11, 20));
    expect(defectCounterStopsAt([wo('DONE', completed)], now).toISOString()).toBe(completed.toISOString());
  });

  it('keeps counting while the job is still open', () => {
    const now = new Date(Date.UTC(2026, 11, 20));
    expect(defectCounterStopsAt([wo('IN_PROGRESS')], now).toISOString()).toBe(now.toISOString());
    expect(defectCounterStopsAt([], now).toISOString()).toBe(now.toISOString());
  });

  it('ignores a completion date in the future', () => {
    const now = new Date(Date.UTC(2026, 11, 20));
    const future = new Date(Date.UTC(2026, 11, 25));
    expect(defectCounterStopsAt([wo('DONE', future)], now).toISOString()).toBe(now.toISOString());
  });
});

describe('the money view on a fault', () => {
  const base = {
    inspectionId: 'i1',
    predictedClass: 'Dusty',
    panelCode: 'M01',
    siteName: 'Riyadh',
    ratedPowerWatts: 550,
    inspectionDate: new Date(Date.UTC(2026, 11, 1)),
    now: new Date(Date.UTC(2026, 11, 11)),
    pricePerKwh: 0.2,
    currency: 'SAR',
    specificYieldKwhPerKwpPerDay: 5,
  };

  it('turns a fault into recovered value, cleaning cost and payback', () => {
    const [row] = rankPriorities([{ ...base, cleaningCostPerVisit: 40 }], null);

    // Dusty severity 0.05 × 0.55 kW × 5 sun hours = 0.1375 kWh a day.
    expect(row.dailyEnergyLossKwh).toBeCloseTo(0.1375, 6);
    // Over the 30-day horizon that is 4.125 kWh, worth 0.825 at 0.2 per kWh.
    expect(row.recoverableEnergyKwh).toBeCloseTo(4.125, 6);
    expect(row.recoveredValue).toBeCloseTo(0.825, 6);
    expect(row.cleaningCost).toBe(40);
    expect(row.netValue).toBeCloseTo(0.825 - 40, 6);
    // 40 of cleaning against 0.0275 a day of loss: about 1455 days to pay for itself.
    expect(row.paybackDays).toBeCloseTo(40 / 0.0275, 3);
  });

  it('says which numbers are assumptions instead of showing them as readings', () => {
    const [row] = rankPriorities([{ ...base, cleaningCostPerVisit: 40 }], null);
    const text = row.assumptions.join(' ');
    expect(text).toContain('fixed factor');
    expect(text).toContain('Sun hours per day: 5');
    expect(text).toContain('30 days');
    expect(text).toContain('site\'s own value');
  });

  it('marks the defaults as defaults when the site has no values of its own', () => {
    const [row] = rankPriorities(
      [{ ...base, specificYieldKwhPerKwpPerDay: null, cleaningCostPerVisit: null }],
      null
    );
    const text = row.assumptions.join(' ');
    expect(text).toContain('(default)');
    expect(text).toContain('No cleaning cost is set');
    expect(row.cleaningCost).toBeNull();
    expect(row.netValue).toBeNull();
    expect(row.paybackDays).toBeNull();
  });

  it('shows no money at all when the site has no tariff', () => {
    const [row] = rankPriorities(
      [{ ...base, pricePerKwh: null, cleaningCostPerVisit: 40 }],
      null
    );
    expect(row.recoveredValue).toBeNull();
    expect(row.netValue).toBeNull();
    expect(row.paybackDays).toBeNull();
    // The energy side still works, because it does not depend on a price.
    expect(row.recoverableEnergyKwh).toBeGreaterThan(0);
    expect(row.assumptions.join(' ')).toContain('No electricity price is set');
  });

  it('honours a recovery horizon the caller sets', () => {
    const [row] = rankPriorities(
      [{ ...base, cleaningCostPerVisit: 40, recoveryHorizonDays: 90 }],
      null
    );
    expect(row.recoverableEnergyKwh).toBeCloseTo(0.1375 * 90, 6);
    expect(row.assumptions.join(' ')).toContain('90 days');
  });
});
