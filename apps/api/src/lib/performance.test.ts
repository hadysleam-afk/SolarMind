import {
  cellTemperature,
  expectedPowerWatts,
  measuredPowerWatts,
  performanceRatioFor,
  readingExpectedPowerWatts,
  shortfallFraction,
} from './performance';

/**
 * One implementation of the module's expected output and its performance ratio.
 * These tests are the contract every caller depends on.
 */

const panel = { ratedPowerWatts: 400, tempCoeffPmax: -0.38 };

describe('expected power', () => {
  it('matches the datasheet at standard test conditions', () => {
    expect(Number(expectedPowerWatts(400, -0.38, 1000, 25).toFixed(4))).toBe(400);
  });

  it('derates a hot cell and estimates its temperature', () => {
    // 25 + (45 − 20)/800 × 1000 = 56.25 °C
    const cell = cellTemperature(25, 1000);
    expect(Number(cell.toFixed(2))).toBe(56.25);
    // 400 × 1 × (1 − 0.0038 × 31.25) = 352.5 W
    expect(Number(expectedPowerWatts(400, -0.38, 1000, cell).toFixed(2))).toBe(352.5);
  });
});

describe('the performance ratio', () => {
  const reading = { voltage: 33.2, current: 9.2, irradiance: 900, ambientTemp: 30 };

  it('uses the physics service answer when the reading carries one', () => {
    // The stored ratio wins even when a recomputation would give something else.
    const stored = { ...reading, performanceRatio: 0.91, expectedPowerWatts: 999 };
    expect(performanceRatioFor(stored, panel)).toBe(0.91);
  });

  it('uses the stored expected power when there is no stored ratio', () => {
    const withExpected = { ...reading, expectedPowerWatts: 300 };
    expect(Number((performanceRatioFor(withExpected, panel) as number).toFixed(4))).toBe(
      Number((measuredPowerWatts(reading) / 300).toFixed(4))
    );
  });

  it('computes from the single formula when nothing was stored', () => {
    const expected = readingExpectedPowerWatts(reading, panel);
    const ratio = performanceRatioFor(reading, panel) as number;
    expect(Number(ratio.toFixed(6))).toBe(Number((measuredPowerWatts(reading) / expected).toFixed(6)));
  });

  it('refuses a reading that cannot support a ratio', () => {
    expect(performanceRatioFor({ ...reading, irradiance: 0 }, panel)).toBeNull();
    expect(performanceRatioFor({ ...reading, current: 0 }, panel)).toBeNull();
  });

  it('turns a ratio into a shortfall between 0 and 1', () => {
    expect(shortfallFraction(0.8)).toBeCloseTo(0.2, 6);
    expect(shortfallFraction(1.15)).toBe(0);
    expect(shortfallFraction(0)).toBe(1);
    expect(shortfallFraction(null)).toBeNull();
  });
});
