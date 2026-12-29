/**
 * Plans, limits and prices, in one place.
 *
 * Every limit the product enforces is declared here and nowhere else: the API asks this
 * module what a company is allowed, and the web app renders the same numbers from
 * GET /billing. Prices are read from the environment so a price change is a deploy
 * setting, not a code change; the defaults are the list prices shown on the
 * subscription page.
 */

export const PLAN_KEYS = ['TRIAL', 'STARTER', 'GROWTH', 'ENTERPRISE'] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

/** The four things a company can run out of. */
export const METERS = ['sites', 'panels', 'members', 'inspectionsPerMonth'] as const;
export type MeterKey = (typeof METERS)[number];

export type PlanLimits = Record<MeterKey, number>;

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  /** null means "quoted": we invoice it by hand, we never charge automatically. */
  pricePerMonth: number | null;
  currency: string;
  limits: PlanLimits;
  summary: string;
  bestFor: string;
}

/** How long a new company gets the whole product for nothing. */
export const TRIAL_DAYS = Number(process.env.TRIAL_DAYS ?? 14);

const price = (envVar: string, fallback: number): number => {
  const raw = process.env[envVar]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const PLAN_CATALOG: Record<PlanKey, PlanDefinition> = {
  TRIAL: {
    key: 'TRIAL',
    name: 'Trial',
    pricePerMonth: 0,
    currency: 'USD',
    limits: { sites: 3, panels: 100, members: 5, inspectionsPerMonth: 50 },
    summary: `${TRIAL_DAYS} days of the full product, no card`,
    bestFor: 'One real site, one month of your normal cleaning round',
  },
  STARTER: {
    key: 'STARTER',
    name: 'Starter',
    pricePerMonth: price('PLAN_PRICE_STARTER', 29),
    currency: 'USD',
    limits: { sites: 10, panels: 500, members: 5, inspectionsPerMonth: 500 },
    summary: 'For a small O&M team running a handful of sites',
    bestFor: 'Up to 10 sites and 5 people',
  },
  GROWTH: {
    key: 'GROWTH',
    name: 'Growth',
    pricePerMonth: price('PLAN_PRICE_GROWTH', 99),
    currency: 'USD',
    limits: { sites: 50, panels: 5000, members: 20, inspectionsPerMonth: 5000 },
    summary: 'For an O&M contractor with a portfolio',
    bestFor: 'Up to 50 sites and 20 people',
  },
  ENTERPRISE: {
    key: 'ENTERPRISE',
    name: 'Enterprise',
    pricePerMonth: null,
    currency: 'USD',
    limits: { sites: 500, panels: 100000, members: 100, inspectionsPerMonth: 100000 },
    summary: 'Quoted per portfolio, with onboarding and a named contact',
    bestFor: 'Asset owners and operators above 50 sites',
  },
};

export const PAID_PLAN_KEYS: PlanKey[] = ['STARTER', 'GROWTH', 'ENTERPRISE'];

export const isPlanKey = (value: unknown): value is PlanKey =>
  typeof value === 'string' && (PLAN_KEYS as readonly string[]).includes(value);

export const planDefinition = (key: string | null | undefined): PlanDefinition =>
  (key && isPlanKey(key) ? PLAN_CATALOG[key] : PLAN_CATALOG.TRIAL);

export const METER_LABELS: Record<MeterKey, { one: string; many: string }> = {
  sites: { one: 'site', many: 'sites' },
  panels: { one: 'panel', many: 'panels' },
  members: { one: 'seat', many: 'seats' },
  inspectionsPerMonth: { one: 'inspection a month', many: 'inspections a month' },
};

export const meterLabel = (meter: MeterKey, count: number): string => {
  const label = METER_LABELS[meter];
  return count === 1 ? label.one : label.many;
};

/**
 * The plan to suggest when a company hits a limit: the cheapest plan above the current
 * one that actually raises this particular ceiling.
 */
export const suggestedUpgrade = (current: PlanKey, meter: MeterKey): PlanDefinition | null => {
  const currentLimits = planDefinition(current).limits;
  for (const key of ['STARTER', 'GROWTH', 'ENTERPRISE'] as PlanKey[]) {
    const candidate = PLAN_CATALOG[key];
    if (candidate.limits[meter] > currentLimits[meter]) return candidate;
  }
  return null;
};

/** Everything the web app needs to draw the plan cards, without a signed-in company. */
export const publicPlanCatalog = () =>
  PLAN_KEYS.map(key => {
    const plan = PLAN_CATALOG[key];
    return {
      key: plan.key,
      name: plan.name,
      pricePerMonth: plan.pricePerMonth,
      currency: plan.currency,
      limits: plan.limits,
      summary: plan.summary,
      bestFor: plan.bestFor,
    };
  });
