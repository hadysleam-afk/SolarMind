/**
 * The money side of an inspection: how much soiling is costing, when cleaning pays
 * for itself, and which open fault to fix first.
 *
 * Every number here is either measured from the customer's own readings or supplied
 * by the customer. The few defaults (specific yield, soiling rate, severity per
 * defect class) are named as defaults, exported, and editable from the product, so
 * the screen never presents an assumption as a measurement.
 */

/** Specific yield used when the customer has not supplied one: kWh per kWp per day. */
export const DEFAULT_SPECIFIC_YIELD = 4.5;

/** Soiling accumulation used when the customer has not supplied one: fraction per day. */
export const DEFAULT_SOILING_RATE_PER_DAY = 0.005;

import {
  DEFAULT_NOCT,
  cellTemperature,
  expectedPowerWatts,
  shortfallFraction,
} from './performance';

/**
 * Re-exported so the rest of the API keeps one import for the physics, and so there is
 * exactly one implementation of the formula behind it (lib/performance.ts).
 */
export { DEFAULT_NOCT, cellTemperature, expectedPowerWatts, shortfallFraction };

/**
 * Share of a module's output assumed lost while a defect of each class is open.
 * These are documented defaults, not measurements: the API returns them with the
 * ranking so the customer can see what the order is based on.
 */
export const DEFECT_SEVERITY: Record<string, number> = {
  Clean: 0,
  Dusty: 0.05,
  'Bird-Drop': 0.07,
  'Snow-Covered': 0.15,
  'Electrical-Damage': 0.35,
  'Physical-Damage': 0.6,
};

export const severityFor = (predictedClass: string | null | undefined): number =>
  predictedClass && DEFECT_SEVERITY[predictedClass] !== undefined ? DEFECT_SEVERITY[predictedClass] : 0;


export interface ReadingSample {
  measuredAt: Date;
  performanceRatio: number;
  /** Plane-of-array irradiance of the reading, W/m². Used to keep only usable readings. */
  irradiance: number;
}

/**
 * The irradiance window a reading has to fall in before it is used to compare a module
 * with its own best state.
 *
 * Outside it the comparison is not like-for-like: at low irradiance the module's series
 * resistance and the inverter's own consumption pull the ratio down, and near 1000 W/m²
 * on a cold clear day it can run above the datasheet. Neither says anything about
 * soiling, so those readings would be read as soiling that is not there.
 */
export const VALID_IRRADIANCE_MIN_WM2 = 600;
export const VALID_IRRADIANCE_MAX_WM2 = 1100;

export interface SoilingEstimate {
  /** Measured shortfall of the recent readings from this module's own best state. */
  lossFraction: number | null;
  readings: number;
  baselineRatio: number | null;
  recentRatio: number | null;
  windowDays: number | null;
  /** Readings thrown away as physically impossible, so the screen can say so. */
  droppedReadings: number;
  /** Readings outside the usable irradiance window, so the screen can say so. */
  droppedOutOfWindow: number;
  /**
   * Always false today. The field exists so no screen can present this figure as a
   * measured soiling loss: that needs a clean reference module beside the array.
   */
  isMeasuredSoiling: boolean;
  basis: string;
}

/**
 * Soiling from the module's own history.
 *
 * The best performance ratio a module has shown is the cleanest state it has been
 * seen in; the shortfall of its most recent readings from that state is the loss it
 * is carrying now. No external constant and no clean reference module is needed, and
 * the answer says how many readings it is based on.
 *
 * KNOWN LIMIT, left in place on purpose: if the module was already soiled when its best
 * reading was taken, the baseline is a soiled baseline and the loss is understated. The
 * better baseline is the first reading taken after a cleaning, because that is a real
 * clean state for this module — but no site has a post-clean reading yet, so it is not
 * implemented. Do it when the data exists: prefer the latest post-cleaning reading as
 * the baseline, and fall back to the best observed one only when there is none.
 */
/**
 * A reading whose measured power is far above what the module can deliver at the
 * measured irradiance is a sensor or data-entry error, not a cleaner module. One
 * impossible reading would otherwise become the "best" baseline and inflate every
 * soiling figure after it, so it is dropped and counted instead.
 */
export const MAX_PLAUSIBLE_PERFORMANCE_RATIO = 1.2;

