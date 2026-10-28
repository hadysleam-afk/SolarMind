import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, optionalAuthenticate, AuthRequest } from '../middleware/auth';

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

// GET /api/v1/panels
router.get('/', optionalAuthenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { siteId, status } = req.query;

    const whereClause: any = {};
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
router.get('/:id', optionalAuthenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const panel = await prisma.solarPanel.findUnique({
      where: { id: req.params.id },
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
      return res.status(404).json({ success: false, error: 'Solar panel not found' });
    }

    return res.json({ success: true, data: panel });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/panels
router.post('/', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = createPanelSchema.parse(req.body);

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
      data,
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
router.put('/:id', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = createPanelSchema.partial().parse(req.body);

    const panel = await prisma.solarPanel.update({
      where: { id: req.params.id },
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
