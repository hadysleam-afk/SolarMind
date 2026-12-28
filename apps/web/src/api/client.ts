/**
 * SolarMind AI - Web API Client
 * Interfaces with Node.js Express API with graceful fallback to realistic simulated demo state.
 */

import { demoCleaningPayload, demoPrioritiesPayload } from '../lib/demoData';

const API_BASE = '/api/v1';

/** The session token stored at sign-in, so every request carries the signed-in identity. */
export const getStoredToken = (): string | null => {
  try {
    return localStorage.getItem('solarmind_token');
  } catch {
    return null;
  }
};

const authHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
  const token = getStoredToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
};

export interface InspectionHistoryItem {
  id: string;
  inspectionDate: string;
  status: string;
  originalFilename: string;
  imagePath: string;
  notes: string | null;
  panel: {
    id: string;
    panelCode: string;
    manufacturer?: string;
    modelNumber?: string;
    site: { id: string; name: string };
  };
  user?: { id: string; name: string; email: string; role: string } | null;
  prediction: {
    predictedClass: string;
    confidence: number;
    isMock: boolean;
    modelName: string;
    probabilities: Record<string, number>;
  } | null;
  latestMeasurement: any | null;
}

export interface InspectionHistoryQuery {
  mine?: boolean;
  panelId?: string;
  predictedClass?: string;
  status?: string;
  limit?: number;
  page?: number;
}

export interface OverviewData {
  registeredPanels: number;
  registeredSites: number;
  completedInspections: number;
  classDistribution: Record<string, number>;
  mockPredictionsCount: number;
  realPredictionsCount: number;
  averageEfficiencyPercent: number;
  totalMonitoredPowerKw: number;
  recentInspections: Array<{
    id: string;
    panelCode: string;
    siteName: string;
    inspectionDate: string;
    predictedClass: string;
    confidence: number;
    status: string;
    isMock: boolean;
  }>;
  systemStatus: {
    aiServiceOnline: boolean;
    databaseStatus: string;
    isDemoMode: boolean;
  };
}

export interface PhysicsParams {
  voltage: number;
  current: number;
  irradiance: number;
  panel_area: number;
  ambient_temp?: number;
  noct?: number;
  temp_coefficient?: number;
}