export const estimateSoilingLoss = (samples: ReadingSample[], recentCount = 5): SoilingEstimate => {
  // Two filters, counted separately so the screen can say what was left out and why.
  // 1. Physically impossible readings would become the "best" baseline and inflate every
  //    figure after them.
  const plausible = samples.filter(
    s =>
      Number.isFinite(s.performanceRatio) &&
      s.performanceRatio > 0 &&
      s.performanceRatio <= MAX_PLAUSIBLE_PERFORMANCE_RATIO
  );
  const droppedReadings = samples.length - plausible.length;

  // 2. Readings outside the irradiance window are not comparable with each other.
  const inWindow = plausible.filter(
    s => s.irradiance >= VALID_IRRADIANCE_MIN_WM2 && s.irradiance <= VALID_IRRADIANCE_MAX_WM2
  );
  const droppedOutOfWindow = plausible.length - inWindow.length;

  const usable = inWindow.sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());

  if (usable.length < 2) {
    return {
      lossFraction: null,
      readings: usable.length,
      baselineRatio: null,
      recentRatio: null,
      windowDays: null,
      droppedReadings,
      droppedOutOfWindow,
      isMeasuredSoiling: false,
      basis:
        `Not enough usable readings yet: at least two readings between ${VALID_IRRADIANCE_MIN_WM2} and ` +
        `${VALID_IRRADIANCE_MAX_WM2} W/m² are needed to compare this module with its own best state. ` +
        `${droppedOutOfWindow} reading(s) were left out for being outside that irradiance window.`,
    };
  }

  const baselineRatio = Math.max(...usable.map(s => s.performanceRatio));
  const recent = usable.slice(-Math.min(recentCount, usable.length));
  const recentRatio = recent.reduce((sum, s) => sum + s.performanceRatio, 0) / recent.length;

  const raw = baselineRatio > 0 ? 1 - recentRatio / baselineRatio : 0;
  const lossFraction = Math.min(1, Math.max(0, raw));
  const windowDays = Math.max(
    0,
    Math.round((usable[usable.length - 1].measuredAt.getTime() - usable[0].measuredAt.getTime()) / 86400000)
  );

  return {
    lossFraction,
    readings: usable.length,
    baselineRatio,
    recentRatio,
    droppedReadings,
    droppedOutOfWindow,
    windowDays,
    isMeasuredSoiling: false,
    basis:
      `Compared the last ${recent.length} of ${usable.length} usable ${plural(usable.length, 'reading')} ` +
      `(between ${VALID_IRRADIANCE_MIN_WM2} and ${VALID_IRRADIANCE_MAX_WM2} W/m²) with this module's best ` +
      `observed performance ratio over ${windowDays} ${plural(windowDays, 'day')}. ` +
      `This is a deviation from the module's own best state, not a measured soiling loss: soiling, ` +
      `degradation, shading and sensor drift all sit inside it. Measuring soiling itself needs a clean ` +
      `reference module beside the array.`,
  };
};

/** "1 day", "2 days": a count that reads as English rather than as a template. */
const plural = (count: number, word: string) => (count === 1 ? word : `${word}s`);

export interface CleaningEconomicsInput {
  /** Site capacity in kW, from the site record. */
  capacityKw: number;
  /** Customer's price of electricity, in their currency, per kWh. */
  pricePerKwh: number;
  /** Customer's cost of one cleaning visit, in the same currency. */
  cleaningCostPerVisit: number;
  /** kWh per kWp per day. Defaults to DEFAULT_SPECIFIC_YIELD when not supplied. */
  specificYieldKwhPerKwpPerDay: number;
  /** Soiling growth per day as a fraction (0.005 = 0.5%/day). */
  soilingRatePerDay: number;
  /** Measured soiling loss right now (fraction), from estimateSoilingLoss. */
  currentLossFraction: number;
  /** The interval the customer cleans on today, in days. Optional. */
  currentIntervalDays?: number | null;
  /**
   * Which of the numbers above the caller had to fall back on a default for, named so the
   * screen can say it: "specific yield", "soiling rate", "electricity price".
   */
  defaultsUsed?: string[];
}

