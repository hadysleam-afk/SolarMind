import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound } from '../lib/authorization';
import {
  DEFECT_SEVERITY,
  DEFAULT_SOILING_RATE_PER_DAY,
  DEFAULT_SPECIFIC_YIELD,
  cleaningDecision,
  defectCounterStopsAt,
  isDefectResolved,
  estimateSoilingLoss,
  rankPriorities,
  shortfallFraction,
} from '../lib/economics';
import {
  measuredPowerWatts,
  performanceRatioFor,
  readingExpectedPowerWatts,
} from '../lib/performance';

const router = Router();

const economicsSchema = z.object({
  currency: z.string().min(1).max(8).default('USD'),
  pricePerKwh: z.number().positive('The price of a kWh must be above zero'),
  cleaningCostPerVisit: z.number().positive('The cost of a cleaning visit must be above zero'),
  specificYieldKwhPerKwpPerDay: z.number().positive().max(12).optional(),
  soilingRatePerDay: z.number().positive().max(0.2).optional(),
  currentIntervalDays: z.number().int().positive().max(3650).optional(),
});

const siteIdSchema = z.object({
  siteId: z.string().uuid('Invalid site id'),
});

/** The site, if it belongs to the caller's organization. */
const loadSite = async (orgId: string, siteId: string) =>
  prisma.solarSite.findFirst({
    where: { id: siteId, orgId },
    include: { panels: true, economics: true },
  });

/**
 * Soiling measured from the site's own readings: for every module, its recent
 * performance ratio against the best ratio it has shown, weighted by module power.
 */
const measureSoiling = async (orgId: string, siteId: string) => {
  const measurements = await prisma.measurement.findMany({
    where: { orgId, panel: { siteId } },
    include: {
      panel: { select: { id: true, panelCode: true, ratedPowerWatts: true, tempCoeffPmax: true } },
    },
    orderBy: { measuredAt: 'asc' },
  });

  const byPanel = new Map<
    string,
    {
      panelCode: string;
      ratedPowerWatts: number;
      samples: Array<{ measuredAt: Date; performanceRatio: number; irradiance: number }>;
    }
  >();

  for (const m of measurements) {
    if (!(m.irradiance > 0) || !(m.voltage > 0) || !(m.current > 0)) continue;

    // lib/performance.ts is the only place this ratio is worked out. The physics service's
    // own answer is preferred when it exists, so a correction cannot make the report and
    // the soiling estimate disagree.
    const performanceRatio = performanceRatioFor(m, m.panel);
    if (performanceRatio === null) continue;

    const entry = byPanel.get(m.panel.id) ?? {
      panelCode: m.panel.panelCode,
      ratedPowerWatts: m.panel.ratedPowerWatts,
      samples: [],
    };
    entry.samples.push({ measuredAt: m.measuredAt, performanceRatio, irradiance: m.irradiance });
    byPanel.set(m.panel.id, entry);
  }

  const perPanel = [...byPanel.entries()].map(([panelId, entry]) => ({
    panelId,
    panelCode: entry.panelCode,
    ratedPowerWatts: entry.ratedPowerWatts,
    estimate: estimateSoilingLoss(entry.samples),
  }));

  const usable = perPanel.filter(p => p.estimate.lossFraction !== null);
  const totalWeight = usable.reduce((sum, p) => sum + p.ratedPowerWatts, 0);
  const weightedLoss =
    totalWeight > 0
      ? usable.reduce((sum, p) => sum + (p.estimate.lossFraction as number) * p.ratedPowerWatts, 0) / totalWeight
      : null;

  return {
    siteLossFraction: weightedLoss,
    panelsMeasured: usable.length,
    panelsWithReadings: perPanel.length,
    readings: perPanel.reduce((sum, p) => sum + p.estimate.readings, 0),
    // Never let a screen call this a measured soiling loss: it is the gap between the
    // module now and the module at its own best observed state.
    isMeasuredSoiling: false,
    method:
      'Deviation from each module\'s best observed performance ratio, using readings between 600 and 1100 W/m² only. ' +
      'Soiling, degradation, shading and sensor drift all sit inside it; measuring soiling itself needs a clean reference module.',
    panels: perPanel.map(p => ({
      panelId: p.panelId,
      panelCode: p.panelCode,
      lossPercent: p.estimate.lossFraction === null ? null : Math.round(p.estimate.lossFraction * 1000) / 10,
      readings: p.estimate.readings,
      droppedOutOfWindow: p.estimate.droppedOutOfWindow,
      basis: p.estimate.basis,
    })),
  };
};

