import fs from 'fs';
import path from 'path';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export interface PredictionServiceResponse {
  model_name: string;
  model_architecture: string;
  /** Version of the trained model that produced this prediction; 'none' in demo fallback. */
  model_version?: string;
  model_file?: string | null;
  /** 'onnxruntime' when the trained model ran, 'none' otherwise. */
  runtime?: string;
  requested_model?: string;
  predicted_class: string;
  class_index: number;
  confidence: number;
  probabilities: Record<string, number>;
  class_description: string;
  inference_time_ms: number;
  is_mock: boolean;
  status: string;
  weights_available: boolean;
  diagnostic_disclaimer: string;
}

export interface PhysicsServiceInput {
  voltage: number;
  current: number;
  irradiance: number;
  panel_area: number;
  ambient_temp?: number;
  noct?: number;
  temp_coefficient?: number;
}

export interface PhysicsServiceResponse {
  electrical_power_watts: number;
  electrical_power_kw: number;
  solar_input_power_watts: number;
  solar_input_power_kw: number;
  instantaneous_efficiency_percent: number;
  cell_temperature_celsius: number;
  temp_adjusted_power_watts: number;
  temp_adjusted_efficiency_percent: number;
  thermal_loss_watts: number;
  is_physically_viable: boolean;
  exceeds_shockley_queisser: boolean;
  notes: string[];
}

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

