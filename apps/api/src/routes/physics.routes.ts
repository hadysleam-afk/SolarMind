import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { aiService } from '../services/aiService';

const router = Router();

const physicsInputSchema = z.object({
  voltage: z.number().min(0, 'Voltage cannot be negative').max(1500, 'Voltage exceeds standard limit'),
  current: z.number().min(0, 'Current cannot be negative').max(50, 'Current exceeds realistic limit'),
  irradiance: z.number().positive('Irradiance must be strictly positive').max(1400, 'Irradiance exceeds terrestrial solar constant'),
  panel_area: z.number().positive('Panel area must be strictly positive').max(20, 'Panel area exceeds standard limit'),
  ambient_temp: z.number().min(-50).max(80).default(25.0),
  noct: z.number().min(20).max(70).default(45.0),
  temp_coefficient: z.number().min(-1.5).max(0.5).default(-0.38),
  // Datasheet Pmax at STC. Optional: without it the API still answers, it just cannot
  // report expected power or a performance ratio.
  rated_power_watts: z.number().positive().max(1500).optional(),
});

const curveSimulationSchema = z.object({
  v_oc: z.number().positive().default(48.5),
  i_sc: z.number().positive().default(11.2),
  v_mp: z.number().positive().default(40.8),
  i_mp: z.number().positive().default(10.5),
  irradiance: z.number().positive().default(1000.0),
  num_points: z.number().min(10).max(100).default(50),
});

// POST /api/v1/physics/calculate
router.post('/calculate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = physicsInputSchema.parse(req.body);
    const result = await aiService.calculatePhysics(data);
    return res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/physics/simulate-curves
router.post('/simulate-curves', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = curveSimulationSchema.parse(req.body);
    const result = await aiService.simulateCurves(data);
    return res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