export interface PhysicsResult {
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

export interface CrossDatasetResult {
  accuracy: number | null;
  macroF1?: number | null;
  samples?: number | null;
  description?: string | null;
}

export interface ModelBenchmark {
  key: string;
  name: string;
  architecture: string;
  /** Accuracy shown in the chart. Held-out test accuracy for the deployed model. */
  reportedValAccuracy: number;
  inputResolution: string;
  weightsFile: string;
  parameters: string;
  description: string;
  strengths: string;
  limitations: string;
  weightsPresent: boolean;
  runtimeMode: string;
  /** MEASURED_HELD_OUT_TEST for our model, EXTERNAL_LITERATURE for published figures. */
  evaluationSource?: string;
  measuredTestAccuracy?: number | null;
  measuredTestMacroF1?: number | null;
  measuredTestSamples?: number | null;
  /** Measured on a whole source the model never saw in training, when the API sends it. */
  crossDataset?: CrossDatasetResult | null;
  modelVersion?: string;
  dataset?: string | null;
  license?: string | null;
  licenseNote?: string | null;
  perClassTest?: Record<string, any> | null;
}

export type ModelMetricsState = 'available' | 'deployed_unavailable' | 'service_unavailable';

export interface ModelsResult {
  models: ModelBenchmark[];
  state: ModelMetricsState;
}

export const api = {
  async getOverview(): Promise<OverviewData> {
    try {
      const res = await fetch(`${API_BASE}/analytics/overview`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch (e) {
      console.warn('API getOverview failed, using fallback state');
    }

    return {
      registeredPanels: 142,
      registeredSites: 4,
      completedInspections: 89,
      classDistribution: {
        Clean: 38,
        'Bird-Drop': 14,
        Dusty: 22,
        'Snow-Covered': 6,
        'Electrical-Damage': 5,
        'Physical-Damage': 4,
      },
      mockPredictionsCount: 89,
      realPredictionsCount: 0,
      averageEfficiencyPercent: 19.8,
      totalMonitoredPowerKw: 72.4,
      recentInspections: [
        {
          id: 'ins-01',
          panelCode: 'HEL-STR01-MOD01',
          siteName: 'Helios Array Phase 1',
          inspectionDate: new Date().toISOString(),
          predictedClass: 'Clean',
          confidence: 0.942,
          status: 'COMPLETED',
          isMock: true,
        },
        {
          id: 'ins-02',
          panelCode: 'NOOR-BLK-A04',
          siteName: 'Noor Oasis Complex',
          inspectionDate: new Date(Date.now() - 3600000 * 4).toISOString(),
          predictedClass: 'Dusty',
          confidence: 0.887,
          status: 'REVIEW_NEEDED',
          isMock: true,
        },
        {
          id: 'ins-03',
          panelCode: 'NOOR-BLK-B12',
          siteName: 'Noor Oasis Complex',
          inspectionDate: new Date(Date.now() - 3600000 * 9).toISOString(),
          predictedClass: 'Electrical-Damage',
          confidence: 0.863,
          status: 'FLAGGED',
          isMock: true,
        },
      ],
      systemStatus: {
        aiServiceOnline: true,
        databaseStatus: 'CONNECTED',
        isDemoMode: true,
      },
    };
  },

  async getModels(): Promise<ModelsResult> {
    try {
      const res = await fetch(`${API_BASE}/models`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        const models: ModelBenchmark[] = json.data?.models || [];
        // Only the deployed entry carries measurements of this deployment. Without it the list
        // holds published third-party figures, which must never stand in for our own numbers.
        const hasDeployed = models.some(m => m.evaluationSource === 'MEASURED_HELD_OUT_TEST');
        return { models, state: hasDeployed ? 'available' : 'deployed_unavailable' };
      }
    } catch {
      // No offline catalogue: model metrics are only ever shown from the live service.
    }

    return { models: [], state: 'service_unavailable' };
  },

  async calculatePhysics(params: PhysicsParams): Promise<PhysicsResult> {
    try {
      const res = await fetch(`${API_BASE}/physics/calculate`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {
      // Local math calculation
    }

    const pOut = params.voltage * params.current;
    const pIn = params.irradiance * params.panel_area;
    const eta = (pOut / pIn) * 100.0;
    const tAmb = params.ambient_temp ?? 25.0;
    const noct = params.noct ?? 45.0;
    const gamma = params.temp_coefficient ?? -0.38;
    const tCell = tAmb + ((noct - 20) / 800) * params.irradiance;
    const deltaT = tCell - 25.0;
    const derateFactor = Math.max(0, 1 + (gamma / 100) * deltaT);
    const pTemp = pOut * derateFactor;
    const etaTemp = (pTemp / pIn) * 100.0;
    const loss = pOut - pTemp;

    return {
      electrical_power_watts: Math.round(pOut * 10) / 10,
      electrical_power_kw: Math.round((pOut / 1000) * 1000) / 1000,
      solar_input_power_watts: Math.round(pIn * 10) / 10,
      solar_input_power_kw: Math.round((pIn / 1000) * 1000) / 1000,
      instantaneous_efficiency_percent: Math.round(eta * 10) / 10,
      cell_temperature_celsius: Math.round(tCell * 10) / 10,
      temp_adjusted_power_watts: Math.round(pTemp * 10) / 10,
      temp_adjusted_efficiency_percent: Math.round(etaTemp * 10) / 10,
      thermal_loss_watts: Math.round(loss * 10) / 10,
      is_physically_viable: eta >= 0 && eta <= 100,
      exceeds_shockley_queisser: eta > 33.7,
      notes: [
        `Calculated efficiency: ${eta.toFixed(1)}% under ${params.irradiance} W/m² irradiance.`,
        deltaT > 0
          ? `Estimated cell temp: ${tCell.toFixed(1)}°C (+${deltaT.toFixed(1)}°C above STC), causing ${loss.toFixed(1)}W thermal derating.`
          : `Operating within nominal thermal margins.`,
      ],
    };
  },

  async simulateCurves(params: any): Promise<any> {
    try {
      const res = await fetch(`${API_BASE}/physics/simulate-curves`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {
      // Local approximation
    }

    const voc = params.v_oc || 48.5;
    const isc = params.i_sc || 11.2;
    const irr = params.irradiance || 1000;
    const gRatio = irr / 1000;
    const effIsc = isc * gRatio;
    const points = [];
    for (let i = 0; i <= 30; i++) {
      const v = (i / 30) * voc;
      const cur = Math.max(0, effIsc * (1 - Math.pow(v / voc, 5)));
      points.push({
        voltage: Math.round(v * 10) / 10,
        current: Math.round(cur * 100) / 100,
        power: Math.round(v * cur * 10) / 10,
      });
    }
    return {
      v_oc: voc,
      i_sc: effIsc,
      p_max: Math.round(params.v_mp * params.i_mp * gRatio * 10) / 10,
      fill_factor_percent: 78.4,
      points,
      is_simulated: true,
    };
  },

  /**
   * A labelled sample result for the read-only demo. No request leaves the page,
   * no model runs, nothing is stored, and the note says so.
   */
  runDemoInspection() {
    return {
      inspection: {
        id: `demo-${Date.now()}`,
        status: 'DEMO',
        inspectionDate: new Date().toISOString(),
        prediction: {
          predictedClass: 'Dusty',
          confidence: 0.887,
          probabilities: {
            Clean: 0.041,
            'Bird-Drop': 0.015,
            Dusty: 0.887,
            'Snow-Covered': 0.004,
            'Electrical-Damage': 0.028,
            'Physical-Damage': 0.025,
          },
          isMock: true,
          modelName: 'Demo output (the trained model did not run)',
          statusNote: 'DEMO_SAMPLE: a fixed sample answer for the read-only demo. No model ran and nothing was saved.',
        },
      },
    };
  },

  /**
   * One real inference for a visitor without an account.
   *
   * The server runs the deployed model and stores nothing, so the answer is shown on the
   * page and never appears in a history or a report. A 429 means the visitor's one trial
   * for today is already used; the message says so and the caller shows it as it is.
   */
  async runTrialInspection(formData: FormData): Promise<any> {
    const res = await fetch(`${API_BASE}/inspections/trial`, {
      method: 'POST',
      body: formData,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const error: any = new Error(
        json?.error || `The model did not answer (HTTP ${res.status}).`
      );
      error.status = res.status;
      throw error;
    }
    return json?.data;
  },

  async submitInspection(formData: FormData): Promise<{ data: any; offline: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/inspections`, {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
      });
      if (res.ok) {
        const json = await res.json();
        return { data: json.data, offline: false };
      }
      const errorBody = await res.json().catch(() => null);
      throw new Error(errorBody?.error || `Inspection request failed (HTTP ${res.status})`);
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.includes('fetch')) {
        throw err;
      }
      // Network failure only: fall back to a clearly labelled client-side simulation.
    }

    // Client-side simulation fallback
    const chosen = 'Dusty';
    return {
      offline: true,
      data: {
        inspection: {
          id: `ins-${Date.now()}`,
          status: 'REVIEW_NEEDED',
          inspectionDate: new Date().toISOString(),
          prediction: {
            predictedClass: chosen,
            confidence: 0.887,
            probabilities: {
              Clean: 0.041,
              'Bird-Drop': 0.015,
              Dusty: 0.887,
              'Snow-Covered': 0.004,
              'Electrical-Damage': 0.028,
              'Physical-Damage': 0.025,
            },
            isMock: true,
            statusNote: 'DEMO_MOCK_MODE (Demo simulation - API unreachable, nothing saved)',
          },
        },
      },
    };
  },

  /**
   * Persisted inspection history. `mine: true` asks the API for the signed-in
   * user's own readings only; without it the whole site history is returned.
   */
  async getInspections(query: InspectionHistoryQuery = {}): Promise<{
    inspections: InspectionHistoryItem[];
    total: number;
    totalPages: number;
    page: number;
  }> {
    const params = new URLSearchParams();
    if (query.mine) params.set('mine', 'true');
    if (query.panelId) params.set('panelId', query.panelId);
    if (query.predictedClass) params.set('predictedClass', query.predictedClass);
    if (query.status) params.set('status', query.status);
    if (query.limit) params.set('limit', String(query.limit));
    if (query.page) params.set('page', String(query.page));

    const qs = params.toString();
    const res = await fetch(`${API_BASE}/inspections${qs ? `?${qs}` : ''}`, {
      headers: authHeaders(),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || `Could not load inspection history (HTTP ${res.status})`);
    }
    const json = await res.json();
    return {
      inspections: json.data?.inspections || [],
      total: json.data?.total ?? 0,
      totalPages: json.data?.totalPages ?? 1,
      page: json.data?.page ?? 1,
    };
  },

  async createSite(payload: {
    name: string;
    location: string;
    capacityKw: number;
    installationDate: string;
  }): Promise<{ site?: any; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/sites`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        return { site: json.data };
      }
      if (res.status === 401 || res.status === 403) {
        return { error: 'Sign in to save changes to the site inventory.' };
      }
      return { error: json?.error || `Could not save the site (HTTP ${res.status}).` };
    } catch {
      return { error: 'The API is unreachable, so the site was not saved.' };
    }
  },

  async createPanel(payload: {
    siteId: string;
    panelCode: string;
    manufacturer: string;
    modelNumber: string;
    ratedPowerWatts: number;
    status?: string;
  }): Promise<{ panel?: any; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/panels`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        return { panel: json.data };
      }
      if (res.status === 401 || res.status === 403) {
        return { error: 'Sign in to register new modules.' };
      }
      return { error: json?.error || `Could not register the module (HTTP ${res.status}).` };
    } catch {
      return { error: 'The API is unreachable, so the module was not registered.' };
    }
  },

  async getCleaningDecision(siteId: string): Promise<any> {
    // A visitor without an account gets the worked example, computed in the page.
    if (!getStoredToken()) return demoCleaningPayload();

    const res = await fetch(`${API_BASE}/decisions/cleaning?siteId=${encodeURIComponent(siteId)}`, {
      headers: authHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not load the cleaning decision (HTTP ${res.status})`);
    return json.data;
  },

  async saveCleaningEconomics(
    siteId: string,
    payload: {
      currency: string;
      pricePerKwh: number;
      cleaningCostPerVisit: number;
      specificYieldKwhPerKwpPerDay?: number;
      soilingRatePerDay?: number;
      currentIntervalDays?: number;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/decisions/cleaning?siteId=${encodeURIComponent(siteId)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not save the economics (HTTP ${res.status})`);
    return json.data;
  },

  async getPriorities(siteId?: string): Promise<any> {
    if (!getStoredToken()) return demoPrioritiesPayload();

    const qs = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
    const res = await fetch(`${API_BASE}/decisions/priorities${qs}`, { headers: authHeaders() });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not load the priorities (HTTP ${res.status})`);
    return json.data;
  },

  /** The inspection report as a PDF file, in the requested language. */
  async getInspectionReportPdfUrl(inspectionId: string, lang: 'ar' | 'en'): Promise<string> {
    const res = await fetch(`${API_BASE}/reports/inspection/${encodeURIComponent(inspectionId)}/pdf?lang=${lang}`, {
      headers: authHeaders(),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      throw new Error(json?.error || `Could not build the PDF (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async getWorkOrders(query: { status?: string; assigneeId?: string; siteId?: string; overdue?: boolean; openOnly?: boolean } = {}): Promise<any> {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.assigneeId) params.set('assigneeId', query.assigneeId);
    if (query.siteId) params.set('siteId', query.siteId);
    if (query.overdue) params.set('overdue', 'true');
    if (query.openOnly) params.set('openOnly', 'true');
    const qs = params.toString();
    const res = await fetch(`${API_BASE}/work-orders${qs ? `?${qs}` : ''}`, { headers: authHeaders() });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not load the work orders (HTTP ${res.status})`);
    return json.data;
  },

  async getWorkOrdersSummary(): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders/summary`, { headers: authHeaders() });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not load the work order summary (HTTP ${res.status})`);
    return json.data;
  },

  async getWorkOrder(id: string): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(id)}`, { headers: authHeaders() });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not load the work order (HTTP ${res.status})`);
    return json.data.workOrder;
  },

  async createWorkOrder(payload: {
    inspectionId?: string;
    siteId?: string;
    panelId?: string;
    title?: string;
    description?: string;
    assigneeId?: string;
    dueDate?: string;
    priorityBand?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not open the work order (HTTP ${res.status})`);
    return json.data.workOrder;
  },

  async updateWorkOrder(id: string, payload: Record<string, unknown>): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not save the work order (HTTP ${res.status})`);
    return json.data.workOrder;
  },

  async transitionWorkOrder(id: string, status: string, message?: string): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, message }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not move the job (HTTP ${res.status})`);
    return json.data.workOrder;
  },

  async addWorkOrderNote(id: string, message: string): Promise<any> {
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not add the note (HTTP ${res.status})`);
    return json.data.event;
  },

