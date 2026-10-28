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
import { errorHandler } from './middleware/error';
import { aiService } from './services/aiService';

export const createApp = (): Express => {
  const app = express();

  // Middleware
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Upload directory setup & static serving
  const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadDir));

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

  // Centralized Error Handler
  app.use(errorHandler);

  return app;
};
