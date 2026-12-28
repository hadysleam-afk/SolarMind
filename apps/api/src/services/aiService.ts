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
  /** Datasheet Pmax at STC. Needed for expected power and the performance ratio. */
  rated_power_watts?: number;
}

export interface PhysicsServiceResponse {
  electrical_power_watts: number;
  electrical_power_kw: number;
  solar_input_power_watts: number;
  solar_input_power_kw: number;
  instantaneous_efficiency_percent: number;
  cell_temperature_celsius: number;
  temperature_factor: number;
  stc_equivalent_power_watts: number;
  stc_equivalent_efficiency_percent: number;
  thermal_loss_watts: number;
  expected_power_watts: number | null;
  performance_ratio: number | null;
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
      // Same cold start as predict: the free AI instance sleeps when idle and takes ~50 s to
      // wake. Now that this service is the only implementation of the maths, a 4 s timeout
      // would hand a visitor "not reachable" for a service that is merely asleep.
      const timeout = setTimeout(() => controller.abort(), 60000);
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
      // Same cold start as predict: the free AI instance sleeps when idle and takes ~50 s to
      // wake. Now that this service is the only implementation of the maths, a 4 s timeout
      // would hand a visitor "not reachable" for a service that is merely asleep.
      const timeout = setTimeout(() => controller.abort(), 60000);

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
      throw new Error(`Physics service answered ${res.status}`);
    } catch (err: any) {
      // The Python service is the only implementation of this maths. A second copy here
      // is how the two drifted apart before, so an outage is reported, never re-solved.
      const error: any = new Error(
        'The physics service is not reachable right now, so these figures cannot be calculated. Try again in a moment.'
      );
      error.statusCode = 503;
      error.cause = err;
      throw error;
    }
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
      throw new Error(`Physics service answered ${res.status}`);
    } catch (err: any) {
      const error: any = new Error(
        'The physics service is not reachable right now, so the I-V curve cannot be simulated. Try again in a moment.'
      );
      error.statusCode = 503;
      error.cause = err;
      throw error;
    }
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
}

export const aiService = new AIServiceClient();
