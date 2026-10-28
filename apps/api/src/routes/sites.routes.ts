import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, optionalAuthenticate, AuthRequest } from '../middleware/auth';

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

// GET /api/v1/sites
router.get('/', optionalAuthenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const sites = await prisma.solarSite.findMany({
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
router.get('/:id', optionalAuthenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const site = await prisma.solarSite.findUnique({
      where: { id: req.params.id },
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
      return res.status(404).json({ success: false, error: 'Solar site not found' });
    }

    return res.json({ success: true, data: site });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/sites
router.post('/', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.parse(req.body);
    const userId = req.user!.id;

    const site = await prisma.solarSite.create({
      data: {
        ...data,
        userId,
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
router.put('/:id', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.partial().parse(req.body);

    const site = await prisma.solarSite.update({
      where: { id: req.params.id },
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
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await prisma.solarSite.delete({
      where: { id: req.params.id },
    });

    return res.json({
      success: true,
      message: 'Solar site and associated panels deleted successfully',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
