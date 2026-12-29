import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, siteScope } from '../lib/authorization';

const router = Router();

const createSiteSchema = z.object({
  name: z.string().min(2, 'Site name must be at least 2 characters'),
  location: z.string().min(2, 'Location is required'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  capacityKw: z.number().positive('Capacity in kW must be strictly positive'),
  installationDate: z.string().transform(str => new Date(str)),
  notes: z.string().optional(),
});

// GET /api/v1/sites - the caller's own sites only
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const sites = await prisma.solarSite.findMany({
      where: siteScope(req.org!.id),
      include: {
        _count: {
          select: { panels: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: sites.map(s => ({
        ...s,
        panelCount: s._count.panels,
      })),
    });
  } catch (err) {
    next(err);
  }
});
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, siteScope } from '../lib/authorization';
import { enforceLimit } from '../middleware/limits';

const router = Router();

const createSiteSchema = z.object({
  name: z.string().min(2, 'Site name must be at least 2 characters'),
  location: z.string().min(2, 'Location is required'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  capacityKw: z.number().positive('Capacity in kW must be strictly positive'),
  installationDate: z.string().transform(str => new Date(str)),
  notes: z.string().optional(),
});

// GET /api/v1/sites - the caller's own sites only
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const sites = await prisma.solarSite.findMany({
      where: siteScope(req.org!.id),
      include: {
        _count: {
          select: { panels: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: sites.map(s => ({
        ...s,
        panelCount: s._count.panels,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/sites/:id
router.get('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const site = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      include: {
        panels: {
          orderBy: { panelCode: 'asc' },
          include: {
            _count: {
              select: { inspections: true, measurements: true },
            },
          },
        },
      },
    });

    if (!site) {
      return notFound(res, 'Solar site');
    }

    return res.json({ success: true, data: site });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/sites
router.post(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  enforceLimit('sites'),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.parse(req.body);
    const userId = req.user!.id;
    const orgId = req.org!.id;

    const site = await prisma.solarSite.create({
      data: {
        ...data,
        userId,
        orgId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Solar site created successfully',
      data: site,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/sites/:id
router.put(
  '/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.partial().parse(req.body);

    const owned = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      select: { id: true },
    });

    if (!owned) {
      return notFound(res, 'Solar site');
    }

    const site = await prisma.solarSite.update({
      where: { id: owned.id },
      data,
    });

    return res.json({
      success: true,
      message: 'Solar site updated successfully',
      data: site,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/sites/:id
router.delete(
  '/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const owned = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      select: { id: true },
    });

    if (!owned) {
      return notFound(res, 'Solar site');
    }

    await prisma.solarSite.delete({ where: { id: owned.id } });

    return res.json({
      success: true,
      message: 'Solar site and associated panels deleted successfully',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
