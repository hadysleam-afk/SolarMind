import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { inspectionScope, measurementScope, panelScope, siteScope } from '../lib/authorization';
import { aiService } from '../services/aiService';

const router = Router();

// GET /api/v1/analytics/overview - aggregated metrics for the caller's own fleet
router.get('/overview', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;

    const [panelCount, siteCount, inspectionCount, predictionGroups, predictionCount, mockCount, recentInspections, measurements] =
      await Promise.all([
        prisma.solarPanel.count({ where: panelScope(orgId) }),
        prisma.solarSite.count({ where: siteScope(orgId) }),
        prisma.inspection.count({ where: inspectionScope(orgId) }),
        // Counted in the database. Reading every prediction row into the process to tally
        // them works on a demo fleet and stops working on a real one.
        prisma.prediction.groupBy({
          by: ['predictedClass'],
          where: { inspection: inspectionScope(orgId) },
          _count: { _all: true },
        }),
        prisma.prediction.count({ where: { inspection: inspectionScope(orgId) } }),
        prisma.prediction.count({ where: { inspection: inspectionScope(orgId), isMock: true } }),
        prisma.inspection.findMany({
          where: inspectionScope(orgId),
          take: 5,
          orderBy: { inspectionDate: 'desc' },
          include: {
            panel: { select: { panelCode: true, site: { select: { name: true } } } },
            prediction: true,
          },
        }),
        // The newest readings, walked below into one current reading per panel. Summing a
        // window of readings would report whichever panel was sampled most often, not the
        // fleet: a panel read ten times would count ten times.
        prisma.measurement.findMany({
          where: measurementScope(orgId),
          take: 20000,
          orderBy: { measuredAt: 'desc' },
          select: {
            panelId: true,
            electricalPower: true,
            efficiencyPercent: true,
            isSimulated: true,
          },
        }),
      ]);

    // Aggregate class distribution
    const classDistribution: Record<string, number> = {
      Clean: 0,
      'Bird-Drop': 0,
      Dusty: 0,
      'Snow-Covered': 0,
      'Electrical-Damage': 0,
      'Physical-Damage': 0,
    };

    predictionGroups.forEach(group => {
      if (classDistribution[group.predictedClass] !== undefined) {
        classDistribution[group.predictedClass] = group._count._all;
      }
    });

    // One reading per panel: the most recent one, since the list arrives newest first.
    const latestByPanel = new Map<string, (typeof measurements)[number]>();
    for (const m of measurements) {
      if (!latestByPanel.has(m.panelId)) latestByPanel.set(m.panelId, m);
    }

    // A reading whose calculation did not run has no efficiency and no power, so it cannot
    // enter either figure. With no readings at all the answer is zero, not a stand-in
    // number: an empty fleet has no efficiency.
    const computed = Array.from(latestByPanel.values()).filter(
      m => typeof m.efficiencyPercent === 'number' && typeof m.electricalPower === 'number'
    );

    const avgEfficiency =
      computed.length > 0
        ? computed.reduce((acc, m) => acc + m.efficiencyPercent, 0) / computed.length
        : 0;

    const totalPowerKw =
      computed.length > 0
        ? computed.reduce((acc, m) => acc + m.electricalPower, 0) / 1000
        : 0;

    // Health of the connected Python service
    const serviceHealth = await aiService.checkHealth();

    return res.json({
      success: true,
      data: {
        registeredPanels: panelCount,
        registeredSites: siteCount,
        completedInspections: inspectionCount,
        classDistribution,
        mockPredictionsCount: mockCount,
        realPredictionsCount: predictionCount - mockCount,
        averageEfficiencyPercent: Math.round(avgEfficiency * 10) / 10,
        totalMonitoredPowerKw: Math.round(totalPowerKw * 10) / 10,
        recentInspections: recentInspections.map(ins => ({
          id: ins.id,
          panelCode: ins.panel.panelCode,
          siteName: ins.panel.site.name,
          inspectionDate: ins.inspectionDate,
          predictedClass: ins.prediction?.predictedClass || 'Unknown',
          confidence: ins.prediction?.confidence || 0,
          status: ins.status,
          isMock: ins.prediction?.isMock ?? false,
        })),
        systemStatus: {
          aiServiceOnline: serviceHealth.isOnline,
          databaseStatus: 'CONNECTED',
          isDemoMode: mockCount > 0,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/analytics/time-series - telemetry from the caller's own panels
router.get('/time-series', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const { panelId, limit = '50' } = req.query;

    const whereClause: any = { ...measurementScope(req.org!.id) };
    if (panelId) whereClause.panelId = String(panelId);

    const requested = parseInt(String(limit), 10);
    if (Number.isNaN(requested)) {
      return res.status(400).json({
        success: false,
        error: 'limit must be a whole number',
        code: 'INVALID_LIMIT',
      });
    }
    const take = Math.min(200, Math.max(1, requested));

    const measurements = await prisma.measurement.findMany({
      where: whereClause,
      orderBy: { measuredAt: 'asc' },
      take,
      include: {
        panel: {
          select: { panelCode: true },
        },
      },
    });

    return res.json({
      success: true,
      data: measurements.map(m => ({
        id: m.id,
        panelCode: m.panel.panelCode,
        measuredAt: m.measuredAt,
        voltage: m.voltage,
        current: m.current,
        irradiance: m.irradiance,
        ambientTemp: m.ambientTemp,
        cellTemp: m.cellTemp,
        electricalPower: m.electricalPower,
        solarInputPower: m.solarInputPower,
        efficiencyPercent: m.efficiencyPercent,
        isSimulated: m.isSimulated,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
