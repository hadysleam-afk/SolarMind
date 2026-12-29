import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, panelScope, siteScope } from '../lib/authorization';

const router = Router();

const createPanelSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
  panelCode: z.string().min(2, 'Panel code is required (e.g. STR-01-MOD-04)'),
  manufacturer: z.string().min(2, 'Manufacturer is required'),
  modelNumber: z.string().min(2, 'Model number is required'),
  ratedPowerWatts: z.number().positive().default(400.0),
  ratedVmp: z.number().positive().default(41.0),
  ratedImp: z.number().positive().default(9.76),
  ratedVoc: z.number().positive().default(49.5),
  ratedIsc: z.number().positive().default(10.3),
  surfaceAreaM2: z.number().positive().default(1.95),
  tempCoeffPmax: z.number().default(-0.38),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'DEGRADED', 'INACTIVE']).default('ACTIVE'),
});

// GET /api/v1/panels - only panels on the caller's own sites
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const { siteId, status } = req.query;

    const whereClause: any = { ...panelScope(req.org!.id) };
    if (siteId) whereClause.siteId = String(siteId);
    if (status) whereClause.status = String(status);

    const panels = await prisma.solarPanel.findMany({
      where: whereClause,
      include: {
        site: {
          select: { id: true, name: true, location: true },
        },
        _count: {
          select: { inspections: true, measurements: true },
        },
      },
      orderBy: { panelCode: 'asc' },
    });

    return res.json({ success: true, data: panels });
  } catch (err) {
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, panelScope, siteScope } from '../lib/authorization';
import { enforceLimit } from '../middleware/limits';

const router = Router();

const createPanelSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
  panelCode: z.string().min(2, 'Panel code is required (e.g. STR-01-MOD-04)'),
  manufacturer: z.string().min(2, 'Manufacturer is required'),
  modelNumber: z.string().min(2, 'Model number is required'),
  ratedPowerWatts: z.number().positive().default(400.0),
  ratedVmp: z.number().positive().default(41.0),
  ratedImp: z.number().positive().default(9.76),
  ratedVoc: z.number().positive().default(49.5),
  ratedIsc: z.number().positive().default(10.3),
  surfaceAreaM2: z.number().positive().default(1.95),
  tempCoeffPmax: z.number().default(-0.38),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'DEGRADED', 'INACTIVE']).default('ACTIVE'),
});

// GET /api/v1/panels - only panels on the caller's own sites
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const { siteId, status } = req.query;

    const whereClause: any = { ...panelScope(req.org!.id) };
    if (siteId) whereClause.siteId = String(siteId);
    if (status) whereClause.status = String(status);

    const panels = await prisma.solarPanel.findMany({
      where: whereClause,
      include: {
        site: {
          select: { id: true, name: true, location: true },
        },
        _count: {
          select: { inspections: true, measurements: true },
        },
      },
      orderBy: { panelCode: 'asc' },
    });

    return res.json({ success: true, data: panels });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/panels/:id
router.get('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const panel = await prisma.solarPanel.findFirst({
      where: { id: req.params.id, ...panelScope(req.org!.id) },
      include: {
        site: true,
        inspections: {
          include: { prediction: true },
          orderBy: { inspectionDate: 'desc' },
          take: 10,
        },
        measurements: {
          orderBy: { measuredAt: 'desc' },
          take: 30,
        },
        maintenance: {
          orderBy: { maintenanceDate: 'desc' },
        },
      },
    });

    if (!panel) {
      return notFound(res, 'Solar panel');
    }

    return res.json({ success: true, data: panel });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/panels
router.post(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  enforceLimit('panels'),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createPanelSchema.parse(req.body);

    // A panel may only be added to a site the caller owns.
    const site = await prisma.solarSite.findFirst({
      where: { id: data.siteId, ...siteScope(req.org!.id) },
      select: { id: true },
    });

    if (!site) {
      return notFound(res, 'Solar site');
    }

    const existing = await prisma.solarPanel.findUnique({
      where: { panelCode: data.panelCode },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        error: `A panel with code '${data.panelCode}' already exists.`,
      });
    }

    const panel = await prisma.solarPanel.create({
      data: { ...data, orgId: req.org!.id },
    });

    return res.status(201).json({
      success: true,
      message: 'Solar panel registered successfully',
      data: panel,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/panels/:id
router.put(
  '/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createPanelSchema.partial().parse(req.body);

    const owned = await prisma.solarPanel.findFirst({
      where: { id: req.params.id, ...panelScope(req.org!.id) },
      select: { id: true },
    });

    if (!owned) {
      return notFound(res, 'Solar panel');
    }

    // Moving a panel to another site is only allowed when the caller owns that site too.
    if (data.siteId) {
      const targetSite = await prisma.solarSite.findFirst({
        where: { id: data.siteId, ...siteScope(req.org!.id) },
        select: { id: true },
      });
      if (!targetSite) {
        return notFound(res, 'Solar site');
      }
    }

    const panel = await prisma.solarPanel.update({
      where: { id: owned.id },
      data,
    });

    return res.json({
      success: true,
      message: 'Solar panel updated successfully',
      data: panel,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
