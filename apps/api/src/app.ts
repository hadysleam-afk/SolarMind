import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import authRouter from './routes/auth.routes';
import sitesRouter from './routes/sites.routes';
import panelsRouter from './routes/panels.routes';
import inspectionsRouter from './routes/inspections.routes';
import analyticsRouter from './routes/analytics.routes';
import physicsRouter from './routes/physics.routes';
import modelsRouter from './routes/models.routes';
import reportsRouter from './routes/reports.routes';
import orgRouter from './routes/org.routes';
import decisionsRouter from './routes/decisions.routes';
import workOrdersRouter from './routes/workOrders.routes';
import { errorHandler } from './middleware/error';
import { securityHeaders } from './middleware/security';
import { rateLimit, clientIp } from './middleware/rateLimit';
import { aiService } from './services/aiService';

/**
 * Browser origins allowed to call this API with credentials.
 *
 * Set CORS_ORIGINS to a comma-separated list in every deployed environment. Without it
 * the development origins are allowed locally and nothing is allowed in production,
 * which is the safe default: the web app calls the API on its own origin, so it needs
 * no CORS grant at all.
 */
const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4000'];

export const allowedOrigins = (): string[] => {
  const configured = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  if (configured.length > 0) return configured;
  return process.env.NODE_ENV === 'production' ? [] : DEV_ORIGINS;
};

export const createApp = (): Express => {
  const app = express();
  app.disable('x-powered-by');

  // One proxy hop in front of the API (the platform's load balancer). Without this every
  // visitor looks like the proxy's address, which would turn a per-visitor limit into a
  // single shared one and block the second visitor onward.
  app.set('trust proxy', 1);

  const origins = allowedOrigins();

  // CORS: an explicit allowlist. An origin that is not on the list gets no CORS grant,
  // so a browser on that origin cannot read a credentialed response.
  app.use(
    cors({
      origin: (origin, callback) => {
        // No Origin header: same-origin request, curl, or a server-to-server call.
        if (!origin) return callback(null, true);
        return callback(null, origins.includes(origin));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    })
  );

  app.use(securityHeaders);

  // Nothing this API accepts is a large document: photos arrive as multipart uploads on
  // their own route. A small JSON ceiling keeps a single request from holding megabytes of
  // the process's memory while it is parsed.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // One ceiling for the whole API, on top of the tighter limits on sign-in and uploads.
  // Generous enough that a dashboard loading several panels at once is never throttled,
  // small enough that one client cannot occupy the database on its own.
  app.use(
    rateLimit({
      name: 'api-global',
      windowMs: 60 * 1000,
      max: 600,
      key: req => (req.path === '/api/v1/health' ? null : clientIp(req)),
      message: 'Too many requests from this address. Try again in a minute.',
    })
  );

  // Uploaded inspection photos are private. The directory is created for the upload
  // pipeline, but it is never served as a public static folder: a photo is reachable
  // only through the authenticated, ownership-checked route
  // GET /api/v1/inspections/:id/image.
  const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // Health check
  app.get('/api/v1/health', async (req: Request, res: Response) => {
    const aiHealth = await aiService.checkHealth();
    res.json({
      status: 'healthy',
      service: 'SolarMind AI API Server',
      timestamp: new Date().toISOString(),
      aiMicroservice: {
        online: aiHealth.isOnline,
        details: aiHealth.details || 'Microservice offline or in fallback mode',
      },
    });
  });

  // API Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/sites', sitesRouter);
  app.use('/api/v1/panels', panelsRouter);
  app.use('/api/v1/inspections', inspectionsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/physics', physicsRouter);
  app.use('/api/v1/models', modelsRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/org', orgRouter);
  app.use('/api/v1/decisions', decisionsRouter);
  app.use('/api/v1/work-orders', workOrdersRouter);

  // An unknown API path answers like the rest of the API: a JSON refusal, not the HTML
  // page Express would otherwise send, which no client of this API can read.
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: `No route for ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
    });
  });

  // Centralized Error Handler
  app.use(errorHandler);

  return app;
};