// GET /api/v1/decisions/cleaning?siteId=...
router.get(
  '/cleaning',
  authenticate,
  requireOrg,
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const { siteId } = siteIdSchema.parse(req.query);
      const site = await loadSite(req.org!.id, siteId);
      if (!site) return notFound(res, 'Solar site');

      const soiling = await measureSoiling(req.org!.id, siteId);

      const economics = site.economics;
      const specificYield = economics?.specificYieldKwhPerKwpPerDay ?? DEFAULT_SPECIFIC_YIELD;
      const soilingRate = economics?.soilingRatePerDay ?? DEFAULT_SOILING_RATE_PER_DAY;

      const defaultsUsed: string[] = [];
      if (economics?.specificYieldKwhPerKwpPerDay === null || economics === null) defaultsUsed.push('specific yield');
      if (economics?.soilingRatePerDay === null || economics === null) defaultsUsed.push('soiling rate');

      const decision =
        economics && soiling.siteLossFraction !== null
          ? cleaningDecision({
              capacityKw: site.capacityKw,
              pricePerKwh: economics.pricePerKwh,
              cleaningCostPerVisit: economics.cleaningCostPerVisit,
              specificYieldKwhPerKwpPerDay: specificYield,
              soilingRatePerDay: soilingRate,
              currentLossFraction: soiling.siteLossFraction,
              currentIntervalDays: economics.currentIntervalDays,
              defaultsUsed,
            })
          : null;

      const missing: string[] = [];
      if (!economics) missing.push('economics');
      if (soiling.siteLossFraction === null) missing.push('readings');

      return res.json({
        success: true,
        data: {
          site: { id: site.id, name: site.name, capacityKw: site.capacityKw, currency: economics?.currency ?? null },
          economics: economics
            ? {
                currency: economics.currency,
                pricePerKwh: economics.pricePerKwh,
                cleaningCostPerVisit: economics.cleaningCostPerVisit,
                specificYieldKwhPerKwpPerDay: economics.specificYieldKwhPerKwpPerDay,
                soilingRatePerDay: economics.soilingRatePerDay,
                currentIntervalDays: economics.currentIntervalDays,
                updatedAt: economics.updatedAt,
              }
            : null,
          soiling,
          decision,
          missing,
          defaults: {
            specificYieldKwhPerKwpPerDay: DEFAULT_SPECIFIC_YIELD,
            soilingRatePerDay: DEFAULT_SOILING_RATE_PER_DAY,
            usedSpecificYield: specificYield,
            usedSoilingRate: soilingRate,
            specificYieldIsDefault: economics?.specificYieldKwhPerKwpPerDay === null || economics === null,
            soilingRateIsDefault: economics?.soilingRatePerDay === null || economics === null,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/v1/decisions/cleaning?siteId=... - the customer's own numbers
router.put(
  '/cleaning',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const { siteId } = siteIdSchema.parse(req.query);
      const site = await loadSite(req.org!.id, siteId);
      if (!site) return notFound(res, 'Solar site');

      const data = economicsSchema.parse(req.body);

      const economics = await prisma.siteEconomics.upsert({
        where: { siteId },
        update: { ...data, orgId: req.org!.id },
        create: { ...data, siteId, orgId: req.org!.id },
      });

      return res.json({ success: true, data: { economics } });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/decisions/priorities?siteId=...
router.get(
  '/priorities',
  authenticate,
  requireOrg,
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
      if (siteId) siteIdSchema.parse({ siteId });

      const inspections = await prisma.inspection.findMany({
        where: {
          orgId: req.org!.id,
          status: { in: ['FLAGGED', 'REVIEW_NEEDED'] },
          ...(siteId ? { panel: { siteId } } : {}),
        },
        include: {
          panel: { include: { site: { include: { economics: true } } } },
          prediction: true,
          // A defect stops costing money when the job that fixes it is verified or canceled.
          // The work order is the record of that, so the list follows it instead of keeping a
          // second copy of the same fact on the inspection.
          workOrders: {
            select: { status: true, completedAt: true, verifiedAt: true, canceledAt: true },
          },
          // The reading this inspection actually took, so the fault can be priced from what
          // the module measured rather than from its class.
          measurements: { orderBy: { measuredAt: 'desc' }, take: 1 },
        },
        orderBy: { inspectionDate: 'desc' },
        take: 200,
      });

      const open = inspections.filter(ins => !isDefectResolved(ins.workOrders));
      const resolvedIssues = inspections.length - open.length;

      // One row per module and fault type. Every inspection writes its own row, so a module
      // that was looked at twelve times listed the same defect twelve times; the list keeps
      // the latest inspection for each module and fault, and counts the ones behind it.
      const byDefect = new Map<string, { inspection: (typeof open)[number]; count: number }>();
      for (const ins of open) {
        const key = `${ins.panelId}|${ins.prediction?.predictedClass ?? 'unclassified'}`;
        const existing = byDefect.get(key);
        if (existing) existing.count += 1;
        else byDefect.set(key, { inspection: ins, count: 1 });
      }
      const defects = [...byDefect.values()];

      const items = defects.map(({ inspection: ins, count }) => {
        const reading = ins.measurements[0];
        const ratio = reading ? performanceRatioFor(reading, ins.panel) : null;

        return {
          inspectionCount: count,
          inspectionId: ins.id,
          predictedClass: ins.prediction?.predictedClass ?? null,
          panelCode: ins.panel.panelCode,
          siteName: ins.panel.site.name,
          ratedPowerWatts: ins.panel.ratedPowerWatts,
          inspectionDate: ins.inspectionDate,
          // Finished-but-unverified work stops the counter on the day it was completed.
          now: defectCounterStopsAt(ins.workOrders),
          pricePerKwh: ins.panel.site.economics?.pricePerKwh ?? null,
          currency: ins.panel.site.economics?.currency ?? null,
          specificYieldKwhPerKwpPerDay: ins.panel.site.economics?.specificYieldKwhPerKwpPerDay ?? null,
          measuredShortfallFraction: shortfallFraction(ratio),
          measuredPowerWatts: reading ? measuredPowerWatts(reading) : null,
          expectedPowerWatts: reading ? readingExpectedPowerWatts(reading, ins.panel) : null,
        };
      });

      const ranked = rankPriorities(items, null);

      const measured = ranked.filter(i => i.basis === 'MEASURED');
      const estimated = ranked.filter(i => i.basis !== 'MEASURED');
      const withPrice = measured.filter(i => i.dailyLoss !== null).length;

      return res.json({
        success: true,
        data: {
          items: ranked,
          totals: {
            openIssues: ranked.length,
            // Defects, not inspection rows: twelve visits to one faulty module are one defect.
            openInspections: open.length,
            resolvedIssues,
            /** Faults priced from a reading this inspection took. */
            measuredIssues: measured.length,
            /** Faults with no reading behind them: ordered by class weight, no money. */
            estimatedIssues: estimated.length,
            pricedIssues: withPrice,
            unpricedIssues: ranked.length - withPrice,
            expectedLoss: ranked.reduce((sum, i) => sum + (i.expectedLoss ?? 0), 0),
            expectedLossBasis: withPrice > 0 ? 'MEASURED' : 'UNAVAILABLE',
          },
          severityDefaults: DEFECT_SEVERITY,
          severityNote:
            'A class weight is a documented guess used only to order faults that have no reading. It never becomes a money figure.',
          note:
            estimated.length > 0
              ? `${estimated.length} of ${ranked.length} open faults have no usable reading, so they are ordered by class weight and carry no money figure. Re-inspect with readings to price them.`
              : null,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