export interface CleaningDecision {
  dailyRevenueAtFullOutput: number;
  dailyRevenueLostToSoiling: number;
  /** T* = sqrt(2C / (D·r)): the interval that minimises cleaning cost plus lost output. */
  optimalIntervalDays: number | null;
  lossAtOptimalCleaning: number | null;
  annualCostAtOptimalInterval: number | null;
  annualSavingsVersusCurrentInterval: number | null;
  currentIntervalCostPerYear: number | null;
  recommendation: 'CLEAN_NOW' | 'WAIT' | 'NOT_ENOUGH_DATA';
  daysUntilNextCleaning: number | null;
  /** Energy the plan still gives up per year at the optimal interval, in kWh. */
  annualEnergyLossAtOptimalKwh: number | null;
  /**
   * Where every figure in this answer comes from. The loss is never MEASURED: it is the
   * module's distance from its own best observed state, which soiling, degradation,
   * shading and sensor drift all share.
   */
  basis: {
    loss: Basis;
    energy: Basis;
    money: Basis;
    defaultsUsed: string[];
    note: string;
  };
  notes: string[];
}

/** Cost of one cleaning cycle per day: cleaning cost amortised over the interval plus the average lost output. */
export const costPerDay = (intervalDays: number, cleaningCost: number, dailyRevenue: number, soilingRate: number): number => {
  const safeInterval = Math.max(intervalDays, 1);
  const averageLostFraction = Math.min(1, (soilingRate * safeInterval) / 2);
  return cleaningCost / safeInterval + dailyRevenue * averageLostFraction;
};

export const optimalInterval = (cleaningCost: number, dailyRevenue: number, soilingRate: number): number | null => {
  if (cleaningCost <= 0 || dailyRevenue <= 0 || soilingRate <= 0) return null;
  return Math.sqrt((2 * cleaningCost) / (dailyRevenue * soilingRate));
};

export const cleaningDecision = (input: CleaningEconomicsInput): CleaningDecision => {
  const notes: string[] = [];

  const dailyRevenue = input.capacityKw * input.specificYieldKwhPerKwpPerDay * input.pricePerKwh;
  const dailyLoss = dailyRevenue * input.currentLossFraction;

  const tStar = optimalInterval(input.cleaningCostPerVisit, dailyRevenue, input.soilingRatePerDay);

  if (tStar === null) {
    notes.push(
      'The cleaning interval cannot be optimised until the electricity price, the cost of a cleaning visit and the soiling rate are all above zero.'
    );
    return {
      dailyRevenueAtFullOutput: dailyRevenue,
      dailyRevenueLostToSoiling: dailyLoss,
      optimalIntervalDays: null,
      lossAtOptimalCleaning: null,
      annualCostAtOptimalInterval: null,
      annualSavingsVersusCurrentInterval: null,
      currentIntervalCostPerYear: null,
      recommendation: 'NOT_ENOUGH_DATA',
      daysUntilNextCleaning: null,
      annualEnergyLossAtOptimalKwh: null,
      basis: {
        loss: 'UNAVAILABLE',
        energy: 'UNAVAILABLE',
        money: 'UNAVAILABLE',
        defaultsUsed: input.defaultsUsed ?? [],
        note: 'Nothing is calculated until the electricity price, the cost of a cleaning visit and the soiling rate are all above zero.',
      },
      notes,
    };
  }

  const lossAtOptimal = Math.min(1, input.soilingRatePerDay * tStar);
  const annualCostAtOptimal = costPerDay(tStar, input.cleaningCostPerVisit, dailyRevenue, input.soilingRatePerDay) * 365;

  let currentIntervalCostPerYear: number | null = null;
  let annualSavings: number | null = null;
  if (input.currentIntervalDays && input.currentIntervalDays > 0) {
    currentIntervalCostPerYear =
      costPerDay(input.currentIntervalDays, input.cleaningCostPerVisit, dailyRevenue, input.soilingRatePerDay) * 365;
    annualSavings = currentIntervalCostPerYear - annualCostAtOptimal;
  } else {
    notes.push('Enter the interval you clean on today to see the saving against it.');
  }

  const recommendation = input.currentLossFraction >= lossAtOptimal ? 'CLEAN_NOW' : 'WAIT';
  const daysUntilNextCleaning =
    recommendation === 'WAIT'
      ? Math.max(0, Math.ceil((lossAtOptimal - input.currentLossFraction) / input.soilingRatePerDay))
      : 0;

  const annualEnergyLossAtOptimalKwh =
    input.pricePerKwh > 0 ? ((dailyRevenue * lossAtOptimal) / input.pricePerKwh) * 365 : null;

  notes.push(
    `Optimal interval assumes soiling grows at ${(input.soilingRatePerDay * 100).toFixed(2)}% of output per day and that output is worth ${input.pricePerKwh} per kWh.`
  );

  const defaultsUsed = input.defaultsUsed ?? [];

  return {
    dailyRevenueAtFullOutput: dailyRevenue,
    dailyRevenueLostToSoiling: dailyLoss,
    optimalIntervalDays: tStar,
    lossAtOptimalCleaning: lossAtOptimal,
    annualCostAtOptimalInterval: annualCostAtOptimal,
    annualSavingsVersusCurrentInterval: annualSavings,
    currentIntervalCostPerYear,
    recommendation,
    daysUntilNextCleaning,
    annualEnergyLossAtOptimalKwh,
    basis: {
      // The loss is the gap to this module's own best state, not a measured soiling loss.
      loss: 'ESTIMATED',
      energy: 'ESTIMATED',
      money: 'ESTIMATED',
      defaultsUsed,
      note:
        'Energy and money here are estimated: the loss is a deviation from the module\'s own best reading, ' +
        'and the energy comes from a specific yield that may itself be a default. ' +
        (defaultsUsed.length
          ? `Defaults used: ${defaultsUsed.join(', ')}.`
          : 'Every input came from the customer.'),
    },
    notes,
  };
};