  async addWorkOrderPhoto(id: string, file: File): Promise<any> {
    const form = new FormData();
    form.append('image', file);
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(id)}/photos`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || `Could not attach the photo (HTTP ${res.status})`);
    return json.data.photo;
  },

  async getOrg(): Promise<{
    organization: { id: string; name: string };
    role: string;
    members: Array<{ userId: string; name: string; email: string; role: string; joinedAt: string }>;
    invitations: Array<{ id: string; email: string; role: string; createdAt: string }>;
  }> {
    const res = await fetch(`${API_BASE}/org`, { headers: authHeaders() });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(json?.error || `Could not load the team (HTTP ${res.status})`);
    }
    return json.data;
  },

  async inviteMember(email: string, role: string): Promise<{ ok: boolean; error?: string; message?: string }> {
    try {
      const res = await fetch(`${API_BASE}/org/members/invite`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, error: json?.error || `Invite failed (HTTP ${res.status})` };
      return { ok: true, message: json?.message };
    } catch {
      return { ok: false, error: 'The API is unreachable, so the invitation was not created.' };
    }
  },

  async updateMemberRole(userId: string, role: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/org/members/${userId}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ role }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, error: json?.error || `Role change failed (HTTP ${res.status})` };
      return { ok: true };
    } catch {
      return { ok: false, error: 'The API is unreachable, so the role was not changed.' };
    }
  },

  async removeMember(userId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/org/members/${userId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, error: json?.error || `Removal failed (HTTP ${res.status})` };
      return { ok: true };
    } catch {
      return { ok: false, error: 'The API is unreachable, so the member was not removed.' };
    }
  },

  async getSites(): Promise<any[]> {
    try {
      const res = await fetch(`${API_BASE}/sites`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {}
    return [
      { id: 'site-1', name: 'Helios Array Phase 1', location: 'Mojave Desert, Nevada', capacityKw: 5200, panelCount: 84 },
      { id: 'site-2', name: 'Noor Oasis Solar Park', location: 'Dubai South Innovation Hub', capacityKw: 12500, panelCount: 160 },
      { id: 'site-3', name: 'Telemark Solvorn Field', location: 'Telemark, Norway', capacityKw: 1800, panelCount: 42 },
    ];
  },

  async getPanels(siteId?: string): Promise<any[]> {
    try {
      const url = siteId ? `${API_BASE}/panels?siteId=${siteId}` : `${API_BASE}/panels`;
      const res = await fetch(url, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {}
    // Sample fleet for an offline/demo session. The data-sheet values travel with it, so the
    // physics lab starts on the same module the studio inspects instead of on blank defaults.
    return [
      { id: 'p1', panelCode: 'HEL-STR01-MOD01', manufacturer: 'LONGi Solar', modelNumber: 'LR5-72HBD-540M', ratedPowerWatts: 540, ratedVmp: 41.65, ratedImp: 12.97, ratedVoc: 49.5, ratedIsc: 13.8, surfaceAreaM2: 2.58, tempCoeffPmax: -0.34, status: 'ACTIVE', site: { name: 'Helios Array' } },
      { id: 'p2', panelCode: 'HEL-STR01-MOD02', manufacturer: 'LONGi Solar', modelNumber: 'LR5-72HBD-540M', ratedPowerWatts: 540, ratedVmp: 41.65, ratedImp: 12.97, ratedVoc: 49.5, ratedIsc: 13.8, surfaceAreaM2: 2.58, tempCoeffPmax: -0.34, status: 'ACTIVE', site: { name: 'Helios Array' } },
      { id: 'p3', panelCode: 'NOOR-BLK-A04', manufacturer: 'JinkoSolar', modelNumber: 'Tiger Pro 72HC', ratedPowerWatts: 535, ratedVmp: 41.15, ratedImp: 13.0, ratedVoc: 49.3, ratedIsc: 13.8, surfaceAreaM2: 2.58, tempCoeffPmax: -0.35, status: 'ACTIVE', site: { name: 'Noor Oasis' } },
      { id: 'p4', panelCode: 'NOOR-BLK-B12', manufacturer: 'JinkoSolar', modelNumber: 'Tiger Pro 72HC', ratedPowerWatts: 535, ratedVmp: 41.15, ratedImp: 13.0, ratedVoc: 49.3, ratedIsc: 13.8, surfaceAreaM2: 2.58, tempCoeffPmax: -0.35, status: 'MAINTENANCE', site: { name: 'Noor Oasis' } },
    ];
  },

  async getTimeSeries(panelId?: string): Promise<any[]> {
    try {
      const url = panelId ? `${API_BASE}/analytics/time-series?panelId=${panelId}` : `${API_BASE}/analytics/time-series`;
      const res = await fetch(url, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {}

    const now = Date.now();
    const mock = [];
    for (let i = 12; i >= 0; i--) {
      const timeStr = new Date(now - i * 3600000 * 2).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const factor = Math.sin(((12 - i) / 12) * Math.PI);
      const irr = Math.max(100, Math.round(980 * factor));
      const p = Math.max(20, Math.round(480 * factor));
      mock.push({
        measuredAt: timeStr,
        irradiance: irr,
        electricalPower: p,
        efficiencyPercent: Math.round((18.5 + factor * 2) * 10) / 10,
        voltage: 41.2,
        current: Math.round((p / 41.2) * 10) / 10,
        cellTemp: Math.round((28 + factor * 18) * 10) / 10,
      });
    }
    return mock;
  },

  /**
   * Report for one inspection id.
   * - `{ report, offline: false }` when the API returned the stored record
   * - `{ report: null, offline: false }` when the API has no such record (404)
   * - `{ report: <demo sheet>, offline: true }` only when the API cannot be reached
   */
  async getInspectionReport(id: string): Promise<{ report: any | null; offline: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/reports/inspection/${id}`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        return { report: json.data, offline: false };
      }
      return { report: null, offline: false };
    } catch {
      return { report: this.buildOfflineReport(id), offline: true };
    }
  },

  /** Offline-only demo sheet, used when the API is unreachable. Never a stored record. */
  buildOfflineReport(id: string) {
    return {
      reportId: `REP-${id.slice(0, 8).toUpperCase()}`,
      generatedAt: new Date().toISOString(),
      inspectionId: id,
      inspectionDate: new Date().toISOString(),
      inspector: 'Tariq Al-Mansoor (PV Field Engineer)',
      site: { name: 'Helios Array Phase 1', location: 'Mojave Desert, Nevada', capacityKw: 5200 },
      panel: {
        panelCode: 'HEL-STR01-MOD01',
        manufacturer: 'LONGi Solar',
        modelNumber: 'LR5-72HBD-540M',
        ratedPowerWatts: 540,
        surfaceAreaM2: 2.58,
        tempCoeffPmax: -0.35,
        status: 'ACTIVE',
      },
      aiInspection: {
        modelName: 'Offline demo record (no model ran)',
        modelArchitecture: 'Not a trained model — static offline sample',
        predictedClass: 'Dusty',
        confidencePercent: 88.7,
        probabilities: {
          Clean: 0.041,
          'Bird-Drop': 0.015,
          Dusty: 0.887,
          'Snow-Covered': 0.004,
          'Electrical-Damage': 0.028,
          'Physical-Damage': 0.025,
        },
        isMockMode: true,
        statusNote: 'DEMO_MOCK_MODE (Weights missing in ./weights)',
      },
      physicalTelemetry: {
        voltageVolts: 39.1,
        currentAmperes: 11.2,
        irradianceWm2: 980.0,
        ambientTempC: 32.0,
        cellTempC: 62.6,
        electricalPowerWatts: 437.9,
        solarInputPowerWatts: 2528.4,
        conversionEfficiencyPercent: 17.3,
        isSimulated: true,
        notes: 'Simulated physical telemetry for demonstration.',
      },
      recommendations: [
        'Uniform particulate soiling layer identified.',
        'Automated or manual array wash recommended when soiling losses exceed threshold.',
      ],
      notes: 'Routine survey post-haboob dust storm event.',
      disclaimer:
        'IMPORTANT NOTICE: SolarMind AI image predictions and physical computations are provided as automated decision-support indicators. They do not constitute a certified electrical engineering diagnostic or warranty claim authorization.',
    };
  },
};
