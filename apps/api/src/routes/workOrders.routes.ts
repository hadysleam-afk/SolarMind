import { Router, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound } from '../lib/authorization';
import { DEFAULT_SPECIFIC_YIELD, DEFECT_SEVERITY, rankPriorities, severityFor } from '../lib/economics';
import {
  PRIORITY_BANDS,
  WORK_ORDER_STATUSES,
  WorkOrderStatus,
  availableTransitions,
  checkTransition,
  isManager,
  isOverdue,
  priorityBandFor,
} from '../lib/workOrders';

const router = Router();

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `work-order-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error(`Unsupported file type: ${file.mimetype}. Only JPEG, PNG, WEBP and BMP are supported.`));
  },
});

const IMAGE_CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

const createSchema = z
  .object({
    inspectionId: z.string().uuid().optional(),
    siteId: z.string().uuid().optional(),
    panelId: z.string().uuid().optional(),
    title: z.string().min(3, 'Give the job a title of at least 3 characters').max(160).optional(),
    description: z.string().max(4000).optional(),
    assigneeId: z.string().uuid().optional(),
    dueDate: z.string().optional(),
    priorityBand: z.enum(['URGENT', 'HIGH', 'MEDIUM', 'LOW']).optional(),
    costAmount: z.number().nonnegative().optional(),
    costCurrency: z.string().min(1).max(8).optional(),
    partsUsed: z.string().max(1000).optional(),
  })
  .refine(v => Boolean(v.inspectionId || v.siteId), { message: 'Say which site the job belongs to' });

const updateSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  description: z.string().max(4000).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  priorityBand: z.enum(['URGENT', 'HIGH', 'MEDIUM', 'LOW']).optional(),
  costAmount: z.number().nonnegative().nullable().optional(),
  costCurrency: z.string().min(1).max(8).nullable().optional(),
  partsUsed: z.string().max(1000).nullable().optional(),
});

const transitionSchema = z.object({
  status: z.enum(WORK_ORDER_STATUSES),
  message: z.string().max(2000).optional(),
});

const noteSchema = z.object({ message: z.string().min(1, 'Write a note first').max(4000) });

const listQuerySchema = z.object({
  status: z.string().optional(),
  assigneeId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
  overdue: z.enum(['true', 'false']).optional(),
  openOnly: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().positive().max(200).default(100),
  offset: z.coerce.number().int().nonnegative().default(0),
});

const OPEN_STATUSES = ['OPEN', 'ASSIGNED', 'IN_PROGRESS'];

const serialize = (wo: any, role: string, userId: string) => {
  const overdue = isOverdue(wo.dueDate, wo.status);
  return {
    id: wo.id,
    title: wo.title,
    description: wo.description,
    status: wo.status,
    priorityBand: wo.priorityBand,
    priorityScore: wo.priorityScore,
    currency: wo.currency,
    predictedClass: wo.predictedClass,
    defectSeverity: wo.defectSeverity,
    dueDate: wo.dueDate,
    isOverdue: overdue,
    assignee: wo.assignee ? { id: wo.assignee.id, name: wo.assignee.name, email: wo.assignee.email } : null,
    createdBy: wo.createdBy ? { id: wo.createdBy.id, name: wo.createdBy.name } : null,
    site: wo.site ? { id: wo.site.id, name: wo.site.name, capacityKw: wo.site.capacityKw } : null,
    panel: wo.panel ? { id: wo.panel.id, panelCode: wo.panel.panelCode } : null,
    inspectionId: wo.inspectionId,
    costAmount: wo.costAmount,
    costCurrency: wo.costCurrency,
    partsUsed: wo.partsUsed,
    completedAt: wo.completedAt,
    verifiedAt: wo.verifiedAt,
    canceledAt: wo.canceledAt,
    createdAt: wo.createdAt,
    updatedAt: wo.updatedAt,
    photoCount: wo._count?.photos ?? undefined,
    availableTransitions: availableTransitions({
      from: wo.status as WorkOrderStatus,
      role,
      isAssignee: Boolean(wo.assigneeId) && wo.assigneeId === userId,
      hasAssignee: Boolean(wo.assigneeId),
    }).map(t => ({ to: t.to, label: t.label })),
  };
};

const loadWorkOrder = async (orgId: string, id: string) =>
  prisma.workOrder.findFirst({
    where: { id, orgId },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
      site: { select: { id: true, name: true, capacityKw: true } },
      panel: { select: { id: true, panelCode: true } },
      _count: { select: { photos: true } },
    },
  });

const memberOf = async (orgId: string, userId: string) =>
  prisma.membership.findFirst({ where: { orgId, userId }, select: { userId: true } });

const logEvent = (
  orgId: string,
  workOrderId: string,
  actorId: string,
  kind: string,
  extra: { fromStatus?: string; toStatus?: string; message?: string; metadata?: unknown } = {}
) =>
  prisma.workOrderEvent.create({
    data: {
      orgId,
      workOrderId,
      actorId,
      kind,
      fromStatus: extra.fromStatus,
      toStatus: extra.toStatus,
      message: extra.message,
      metadataJson: extra.metadata === undefined ? null : JSON.stringify(extra.metadata),
    },
  });

// POST /api/v1/work-orders - open a job, from an inspection or by hand
router.post(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.org!.id;
      const userId = req.user!.id;
      const data = createSchema.parse(req.body);

      let siteId = data.siteId;
      let panelId = data.panelId;
      let predictedClass: string | null = null;
      let defectSeverity: number | null = null;
      let priorityScore: number | null = null;
      let currency: string | null = null;
      let defaultTitle: string | null = null;

      if (data.inspectionId) {
        const inspection = await prisma.inspection.findFirst({
          where: { id: data.inspectionId, orgId },
          include: {
            prediction: true,
            panel: { include: { site: { include: { economics: true } } } },
          },
        });
        if (!inspection) return notFound(res, 'Inspection');

        siteId = inspection.panel.siteId;
        panelId = inspection.panel.id;
        predictedClass = inspection.prediction?.predictedClass ?? null;
        defectSeverity = severityFor(predictedClass);
        currency = inspection.panel.site.economics?.currency ?? null;

        // The same calculation the priority screen uses, so the job carries the
        // figure the customer was shown, not a second estimate.
        const [ranked] = rankPriorities(
          [
            {
              inspectionId: inspection.id,
              predictedClass,
              panelCode: inspection.panel.panelCode,
              siteName: inspection.panel.site.name,
              ratedPowerWatts: inspection.panel.ratedPowerWatts,
              inspectionDate: inspection.inspectionDate,
              pricePerKwh: inspection.panel.site.economics?.pricePerKwh ?? null,
              currency,
              specificYieldKwhPerKwpPerDay:
                inspection.panel.site.economics?.specificYieldKwhPerKwpPerDay ?? DEFAULT_SPECIFIC_YIELD,
            },
          ],
          currency
        );
        priorityScore = ranked.expectedLoss;
        defaultTitle = predictedClass
          ? `${predictedClass} on ${inspection.panel.panelCode}`
          : `Inspection on ${inspection.panel.panelCode}`;
      }

      if (!siteId) return notFound(res, 'Solar site');
      const site = await prisma.solarSite.findFirst({
        where: { id: siteId, orgId },
        include: { economics: true },
      });
      if (!site) return notFound(res, 'Solar site');

      if (panelId) {
        const panel = await prisma.solarPanel.findFirst({ where: { id: panelId, orgId, siteId } });
        if (!panel) return notFound(res, 'Solar panel');
      }

      if (data.assigneeId && !(await memberOf(orgId, data.assigneeId))) {
        return res.status(400).json({ success: false, error: 'That person is not a member of your company' });
      }

      currency = currency ?? site.economics?.currency ?? null;

      const workOrder = await prisma.workOrder.create({
        data: {
          orgId,
          siteId,
          panelId: panelId ?? null,
          inspectionId: data.inspectionId ?? null,
          title: data.title ?? defaultTitle ?? 'Work order',
          description: data.description ?? null,
          status: data.assigneeId ? 'ASSIGNED' : 'OPEN',
          priorityBand: data.priorityBand ?? priorityBandFor(defectSeverity),
          priorityScore,
          currency,
          predictedClass,
          defectSeverity,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          assigneeId: data.assigneeId ?? null,
          createdById: userId,
          costAmount: data.costAmount ?? null,
          costCurrency: data.costCurrency ?? currency,
          partsUsed: data.partsUsed ?? null,
        },
      });

      await logEvent(orgId, workOrder.id, userId, 'CREATED', {
        toStatus: workOrder.status,
        metadata: { inspectionId: data.inspectionId ?? null, priorityScore },
      });
      if (data.assigneeId) {
        await logEvent(orgId, workOrder.id, userId, 'ASSIGNED', {
          message: 'Assigned when the job was opened',
          metadata: { assigneeId: data.assigneeId },
        });
      }

      const full = await loadWorkOrder(orgId, workOrder.id);
      return res.status(201).json({ success: true, data: { workOrder: serialize(full, req.org!.role, userId) } });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/work-orders - the board, with filters
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const q = listQuerySchema.parse(req.query);

    const where: any = { orgId };
    if (q.status) {
      const statuses = q.status.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const invalid = statuses.filter(s => !WORK_ORDER_STATUSES.includes(s as any));
      if (invalid.length) {
        return res.status(400).json({ success: false, error: `Unknown status: ${invalid.join(', ')}` });
      }
      where.status = { in: statuses };
    }
    if (q.openOnly === 'true') where.status = { in: OPEN_STATUSES };
    if (q.assigneeId) where.assigneeId = q.assigneeId;
    if (q.siteId) where.siteId = q.siteId;
    if (q.overdue === 'true') {
      where.dueDate = { lt: new Date() };
      where.status = where.status ?? { in: OPEN_STATUSES };
    }

    const [total, workOrders] = await Promise.all([
      prisma.workOrder.count({ where }),
      prisma.workOrder.findMany({
        where,
        include: {
          assignee: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true } },
          site: { select: { id: true, name: true, capacityKw: true } },
          panel: { select: { id: true, panelCode: true } },
          _count: { select: { photos: true } },
        },
        orderBy: [{ priorityScore: 'desc' }, { createdAt: 'desc' }],
        take: q.limit,
        skip: q.offset,
      }),
    ]);

    const items = workOrders
      .map(wo => serialize(wo, req.org!.role, req.user!.id))
      .filter(wo => (q.overdue === 'true' ? wo.isOverdue : true));

    return res.json({ success: true, data: { total, count: items.length, workOrders: items } });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/work-orders/summary - the numbers on the board
router.get('/summary', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const [open, overdue, byStatus, unassigned] = await Promise.all([
      prisma.workOrder.count({ where: { orgId, status: { in: OPEN_STATUSES } } }),
      prisma.workOrder.count({
        where: { orgId, status: { in: OPEN_STATUSES }, dueDate: { lt: new Date() } },
      }),
      prisma.workOrder.groupBy({ by: ['status'], where: { orgId }, _count: { _all: true } }),
      prisma.workOrder.count({ where: { orgId, status: 'OPEN', assigneeId: null } }),
    ]);

    return res.json({
      success: true,
      data: {
        open,
        overdue,
        unassigned,
        byStatus: byStatus.reduce<Record<string, number>>((acc, row) => {
          acc[row.status] = row._count._all;
          return acc;
        }, {}),
        priorityBands: PRIORITY_BANDS,
        severityDefaults: DEFECT_SEVERITY,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/work-orders/:id - the card, its history and its photos
router.get('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const wo = await loadWorkOrder(orgId, req.params.id);
    if (!wo) return notFound(res, 'Work order');

    const [events, photos] = await Promise.all([
      prisma.workOrderEvent.findMany({
        where: { workOrderId: wo.id, orgId },
        include: { actor: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.workOrderPhoto.findMany({ where: { workOrderId: wo.id, orgId }, orderBy: { createdAt: 'asc' } }),
    ]);

    return res.json({
      success: true,
      data: {
        workOrder: {
          ...serialize(wo, req.org!.role, req.user!.id),
          events: events.map(e => ({
            id: e.id,
            kind: e.kind,
            actor: e.actor ? { id: e.actor.id, name: e.actor.name } : null,
            fromStatus: e.fromStatus,
            toStatus: e.toStatus,
            message: e.message,
            metadata: e.metadataJson ? JSON.parse(e.metadataJson) : null,
            createdAt: e.createdAt,
          })),
          photos: photos.map(p => ({
            id: p.id,
            originalFilename: p.originalFilename,
            createdAt: p.createdAt,
            url: `/api/v1/work-orders/${wo.id}/photos/${p.id}`,
          })),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/work-orders/:id - edit the job (owners/admins), costs by its assignee too
router.patch('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const userId = req.user!.id;
    const role = req.org!.role;
    const existing = await loadWorkOrder(orgId, req.params.id);
    if (!existing) return notFound(res, 'Work order');

    const data = updateSchema.parse(req.body);
    const manager = isManager(role);
    const assignee = existing.assigneeId === userId;

    const managerFields = ['title', 'description', 'assigneeId', 'dueDate', 'priorityBand'] as const;
    const workerFields = ['costAmount', 'costCurrency', 'partsUsed'] as const;

    const touchingManagerField = managerFields.some(f => data[f] !== undefined);
    const touchingWorkerField = workerFields.some(f => data[f] !== undefined);

    if (touchingManagerField && !manager) {
      return res.status(403).json({ success: false, error: 'Only an owner or admin can change these fields' });
    }
    if (touchingWorkerField && !(manager || assignee)) {
      return res.status(403).json({ success: false, error: 'Only the assignee or an owner/admin can record cost and parts' });
    }
    if (existing.status === 'VERIFIED' && (touchingManagerField || touchingWorkerField)) {
      return res.status(409).json({ success: false, error: 'A verified job is closed for editing' });
    }

    const update: any = {};
    const events: Array<() => Promise<unknown>> = [];

    if (data.title !== undefined && data.title !== existing.title) {
      update.title = data.title;
      events.push(() => logEvent(orgId, existing.id, userId, 'EDITED', { message: 'Title changed', metadata: { from: existing.title, to: data.title } }));
    }
    if (data.description !== undefined) {
      update.description = data.description;
      events.push(() => logEvent(orgId, existing.id, userId, 'EDITED', { message: 'Description changed' }));
    }
    if (data.dueDate !== undefined) {
      update.dueDate = data.dueDate ? new Date(data.dueDate) : null;
      events.push(() => logEvent(orgId, existing.id, userId, 'DUE_CHANGED', { metadata: { dueDate: update.dueDate } }));
    }
    if (data.priorityBand !== undefined && data.priorityBand !== existing.priorityBand) {
      update.priorityBand = data.priorityBand;
      events.push(() =>
        logEvent(orgId, existing.id, userId, 'PRIORITY_CHANGED', {
          message: 'Priority set by hand',
          metadata: { from: existing.priorityBand, to: data.priorityBand },
        })
      );
    }
    if (data.costAmount !== undefined || data.costCurrency !== undefined || data.partsUsed !== undefined) {
      if (data.costAmount !== undefined) update.costAmount = data.costAmount;
      if (data.costCurrency !== undefined) update.costCurrency = data.costCurrency;
      if (data.partsUsed !== undefined) update.partsUsed = data.partsUsed;
      events.push(() =>
        logEvent(orgId, existing.id, userId, 'COST_UPDATED', {
          metadata: {
            costAmount: update.costAmount ?? existing.costAmount,
            costCurrency: update.costCurrency ?? existing.costCurrency,
            partsUsed: update.partsUsed ?? existing.partsUsed,
          },
        })
      );
    }

    if (data.assigneeId !== undefined) {
      if (data.assigneeId && !(await memberOf(orgId, data.assigneeId))) {
        return res.status(400).json({ success: false, error: 'That person is not a member of your company' });
      }
      update.assigneeId = data.assigneeId;
      if (data.assigneeId && existing.status === 'OPEN') update.status = 'ASSIGNED';
      if (!data.assigneeId && existing.status === 'ASSIGNED') update.status = 'OPEN';
      events.push(() =>
        logEvent(orgId, existing.id, userId, 'ASSIGNED', {
          fromStatus: existing.status,
          toStatus: update.status ?? existing.status,
          metadata: { assigneeId: data.assigneeId },
        })
      );
    }

    if (Object.keys(update).length === 0) {
      return res.json({ success: true, data: { workOrder: serialize(existing, role, userId) } });
    }

    await prisma.workOrder.update({ where: { id: existing.id }, data: update });
    for (const write of events) await write();

    const full = await loadWorkOrder(orgId, existing.id);
    return res.json({ success: true, data: { workOrder: serialize(full, role, userId) } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/work-orders/:id/transition - move the job along its lifecycle
router.post('/:id/transition', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const userId = req.user!.id;
    const role = req.org!.role;
    const existing = await loadWorkOrder(orgId, req.params.id);
    if (!existing) return notFound(res, 'Work order');

    const { status, message } = transitionSchema.parse(req.body);
    const check = checkTransition({
      from: existing.status as WorkOrderStatus,
      to: status as WorkOrderStatus,
      role,
      isAssignee: existing.assigneeId === userId,
      hasAssignee: Boolean(existing.assigneeId),
    });

    if (!check.allowed) {
      return res.status(409).json({ success: false, error: check.reason });
    }

    const now = new Date();
    const update: any = { status };
    if (status === 'DONE') update.completedAt = now;
    if (status === 'VERIFIED') update.verifiedAt = now;
    if (status === 'CANCELED') update.canceledAt = now;
    if (status === 'IN_PROGRESS' && existing.status === 'DONE') update.completedAt = null;

    await prisma.workOrder.update({ where: { id: existing.id }, data: update });
    await logEvent(orgId, existing.id, userId, 'STATUS_CHANGED', {
      fromStatus: existing.status,
      toStatus: status,
      message: message ?? undefined,
    });

    const full = await loadWorkOrder(orgId, existing.id);
    return res.json({ success: true, data: { workOrder: serialize(full, role, userId) } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/work-orders/:id/notes - add a note to the history
router.post('/:id/notes', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const userId = req.user!.id;
    const existing = await loadWorkOrder(orgId, req.params.id);
    if (!existing) return notFound(res, 'Work order');

    const manager = isManager(req.org!.role);
    if (!manager && existing.assigneeId !== userId) {
      return res.status(403).json({ success: false, error: 'Only the assignee or an owner/admin can add a note' });
    }

    const { message } = noteSchema.parse(req.body);
    const event = await logEvent(orgId, existing.id, userId, 'NOTE', { message });

    return res.status(201).json({
      success: true,
      data: { event: { id: event.id, kind: event.kind, message: event.message, createdAt: event.createdAt } },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/work-orders/:id/photos - attach a photo of the work
router.post('/:id/photos', authenticate, requireOrg, upload.single('image'), async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const userId = req.user!.id;
    const existing = await loadWorkOrder(orgId, req.params.id);
    if (!existing) {
      if (req.file) fs.unlinkSync(req.file.path);
      return notFound(res, 'Work order');
    }

    const manager = isManager(req.org!.role);
    if (!manager && existing.assigneeId !== userId) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(403).json({ success: false, error: 'Only the assignee or an owner/admin can add a photo' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No image file uploaded' });
    }

    const photo = await prisma.workOrderPhoto.create({
      data: {
        orgId,
        workOrderId: existing.id,
        uploadedById: userId,
        path: `/uploads/${req.file.filename}`,
        originalFilename: req.file.originalname,
      },
    });
    await logEvent(orgId, existing.id, userId, 'PHOTO_ADDED', { metadata: { photoId: photo.id } });

    return res.status(201).json({
      success: true,
      data: {
        photo: {
          id: photo.id,
          originalFilename: photo.originalFilename,
          createdAt: photo.createdAt,
          url: `/api/v1/work-orders/${existing.id}/photos/${photo.id}`,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/work-orders/:id/photos/:photoId - the photo itself
router.get('/:id/photos/:photoId', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const photo = await prisma.workOrderPhoto.findFirst({
      where: { id: req.params.photoId, workOrderId: req.params.id, orgId: req.org!.id },
    });
    if (!photo) return notFound(res, 'Photo');

    const filePath = path.join(UPLOAD_DIR, path.basename(photo.path));
    if (!fs.existsSync(filePath)) return notFound(res, 'Photo file');

    res.setHeader('Content-Type', IMAGE_CONTENT_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});

export default router;