/**
 * When a defect stops costing money.
 *
 * The work order is the record that someone fixed the fault, so the priority list follows
 * it instead of keeping a second copy of "resolved" on the inspection. A verified or
 * canceled job closes the defect; a job that is done but not yet verified stops the counter
 * on the day the work was completed, because nothing was lost after that.
 */
export const DEFECT_CLOSING_STATUSES = ['VERIFIED', 'CANCELED'];

export interface DefectWorkOrderState {
  status: string;
  completedAt?: Date | null;
}

/** True when a work order has closed this defect: it leaves the open list. */
export const isDefectResolved = (workOrders: DefectWorkOrderState[]): boolean =>
  workOrders.some(wo => DEFECT_CLOSING_STATUSES.includes(wo.status));

/** The moment the money counter stops: the latest completion, or now while work is open. */
export const defectCounterStopsAt = (workOrders: DefectWorkOrderState[], now: Date = new Date()): Date => {
  const completed = workOrders
    .filter(wo => wo.status === 'DONE' && wo.completedAt)
    .map(wo => new Date(wo.completedAt as Date).getTime())
    .filter(t => Number.isFinite(t) && t < now.getTime());

  return completed.length ? new Date(Math.max(...completed)) : now;
};

/** Where a number came from. Every money figure in the product carries one of these. */
export type Basis = 'MEASURED' | 'ESTIMATED' | 'UNAVAILABLE';

export interface PriorityInput {
  inspectionId: string;
  predictedClass: string | null;
  panelCode: string;
  siteName: string;
  ratedPowerWatts: number;
  inspectionDate: Date;
  now?: Date;
  /** Price per kWh in the customer's currency. Null when the customer has not set one. */
  pricePerKwh: number | null;
  /** The site's currency, when it has one. */
  currency?: string | null;
  /**
   * Peak sun hours the site actually produces per kW per day. Turns the affected
   * capacity into energy: without it a kW-day would be read as 24 kWh of sunlight.
   */
  specificYieldKwhPerKwpPerDay?: number | null;
  /** Inspections behind this row: every run creates one, so the count is how often it was seen. */
  inspectionCount?: number;
  /**
   * The shortfall this inspection actually measured: 1 − measured power / expected power
   * for this module at these conditions. Null when the inspection carried no usable
   * reading, which is the case for a photo-only inspection.
   */
  measuredShortfallFraction?: number | null;
  /** The reading behind that fraction, so the row can show its own evidence. */
  measuredPowerWatts?: number | null;
  expectedPowerWatts?: number | null;
}

