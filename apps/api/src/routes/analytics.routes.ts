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

    const [panelCount, siteCount, inspectionCount, predictions, recentInspections, measurements] =
      await Promise.all([
        prisma.solarPanel.count({ where: panelScope(orgId) }),
        prisma.solarSite.count({ where: siteScope(orgId) }),
        prisma.inspection.count({ where: inspectionScope(orgId) }),
        prisma.prediction.findMany({
          where: { inspection: inspectionScope(orgId) },
          select: { predictedClass: true, isMock: true },
        }),
        prisma.inspection.findMany({
          where: inspectionScope(orgId),
          take: 5,
          orderBy: { inspectionDate: 'desc' },
          include: {
            panel: { select: { panelCode: true, site: { select: { name: true } } } },
            prediction: true,
          },
        }),
        prisma.measurement.findMany({
          where: measurementScope(orgId),
          take: 100,
          orderBy: { measuredAt: 'desc' },
          select: { electricalPower: true, efficiencyPercent: true, isSimulated: true },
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

    let mockCount = 0;
    predictions.forEach(p => {
      if (classDistribution[p.predictedClass] !== undefined) {
        classDistribution[p.predictedClass]++;
      }
      if (p.isMock) mockCount++;
    });

    // A reading whose calculation did not run has no efficiency and no power. It is still
    // a reading, and it is still counted as one, but it cannot enter an average.
    const computed = measurements.filter(
      m => typeof m.efficiencyPercent === 'number' && typeof m.electricalPower === 'number'
    );

    const avgEfficiency =
      computed.length > 0
        ? computed.reduce((acc, m) => acc + (m.efficiencyPercent as number), 0) / computed.length
        : 0;

    const totalPowerKw =
      computed.length > 0
        ? computed.reduce((acc, m) => acc + (m.electricalPower as number), 0) / 1000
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
        realPredictionsCount: predictions.length - mockCount,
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

    const take = Math.min(200, Math.max(10, parseInt(String(limit), 10)));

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
