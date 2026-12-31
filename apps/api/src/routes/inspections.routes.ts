import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, inspectionScope, panelScope } from '../lib/authorization';
import { aiService } from '../services/aiService';
import { rateLimit, clientIp } from '../middleware/rateLimit';
import { UPLOAD_DIR, IMAGE_CONTENT_TYPES } from '../lib/uploads';
import { z } from 'zod';

const router = Router();

/**
 * Below this confidence a prediction is flagged for a technician instead of being treated as
 * an answer. It is a review trigger, not a quality claim about the model.
 */
const REVIEW_CONFIDENCE_THRESHOLD = 0.6;

/** The classes the deployed classifier can return. A correction must be one of them. */
const DEFECT_CLASSES = [
  'Clean',
  'Bird-Drop',
  'Dusty',
  'Snow-Covered',
  'Electrical-Damage',
  'Physical-Damage',
];

const reviewSchema = z.object({
  decision: z.enum(['CONFIRMED', 'CORRECTED']),
  correctedClass: z.string().max(40).optional(),
  note: z.string().max(500).optional(),
});

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `inspection-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  // The platform refuses a request body over ~4.5MB before it reaches this function, so a
  // higher limit here would only ever be hit as a raw platform error. 4MB keeps every
  // rejection inside our own handler, where it can say what went wrong.
  limits: { fileSize: 4 * 1024 * 1024 }, // 4MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      // A rejected file type is the caller's mistake, not a server fault: mark it so the
      // error handler answers 400 with the reason instead of a generic 500.
      const rejection: any = new Error(
        `Unsupported file type: ${file.mimetype}. Only JPEG, PNG, WEBP, and BMP are supported.`,
      );
      rejection.statusCode = 400;
      cb(rejection);
    }
  },
});

/**
 * One real model run for a visitor who has not signed in.
 *
 * Hady's decision (2026-12-28): the public demo should show the deployed classifier on the
 * visitor's own photo instead of a fixed sample. Nothing is stored: no inspection, no
 * prediction row, and the uploaded photo is deleted the moment the answer is back. The cap
 * is one trial per connection per day, plus a daily ceiling for the shared free AI instance
 * so a crowd or a script cannot drain it.
 */
// A request only spends the visitor's trial when it carries a photo: an empty or broken
// upload answers without a model run, so it must not cost them their one shot.
const trialPerVisitor = rateLimit({
  name: 'inspection-trial-visitor',
  windowMs: 24 * 60 * 60 * 1000,
  max: 1,
  key: (req: Request) => (req.file ? clientIp(req) : null),
  message: 'This connection has already used its one free trial. Sign in to run more inspections.',
});

const trialPerDay = rateLimit({
  name: 'inspection-trial-day',
  windowMs: 24 * 60 * 60 * 1000,
  max: 200,
  key: () => 'every-visitor',
  message: 'The free trial is busy today. Sign in to run your own inspections.',
});

/** The caps sit after the upload, so a refused request leaves its photo on disk; this removes it. */
const discardPhotoWhenRefused = (req: Request, res: Response, next: NextFunction) => {
  res.on('finish', () => {
    if (res.statusCode === 429 && req.file?.path) {
      fs.unlink(req.file.path, () => undefined);
    }
  });
  next();
};

// POST /api/v1/inspections/trial - one real inference, nothing saved
router.post(
  '/trial',
  upload.single('image'),
  discardPhotoWhenRefused,
  trialPerVisitor,
  trialPerDay,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'No image file uploaded' });
      }

      const prediction = await aiService.predict(req.file.path, 'default');

      return res.json({
        success: true,
        data: {
          prediction: {
            predictedClass: prediction.predicted_class,
            confidence: prediction.confidence,
            probabilities: prediction.probabilities,
            modelName: prediction.model_name,
            modelArchitecture: prediction.model_architecture,
            modelVersion: prediction.model_version,
            inferenceTimeMs: prediction.inference_time_ms,
            isMock: prediction.is_mock,
            status: prediction.status,
          },
          trial: { remaining: 0 },
          saved: false,
        },
      });
    } catch (err) {
      next(err);
    } finally {
      // The photo is the visitor's: it is never kept, stored or served.
      if (req.file?.path) {
        fs.unlink(req.file.path, () => undefined);
      }
    }
  }
);

// POST /api/v1/inspections
// Uploads image, triggers AI inference, performs physical calculations if sensor values provided, persists record
router.post(
  '/',
  // Authentication runs before the upload, so an unauthenticated request never reaches
  // disk and no file has to be cleaned up.
  authenticate,
  requireOrg,
  upload.single('image'),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'No image file uploaded' });
      }

      const { panelId, modelName = 'default', notes, voltage, current, irradiance, ambientTemp } = req.body;

      if (!panelId) {
        // Clean up file if validation fails
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ success: false, error: 'Target panelId is required' });
      }

      // The record belongs to the caller, and only to a panel the caller owns.
      const userId = req.user!.id;
      const orgId = req.org!.id;
      const panel = await prisma.solarPanel.findFirst({
        where: { id: panelId, ...panelScope(orgId) },
        include: { site: true },
      });

      if (!panel) {
        fs.unlinkSync(req.file.path);
        return notFound(res, 'Solar panel');
      }

      // 1-3. Run the model, store the inspection, its photo copy and the prediction.
      const stored = await analyzeAndStorePhoto({
        file: req.file,
        panel,
        userId,
        orgId,
        modelName,
        notes,
      });
      const inspection = stored.inspection;
      const prediction = stored.prediction;
      const predictionResponse = stored.predictionResponse;

      // 4. If sensor measurements provided, run physics calculations and persist
      let measurement = null;
      let physicsResult = null;

      const v = voltage ? parseFloat(voltage) : undefined;
      const i = current ? parseFloat(current) : undefined;
      const g = irradiance ? parseFloat(irradiance) : undefined;
      const t = ambientTemp ? parseFloat(ambientTemp) : 25.0;
      // The studio says whether the field was still the value it pre-filled. An empty field and
      // an untouched default are both the app's own number, not the inspector's reading.
      const ambientAssumed = !ambientTemp || req.body.ambientTempAssumed === '1';

      if (v !== undefined && i !== undefined && g !== undefined && g > 0) {
        try {
          physicsResult = await aiService.calculatePhysics({
            voltage: v,
            current: i,
            irradiance: g,
            panel_area: panel.surfaceAreaM2,
            ambient_temp: t,
            temp_coefficient: panel.tempCoeffPmax,
            rated_power_watts: panel.ratedPowerWatts,
          });
        } catch (physicsErr: any) {
          // The photo and the classification are already stored; losing the measurement
          // because the physics service slept must not throw the whole inspection away.
          console.warn(`[inspections] physics unavailable for ${inspection.id}: ${physicsErr.message}`);
        }
      }

      if (physicsResult && v !== undefined && i !== undefined && g !== undefined) {
        measurement = await prisma.measurement.create({
          data: {
            panelId: panel.id,
            orgId,
            inspectionId: inspection.id,
            voltage: v,
            current: i,
            irradiance: g,
            ambientTemp: t,
            ambientTempAssumed: ambientAssumed,
            cellTemp: physicsResult.cell_temperature_celsius,
            electricalPower: physicsResult.electrical_power_watts,
            solarInputPower: physicsResult.solar_input_power_watts,
            efficiencyPercent: physicsResult.instantaneous_efficiency_percent,
            isSimulated: false,
            notes: physicsResult.notes.join('; '),
          },
        });
      }

      return res.status(201).json({
        success: true,
        message: 'Inspection analyzed and persisted successfully',
        data: {
          inspection: {
            ...inspection,
            prediction: {
              ...prediction,
              probabilities: predictionResponse.probabilities,
            },
            measurement,
            physicsResult,
            panel: {
              id: panel.id,
              panelCode: panel.panelCode,
              modelNumber: panel.modelNumber,
              siteName: panel.site.name,
            },
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/inspections - the caller's own inspection history
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const { panelId, predictedClass, status, limit = '20', page = '1', mine } = req.query;
    const userId = req.user!.id;
    const orgId = req.org!.id;

    const take = Math.min(100, Math.max(1, parseInt(String(limit), 10)));
    const skip = (Math.max(1, parseInt(String(page), 10)) - 1) * take;

    // Everything the caller may see, and `mine=true` narrows it to the readings they recorded.
    const whereClause: any =
      String(mine) === 'true' ? { userId, orgId } : { ...inspectionScope(orgId) };

    if (panelId) whereClause.panelId = String(panelId);
    if (status) whereClause.status = String(status);
    if (predictedClass) {
      whereClause.prediction = {
        predictedClass: String(predictedClass),
      };
    }

    const [total, inspections] = await Promise.all([
      prisma.inspection.count({ where: whereClause }),
      prisma.inspection.findMany({
        where: whereClause,
        include: {
          panel: {
            select: {
              id: true,
              panelCode: true,
              manufacturer: true,
              modelNumber: true,
              site: { select: { id: true, name: true } },
            },
          },
          user: { select: { id: true, name: true, email: true, role: true } },
          prediction: true,
          measurements: {
            take: 1,
            orderBy: { measuredAt: 'desc' },
          },
        },
        orderBy: { inspectionDate: 'desc' },
        take,
        skip,
      }),
    ]);

    const formatted = inspections.map(ins => ({
      ...ins,
      prediction: ins.prediction
        ? {
            ...ins.prediction,
            probabilities: JSON.parse(ins.prediction.probabilitiesJson || '{}'),
          }
        : null,
      latestMeasurement: ins.measurements[0] || null,
    }));

    return res.json({
      success: true,
      data: {
        total,
        page: parseInt(String(page), 10),
        limit: take,
        totalPages: Math.ceil(total / take),
        inspections: formatted,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/inspections/:id
router.get('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const inspection = await prisma.inspection.findFirst({
      where: { id: req.params.id, ...inspectionScope(req.org!.id) },
      include: {
        panel: {
          include: { site: true },
        },
        prediction: true,
        measurements: {
          orderBy: { measuredAt: 'desc' },
        },
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (!inspection) {
      return notFound(res, 'Inspection record');
    }

    return res.json({
      success: true,
      data: {
        ...inspection,
        prediction: inspection.prediction
          ? {
              ...inspection.prediction,
              probabilities: JSON.parse(inspection.prediction.probabilitiesJson || '{}'),
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/inspections/:id/image - the stored photo, for its owner only
router.get('/:id/image', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const inspection = await prisma.inspection.findFirst({
      where: { id: req.params.id, ...inspectionScope(req.org!.id) },
      select: { id: true, imagePath: true },
    });

    if (!inspection) {
      return notFound(res, 'Inspection record');
    }

    // basename() keeps a stored path from ever escaping the upload directory.
    const filename = path.basename(inspection.imagePath);
    const filePath = path.resolve(UPLOAD_DIR, filename);

    const sendHeaders = (contentType: string) => {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`);
    };

    if (fs.existsSync(filePath)) {
      sendHeaders(IMAGE_CONTENT_TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream');
      return res.sendFile(filePath);
    }

    // The file is gone from disk (a redeploy clears it), so fall back to the copy stored with
    // the record.
    const stored = await prisma.inspectionImage.findUnique({ where: { inspectionId: inspection.id } });
    if (stored) {
      sendHeaders(stored.mime);
      return res.end(Buffer.from(stored.data));
    }

    return notFound(res, 'Inspection image');
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/inspections/:id/prediction/review
 *
 * A technician agrees with the model or corrects it. The model's own answer is never
 * overwritten: predictedClass and confidence stay as they were produced, and the decision is
 * stored beside them so both can be exported for retraining.
 */
router.patch(
  '/:id/prediction/review',
  authenticate,
  requireOrg,
  requireOrgRole(['ENGINEER', 'ADMIN', 'OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const body = reviewSchema.parse(req.body);

      const inspection = await prisma.inspection.findFirst({
        where: { id: req.params.id, ...inspectionScope(req.org!.id) },
        include: { prediction: true },
      });
      if (!inspection || !inspection.prediction) return notFound(res, 'Prediction');

      if (body.decision === 'CORRECTED') {
        if (!body.correctedClass || !DEFECT_CLASSES.includes(body.correctedClass)) {
          return res.status(400).json({
            success: false,
            error: `correctedClass must be one of: ${DEFECT_CLASSES.join(', ')}`,
          });
        }
        if (body.correctedClass === inspection.prediction.predictedClass) {
          return res.status(400).json({
            success: false,
            error: 'A correction must differ from the predicted class. Use CONFIRMED to agree with the model.',
          });
        }
      }

      const updated = await prisma.prediction.update({
        where: { inspectionId: inspection.id },
        data: {
          reviewStatus: body.decision,
          reviewedClass:
            body.decision === 'CORRECTED'
              ? (body.correctedClass as string)
              : inspection.prediction.predictedClass,
          reviewedByUserId: req.user?.id ?? null,
          reviewNote: body.note ?? null,
          reviewedAt: new Date(),
          needsReview: false,
        },
      });

      return res.json({ success: true, data: { prediction: updated } });
    } catch (err) {
      next(err);
    }
  }
);


/**
 * Run the model on one photo and store everything that belongs to that run: the inspection
 * row, a copy of the photo in the database, and the prediction with its review flag.
 *
 * The single upload and the batch upload both go through here, so a rule about confidence,
 * review or storage cannot drift between them.
 */
async function analyzeAndStorePhoto(opts: {
  file: { path: string; originalname: string; mimetype: string };
  panel: { id: string };
  userId: string;
  orgId: string;
  modelName: string;
  notes?: string;
}) {
  const { file, panel, userId, orgId, modelName, notes } = opts;

  const predictionResponse = await aiService.predict(file.path, modelName);

  // Determine inspection review status based on prediction
  let inspectionStatus = 'COMPLETED';
  if (['Electrical-Damage', 'Physical-Damage'].includes(predictionResponse.predicted_class)) {
    inspectionStatus = 'FLAGGED';
  } else if (['Bird-Drop', 'Dusty', 'Snow-Covered'].includes(predictionResponse.predicted_class)) {
    inspectionStatus = 'REVIEW_NEEDED';
  }

  const inspection = await prisma.inspection.create({
    data: {
      panelId: panel.id,
      userId,
      orgId,
      imagePath: `/uploads/${file.path.split('/').pop()}`,
      originalFilename: file.originalname,
      notes: notes || undefined,
      status: inspectionStatus,
    },
  });

  // The photo also goes into the database. The upload directory is wiped by every deploy on
  // a free instance, and a report whose photograph has vanished describes a defect it cannot
  // show.
  try {
    await prisma.inspectionImage.create({
      data: {
        inspectionId: inspection.id,
        data: fs.readFileSync(file.path),
        mime: file.mimetype,
      },
    });
  } catch (imageErr: any) {
    // The inspection itself is already stored; a failed copy must not undo it.
    console.warn(`[inspections] could not store the image for ${inspection.id}: ${imageErr.message}`);
  }

  const prediction = await prisma.prediction.create({
    data: {
      inspectionId: inspection.id,
      modelName: predictionResponse.model_name,
      modelArchitecture: predictionResponse.model_architecture,
      predictedClass: predictionResponse.predicted_class,
      classIndex: predictionResponse.class_index,
      confidence: predictionResponse.confidence,
      probabilitiesJson: JSON.stringify(predictionResponse.probabilities),
      inferenceTimeMs: predictionResponse.inference_time_ms,
      isMock: predictionResponse.is_mock,
      // A result the model is not sure about goes to a human before anyone acts on it.
      needsReview: predictionResponse.confidence < REVIEW_CONFIDENCE_THRESHOLD,
      statusNote:
        predictionResponse.model_version && predictionResponse.model_version !== 'none'
          ? `${predictionResponse.status} · model ${predictionResponse.model_version}`
          : predictionResponse.status,
    },
  });

  return { inspection, prediction, predictionResponse };
}

/** A crew photographs a whole string in one go; more than this is a job for the CSV path. */
const MAX_BATCH_FILES = 20;

/**
 * POST /api/v1/inspections/batch
 *
 * Many photos for one site, with an answer per photo. A photo that fails is reported in its
 * own row and does not cancel the ones after it: a crew that shot forty modules should not
 * lose thirty-nine because one file was not an image.
 *
 * Body: siteId (required), panelId (one panel for every photo) or panelIds (a JSON array, one
 * entry per file, in the same order). Photos only: a sensor reading is a measurement, and a
 * batch of photos is not a batch of readings.
 */
router.post(
  '/batch',
  authenticate,
  requireOrg,
  upload.array('images', MAX_BATCH_FILES),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const discardAll = () => {
      for (const f of files) {
        try {
          if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
        } catch {
          // A photo we cannot delete is not worth failing the request over.
        }
      }
    };

    try {
      if (files.length === 0) {
        return res.status(400).json({ success: false, error: 'No image files uploaded' });
      }

      const { siteId, panelId, modelName = 'default' } = req.body;

      if (!siteId) {
        discardAll();
        return res.status(400).json({
          success: false,
          error: 'siteId is required: a batch belongs to one site',
        });
      }

      const site = await prisma.solarSite.findFirst({
        where: { id: siteId, orgId: req.org!.id },
      });
      if (!site) {
        discardAll();
        return notFound(res, 'Solar site');
      }

      // Which panel each photo belongs to, in upload order.
      let panelIds: string[] = [];
      if (req.body.panelIds) {
        try {
          const parsed = JSON.parse(req.body.panelIds);
          if (!Array.isArray(parsed)) throw new Error('not an array');
          panelIds = parsed.map((v: unknown) => String(v));
        } catch {
          discardAll();
          return res.status(400).json({
            success: false,
            error: 'panelIds must be a JSON array of panel ids, one per photo',
          });
        }
        if (panelIds.length !== files.length) {
          discardAll();
          return res.status(400).json({
            success: false,
            error: `panelIds has ${panelIds.length} entries for ${files.length} photos`,
          });
        }
      } else if (panelId) {
        panelIds = files.map(() => String(panelId));
      } else {
        discardAll();
        return res.status(400).json({
          success: false,
          error: 'panelId or panelIds is required: every photo needs a panel',
        });
      }

      // Only panels of this site, and only panels this company owns.
      const uniqueIds = Array.from(new Set(panelIds));
      const panels = await prisma.solarPanel.findMany({
        where: { id: { in: uniqueIds }, siteId: site.id, ...panelScope(req.org!.id) },
      });
      const panelById = new Map(panels.map((p) => [p.id, p]));

      const results: Array<Record<string, unknown>> = [];
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const panel = panelById.get(panelIds[index]);

        if (!panel) {
          results.push({
            index,
            filename: file.originalname,
            status: 'failed',
            error: 'Panel not found in this site',
          });
          continue;
        }

        try {
          const stored = await analyzeAndStorePhoto({
            file,
            panel,
            userId: req.user!.id,
            orgId: req.org!.id,
            modelName,
          });
          results.push({
            index,
            filename: file.originalname,
            status: 'saved',
            inspectionId: stored.inspection.id,
            panelId: panel.id,
            predictedClass: stored.predictionResponse.predicted_class,
            confidence: stored.predictionResponse.confidence,
            needsReview: stored.prediction.needsReview,
            isMock: stored.predictionResponse.is_mock,
          });
        } catch (fileErr: any) {
          // One bad photo must not take the batch down with it.
          results.push({
            index,
            filename: file.originalname,
            status: 'failed',
            error: fileErr.message || 'Inference failed for this photo',
          });
        }
      }

      const saved = results.filter((r) => r.status === 'saved').length;
      const failed = results.length - saved;

      return res.status(saved > 0 ? 201 : 422).json({
        success: saved > 0,
        message:
          failed === 0
            ? `All ${saved} photos analyzed and stored`
            : `${saved} of ${results.length} photos analyzed and stored`,
        data: {
          site: { id: site.id, name: site.name },
          summary: { total: results.length, saved, failed },
          results,
        },
      });
    } catch (err) {
      discardAll();
      next(err);
    }
  }
);

export default router;