export interface PriorityItem {
  inspectionId: string;
  panelCode: string;
  siteName: string;
  predictedClass: string | null;
  /** The class weight. A guess used only to order faults that have no reading, never money. */
  severityWeight: number;
  affectedCapacityKw: number;
  daysOpen: number;
  /** The fraction of output this fault is costing: measured when a reading said so. */
  lossFraction: number | null;
  /** MEASURED when a reading on this inspection produced the fraction, ESTIMATED when it is the class weight. */
  basis: Basis;
  /** One sentence the screen prints: what the figure is and what it rests on. */
  basisNote: string;
  /** Energy the fault costs per day, kWh. Only when measured. */
  dailyEnergyLossKwh: number | null;
  dailyLoss: number | null;
  expectedLoss: number | null;
  currency: string | null;
  rank: number;
  inspectionCount: number;
}

/**
 * The fault list, ordered by what each fault actually costs.
 *
 * With a reading on the inspection, the loss is measured: measured power against the power
 * this module should have made at that irradiance and cell temperature. Without one, the
 * fault is ordered by its class weight — a documented guess — and carries no currency
 * figure at all, because a guess must never be printed as money.
 *
 * The sun-hours factor is the site's own specific yield (default 4.5 kWh per kW per day,
 * editable per site), so a money figure is energy the array would have made, not 24 hours
 * of rated output.
 */
export const rankPriorities = (
  items: PriorityInput[],
  currency: string | null,
  now: Date = new Date()
): PriorityItem[] => {
  const scored = items.map(item => {
    const severityWeight = severityFor(item.predictedClass);
    const affectedCapacityKw = item.ratedPowerWatts / 1000;
    const daysOpen = Math.max(0, Math.floor(((item.now ?? now).getTime() - item.inspectionDate.getTime()) / 86400000));
    const sunHours = item.specificYieldKwhPerKwpPerDay ?? DEFAULT_SPECIFIC_YIELD;

    const measured =
      typeof item.measuredShortfallFraction === 'number' && Number.isFinite(item.measuredShortfallFraction)
        ? Math.min(1, Math.max(0, item.measuredShortfallFraction))
        : null;

    const basis: Basis = measured !== null ? 'MEASURED' : 'ESTIMATED';
    const lossFraction = measured !== null ? measured : severityWeight;

    const dailyEnergyLossKwh = measured === null ? null : measured * affectedCapacityKw * sunHours;
    const dailyLoss =
      measured === null || item.pricePerKwh === null ? null : (dailyEnergyLossKwh as number) * item.pricePerKwh;
    const expectedLoss = dailyLoss === null ? null : dailyLoss * daysOpen;

    const basisNote =
      measured === null
        ? `No usable reading on this inspection, so this fault is ordered by its class weight (${Math.round(
            severityWeight * 100
          )}%, a documented guess) and carries no money figure.`
        : `Measured: ${Math.round(item.measuredPowerWatts ?? 0)} W produced against ${Math.round(
            item.expectedPowerWatts ?? 0
          )} W expected for this module, a ${(measured * 100).toFixed(1)}% shortfall.`;

    return {
      inspectionId: item.inspectionId,
      panelCode: item.panelCode,
      siteName: item.siteName,
      predictedClass: item.predictedClass,
      severityWeight,
      affectedCapacityKw,
      daysOpen,
      lossFraction,
      basis,
      basisNote,
      dailyEnergyLossKwh,
      dailyLoss,
      expectedLoss,
      currency: item.currency ?? currency,
      rank: 0,
      inspectionCount: item.inspectionCount ?? 1,
    };
  });

  // Ordering: the fraction of output the fault is costing, times the capacity it affects,
  // times how long it has been open. Measured fractions and guessed weights share the unit
  // (a share of this module's output) and each row says which one it is.
  scored.sort((a, b) => {
    const scoreA = (a.lossFraction ?? 0) * a.affectedCapacityKw * Math.max(a.daysOpen, 1);
    const scoreB = (b.lossFraction ?? 0) * b.affectedCapacityKw * Math.max(b.daysOpen, 1);
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.daysOpen !== a.daysOpen) return b.daysOpen - a.daysOpen;
    return a.panelCode.localeCompare(b.panelCode);
  });

  return scored.map((item, index) => ({ ...item, rank: index + 1 }));
};
