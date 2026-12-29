import fs from 'fs';
import path from 'path';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * TEMPORARY BRIDGE, not the configuration.
 *
 * The AI & physics service was moved off Render onto Vercel, and the project's
 * AI_SERVICE_URL still names the retired host, which is now suspended. Every
 * classification answered 503 while the replacement was already live and correct. This
 * constant keeps the product working until AI_SERVICE_URL is set to the address below;
 * once it is, delete this constant and the retry in request() and the service uses the
 * configured URL alone.
 */
const DEPLOYED_AI_SERVICE_URL = 'https://solarmind-ai-hady-84ac.vercel.app';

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

  /**
   * One request to the AI service, retried once against the deployed service when the
   * configured host cannot be reached at all (a retired or suspended host). An HTTP error
   * answer is returned as-is: that is the service speaking, not a network failure.
   */
  private async request(pathname: string, init: RequestInit = {}, timeoutMs = 60000): Promise<Response> {
    const attempt = async (baseUrl: string): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(`${baseUrl}${pathname}`, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      return await attempt(this.baseUrl);
    } catch (err) {
      if (this.baseUrl === DEPLOYED_AI_SERVICE_URL) throw err;
      console.warn(
        `[AIService] ${this.baseUrl} did not answer (${(err as Error).message}). Retrying the deployed service.`
      );
      return attempt(DEPLOYED_AI_SERVICE_URL);
    }
  }

  /**
   * The health of the model service, cached for a few seconds.
   *
   * /api/v1/health is public and sits outside the per-address ceiling on purpose (a
   * monitor should never be throttled), so without a cache every visitor's page load
   * would become a request to the Python service.
   */
  private healthCache: { at: number; value: { isOnline: boolean; details?: any } } | null = null;

  async checkHealth(): Promise<{ isOnline: boolean; details?: any }> {
    const cached = this.healthCache;
    if (cached && Date.now() - cached.at < 10_000) return cached.value;
    const value = await this.readHealth();
    this.healthCache = { at: Date.now(), value };
    return value;
  }

  private async readHealth(): Promise<{ isOnline: boolean; details?: any }> {
    try {
      const res = await this.request('/health', {}, 4000);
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
      const res = await this.request('/models');
      if (!res.ok) return null;
      const data: any = await res.json();
      return data?.deployed_model ?? null;
    } catch {
      return null;
    }
  }

  /**
   * One classification, from the deployed model and nothing else.
   *
   * When the Python service cannot answer, this throws a 503 instead of inventing a
   * class. An earlier version returned a deterministic "fallback" prediction with a
   * confident-looking number attached; a visitor who uploaded a photo of a clean panel
   * could be shown a 71% Electrical-Damage that no model ever produced, and a labelled
   * demo badge does not undo that for the O&M engineer reading it. A failure the client
   * can show as "unavailable" is the honest answer.
   */
  async predict(filePath: string, modelName: string = 'default'): Promise<PredictionServiceResponse> {
    if (!fs.existsSync(filePath)) {
      const missing: any = new Error(`Image file not found on disk: ${filePath}`);
      missing.statusCode = 500;
      throw missing;
    }

    try {
      const fileBuffer = fs.readFileSync(filePath);
      // The Python service validates the upload MIME type, so send the real one
      // instead of the default application/octet-stream.
      const blob = new Blob([fileBuffer], { type: mimeTypeForPath(filePath) });
      const formData = new FormData();
      formData.append('file', blob, path.basename(filePath));
      formData.append('model', modelName);

      // A cold serverless start takes a few seconds, so the timeout allows for it.
      const res = await this.request('/predict', { method: 'POST', body: formData });

      if (res.ok) {
        const data = (await res.json()) as PredictionServiceResponse;
        return data;
      }
      
      const errorText = await res.text();
      console.warn(`[AIService] Python service returned HTTP ${res.status}: ${errorText}`);
      throw new Error(`Python service answered ${res.status}`);
    } catch (err: any) {
      // The Python service is the only thing that can classify an image. A second
      // opinion here is how a made-up fault reaches a customer, so an outage is
      // reported, never simulated.
      const error: any = new Error(
        'The model is not reachable right now, so this photo cannot be classified. Try again in a moment.'
      );
      error.statusCode = 503;
      error.cause = err;
      throw error;
    }
  }

  async calculatePhysics(params: PhysicsServiceInput): Promise<PhysicsServiceResponse> {
    try {
      const res = await this.request('/physics/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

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
      const res = await this.request('/physics/simulate-curves', {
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
}

export const aiService = new AIServiceClient();