/** MIME type for an uploaded inspection image, derived from its extension. */
const mimeTypeForPath = (filePath: string): string =>
  MIME_BY_EXTENSION[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

export class AIServiceClient {
  private baseUrl: string;

  constructor(url: string = AI_SERVICE_URL) {
    this.baseUrl = url;
  }

  async checkHealth(): Promise<{ isOnline: boolean; details?: any }> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${this.baseUrl}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        return { isOnline: true, details: data };
      }
      return { isOnline: false };
    } catch {
      return { isOnline: false };
    }
  }

  /**
   * The classifier actually deployed in the Python service, with the metrics
   * measured on its held-out test split. Returns null when the service is down.
   */
  async getDeployedModel(): Promise<any | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${this.baseUrl}/models`, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) return null;
      const data: any = await res.json();
      return data?.deployed_model ?? null;
    } catch {
      return null;
    }
  }

  async predict(filePath: string, modelName: string = 'default'): Promise<PredictionServiceResponse> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`Image file not found on disk: ${filePath}`);
      }

      const fileBuffer = fs.readFileSync(filePath);
      // The Python service validates the upload MIME type, so send the real one
      // instead of the default application/octet-stream.
      const blob = new Blob([fileBuffer], { type: mimeTypeForPath(filePath) });
      const formData = new FormData();
      formData.append('file', blob, path.basename(filePath));
      formData.append('model', modelName);

      const controller = new AbortController();
      // The AI service runs on a free instance that sleeps when idle, and a cold
      // start takes ~50 s. Too short a timeout silently degrades a real prediction
      // into the demo fallback, so allow for the cold start.
      const timeout = setTimeout(() => controller.abort(), 60000);

      const res = await fetch(`${this.baseUrl}/predict`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as PredictionServiceResponse;
        return data;
      }
      
      const errorText = await res.text();
      console.warn(`[AIService] Python service returned HTTP ${res.status}: ${errorText}`);
      return this.fallbackPredict(filePath, modelName, `Python service error (${res.status})`);
    } catch (err: any) {
      console.warn(`[AIService] Python service unreachable (${err.message}). Using transparent fallback.`);
      return this.fallbackPredict(filePath, modelName, 'AI service offline - graceful demo fallback');
    }
  }

  async calculatePhysics(params: PhysicsServiceInput): Promise<PhysicsServiceResponse> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);

      const res = await fetch(`${this.baseUrl}/physics/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        return (await res.json()) as PhysicsServiceResponse;
      }
    } catch {
      // Fallback to local physics solver
    }

    return this.calculatePhysicsLocal(params);
  }

  async simulateCurves(params: any): Promise<any> {
    try {
      const res = await fetch(`${this.baseUrl}/physics/simulate-curves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Local fallback
    }

    return this.simulateCurvesLocal(params);
  }

  /**
   * Deterministic local fallback prediction when Python service is offline.
   * Clearly marked with is_mock = true.
   */
  private fallbackPredict(
    filePath: string,
    modelName: string,
    reason: string
  ): PredictionServiceResponse {
    const classes = [
      'Clean',
      'Bird-Drop',
      'Dusty',
      'Snow-Covered',
      'Electrical-Damage',
      'Physical-Damage',
    ];

    // Read bytes length or stats for deterministic pseudo-hash
    let seed = 42;
    try {
      const stats = fs.statSync(filePath);
      seed = stats.size;
    } catch {
      seed = 1234;
    }

    const classIndex = seed % classes.length;
    const predictedClass = classes[classIndex];

    const probabilities: Record<string, number> = {};
    let total = 0;
    classes.forEach((c, i) => {
      const val = i === classIndex ? 0.72 + (seed % 20) / 100 : 0.05 + ((seed + i) % 5) / 100;
      probabilities[c] = val;
      total += val;
    });

    // Normalize
    for (const c of classes) {
      probabilities[c] = Math.round((probabilities[c] / total) * 1000) / 1000;
    }

    return {
      model_name: 'Demo fallback (AI service unreachable)',
      model_architecture: 'Deterministic heuristic fallback, not a trained network',
      model_version: 'none',
      model_file: null,
      runtime: 'none',
      requested_model: modelName,
      predicted_class: predictedClass,
      class_index: classIndex,
      confidence: probabilities[predictedClass],
      probabilities,
      class_description: `Inspection classification result: ${predictedClass}. Generated in transparent demo fallback mode.`,
      inference_time_ms: 12.4,
      is_mock: true,
      status: `DEMO_MOCK_MODE (${reason})`,
      weights_available: false,
      diagnostic_disclaimer:
        'SolarMind AI classification is a decision-support indicator, not a certified electrical diagnostic system.',
    };
  }

  /**
   * First-principles local physics solver.
   */
  private calculatePhysicsLocal(data: PhysicsServiceInput): PhysicsServiceResponse {
    const p_out = data.voltage * data.current;
    const p_in = data.irradiance * data.panel_area;
    const eta = (p_out / p_in) * 100.0;

    const t_amb = data.ambient_temp ?? 25.0;
    const noct = data.noct ?? 45.0;
    const gamma = data.temp_coefficient ?? -0.38;

    const t_cell = t_amb + ((noct - 20.0) / 800.0) * data.irradiance;
    const delta_t = t_cell - 25.0;
    const derate_factor = Math.max(0, 1.0 + (gamma / 100.0) * delta_t);
    const p_temp = p_out * derate_factor;
    const eta_temp = (p_temp / p_in) * 100.0;
    const thermal_loss = p_out - p_temp;

    const exceeds_sq = eta > 33.7;
    const notes: string[] = [];
    if (exceeds_sq) {
      notes.push(
        `Calculated efficiency (${eta.toFixed(1)}%) exceeds the theoretical Shockley-Queisser limit (~33.7%) for single-junction silicon.`
      );
    }
    if (delta_t > 0) {
      notes.push(
        `Cell temperature estimated at ${t_cell.toFixed(1)}°C (+${delta_t.toFixed(1)}°C above STC), causing ${thermal_loss.toFixed(1)}W thermal power derating.`
      );
    }

    return {
      electrical_power_watts: Math.round(p_out * 100) / 100,
      electrical_power_kw: Math.round((p_out / 1000) * 10000) / 10000,
      solar_input_power_watts: Math.round(p_in * 100) / 100,
      solar_input_power_kw: Math.round((p_in / 1000) * 10000) / 10000,
      instantaneous_efficiency_percent: Math.round(eta * 100) / 100,
      cell_temperature_celsius: Math.round(t_cell * 10) / 10,
      temp_adjusted_power_watts: Math.round(p_temp * 100) / 100,
      temp_adjusted_efficiency_percent: Math.round(eta_temp * 100) / 100,
      thermal_loss_watts: Math.round(thermal_loss * 100) / 100,
      is_physically_viable: eta >= 0 && eta <= 100,
      exceeds_shockley_queisser: exceeds_sq,
      notes,
    };
  }

  private simulateCurvesLocal(params: any): any {
    const voc = params.v_oc || 48.5;
    const isc = params.i_sc || 11.2;
    const vmp = params.v_mp || 40.8;
    const imp = params.i_mp || 10.5;
    const irr = params.irradiance || 1000.0;

    const g_ratio = Math.max(0.1, irr / 1000.0);
    const eff_isc = isc * g_ratio;
    const pmax = vmp * imp * g_ratio;
    const ff = (pmax / (voc * eff_isc)) * 100.0;

    const points: Array<{ voltage: number; current: number; power: number }> = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const v = (i / steps) * voc;
      const vRatio = v / voc;
      const current = Math.max(0, eff_isc * (1 - Math.pow(vRatio, 6)));
      points.push({
        voltage: Math.round(v * 100) / 100,
        current: Math.round(current * 1000) / 1000,
        power: Math.round(v * current * 100) / 100,
      });
    }

    return {
      v_oc: voc,
      i_sc: eff_isc,
      v_mp: vmp,
      i_mp: imp * g_ratio,
      p_max: Math.round(pmax * 100) / 100,
      fill_factor_percent: Math.round(ff * 100) / 100,
      is_simulated: true,
      points,
    };
  }
}

export const aiService = new AIServiceClient();
