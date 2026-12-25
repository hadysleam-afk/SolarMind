/**
 * The money side of a demo inspection, worked out in the browser.
 *
 * The severity table is the same one the API uses (apps/api/src/lib/economics.ts,
 * DEFECT_SEVERITY) and the specific yield is its documented default, so the demo
 * shows the shape of the real answer instead of a number invented for the screen.
 * Everything here is an assumption unless the visitor types their own price, and
 * the card says so.
 */

/** Share of a module's output assumed lost while a defect of each class is open. */
export const DEFECT_SEVERITY: Record<string, number> = {
  Clean: 0,
  Dusty: 0.05,
  'Bird-Drop': 0.07,
  'Snow-Covered': 0.15,
  'Electrical-Damage': 0.35,
  'Physical-Damage': 0.6,
};

/** kWh per kWp per day, the API's documented default when a site has supplied none. */
export const DEMO_SPECIFIC_YIELD = 4.5;

/** The module the demo inspection runs on, matching the demo asset in the studio. */
export const DEMO_PANEL_WATTS = 540;

export interface DemoLoss {
  severity: number;
  kwhPerDay: number;
  kwhLostPerDay: number;
  moneyPerPanelPerDay: number;
  moneyPerThousandPerDay: number;
  moneyPerPanelPerYear: number;
  /** The per-panel figure always carries four decimals, so small money stays visible. */
  perPanelDecimals: number;
}

/**
 * Rounded once, at the per-panel figure, and everything else derived from that
 * rounded value. A reader who multiplies the panel figure by 1,000 must land on
 * the figure shown for 1,000 panels, so the card can never look mis-calculated.
 */
export const demoDailyLoss = (predictedClass: string, pricePerKwh: number): DemoLoss => {
  const severity = DEFECT_SEVERITY[predictedClass] ?? 0;
  const kwhPerDay = (DEMO_PANEL_WATTS / 1000) * DEMO_SPECIFIC_YIELD;
  const kwhLostPerDay = kwhPerDay * severity;
  const raw = kwhLostPerDay * (Number.isFinite(pricePerKwh) ? pricePerKwh : 0);
  const perPanel = Math.round(raw * 10000) / 10000;
  return {
    severity,
    kwhPerDay,
    kwhLostPerDay,
    moneyPerPanelPerDay: perPanel,
    moneyPerThousandPerDay: Math.round(perPanel * 1000 * 100) / 100,
    moneyPerPanelPerYear: Math.round(perPanel * 365 * 100) / 100,
    perPanelDecimals: 4,
  };
};
