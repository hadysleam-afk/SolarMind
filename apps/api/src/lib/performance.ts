/**
 * The module's expected output and its performance ratio, in one place.
 *
 * There used to be two implementations of this formula: the physics service answers with
 * its own expected power and ratio, and the soiling estimate recomputed the same thing in
 * TypeScript. They agreed, but a correction made in one would have silently split the
 * report from the estimate. Everything the API computes now comes from this file, and a
 * stored value from the physics service is preferred whenever it exists.
 */

/** Default NOCT (°C) for the cell-temperature model. */
export const DEFAULT_NOCT = 45;

/**
 * Cell temperature from ambient temperature and irradiance (NOCT model):
 * T_cell = T_amb + ((NOCT − 20) / 800) × G
 */
export const cellTemperature = (ambientTemp: number, irradiance: number, noct = DEFAULT_NOCT): number =>
  ambientTemp + ((noct - 20) / 800) * irradiance;

/**
 * DC power the module should produce at these conditions:
 * P = P_rated × (G / 1000) × (1 + γ/100 × (T_cell − 25))
 */
export const expectedPowerWatts = (
  ratedPowerWatts: number,
  tempCoeffPmaxPercentPerC: number,
  irradiance: number,
  cellTemp: number
): number => ratedPowerWatts * (irradiance / 1000) * (1 + (tempCoeffPmaxPercentPerC / 100) * (cellTemp - 25));

/** The panel facts the ratio needs. */
export interface PanelForRatio {
  ratedPowerWatts: number;
  tempCoeffPmax: number;
}

/** One reading as it is stored. Every field is optional because a reading may be partial. */
export interface ReadingForRatio {
  voltage: number;
  current: number;
  irradiance: number;
  ambientTemp: number;
  /** From the physics service, when it answered. */
  cellTemp?: number | null;
  /** From the physics service, when it answered. */
  expectedPowerWatts?: number | null;
  /** From the physics service, when it answered. */
  performanceRatio?: number | null;
}

/** Power the reading actually produced, in watts. */
export const measuredPowerWatts = (reading: Pick<ReadingForRatio, 'voltage' | 'current'>): number =>
  reading.voltage * reading.current;

/**
 * Expected power for one reading: the physics service's answer when it gave one, otherwise
 * this file's formula at the stored cell temperature (or the NOCT estimate of it).
 */
export const readingExpectedPowerWatts = (reading: ReadingForRatio, panel: PanelForRatio): number => {
  if (typeof reading.expectedPowerWatts === 'number' && reading.expectedPowerWatts > 0) {
    return reading.expectedPowerWatts;
  }
  const cellTemp = reading.cellTemp ?? cellTemperature(reading.ambientTemp, reading.irradiance);
  return expectedPowerWatts(panel.ratedPowerWatts, panel.tempCoeffPmax, reading.irradiance, cellTemp);
};

/**
 * Measured power against expected power for this module at these conditions.
 * Null when the reading cannot support it (no irradiance, or an impossible expectation).
 */
export const performanceRatioFor = (reading: ReadingForRatio, panel: PanelForRatio): number | null => {
  if (typeof reading.performanceRatio === 'number' && Number.isFinite(reading.performanceRatio)) {
    return reading.performanceRatio;
  }
  if (!(reading.irradiance > 0) || !(reading.voltage > 0) || !(reading.current > 0)) return null;

  const expected = readingExpectedPowerWatts(reading, panel);
  if (!(expected > 0)) return null;

  return measuredPowerWatts(reading) / expected;
};

/** The fraction of output a reading says the module is losing, clamped to 0..1. */
export const shortfallFraction = (performanceRatio: number | null): number | null => {
  if (performanceRatio === null || !Number.isFinite(performanceRatio)) return null;
  return Math.min(1, Math.max(0, 1 - performanceRatio));
};
