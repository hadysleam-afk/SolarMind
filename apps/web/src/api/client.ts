/**
 * SolarMind AI - Web API Client
 * Interfaces with Node.js Express API with graceful fallback to realistic simulated demo state.
 */

const API_BASE = '/api/v1';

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

export interface ModelBenchmark {
  key: string;
  name: string;
  architecture: string;
  reportedValAccuracy: number;
  inputResolution: string;
  weightsFile: string;
  parameters: string;
  description: string;
  strengths: string;
  limitations: string;
  weightsPresent: boolean;
  runtimeMode: string;
}

export const api = {
  async getOverview(): Promise<OverviewData> {
    try {
      const res = await fetch(`${API_BASE}/analytics/overview`);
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

  async getModels(): Promise<ModelBenchmark[]> {
    try {
      const res = await fetch(`${API_BASE}/models`);
      if (res.ok) {
        const json = await res.json();
        return json.data.models;
      }
    } catch {
      // Fallback
    }

    return [
      {
        key: 'resnet50',
        name: 'Fine-Tuned ResNet-50',
        architecture: 'ResNet-50 (Residual Deep CNN)',
        reportedValAccuracy: 91.38,
        inputResolution: '224x224 RGB',
        weightsFile: 'resnet50_solar.pth',
        parameters: '25.6M',
        description: 'Deep residual network initialized with ImageNet weights and fine-tuned on solar panel fault dataset.',
        strengths: 'Highest single-model accuracy, robust texture and crack differentiation.',
        limitations: 'Compute intensive for resource-constrained edge microcontrollers.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'ensemble',
        name: 'Soft Voting Ensemble',
        architecture: 'ResNet-50 + EfficientNet-B0',
        reportedValAccuracy: 90.23,
        inputResolution: '224x224 RGB',
        weightsFile: 'ensemble_weights.pth',
        parameters: '30.9M combined',
        description: 'Weighted probability averaging combining ResNet-50 and EfficientNet-B0.',
        strengths: 'Reduces misclassifications in borderline dust vs clean cases.',
        limitations: 'Requires sequential or parallel inference across both models.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'efficientnet_b0',
        name: 'Fine-Tuned EfficientNet-B0',
        architecture: 'EfficientNet-B0 (Compound Scaling)',
        reportedValAccuracy: 87.93,
        inputResolution: '224x224 RGB',
        weightsFile: 'efficientnet_b0_solar.pth',
        parameters: '5.3M',
        description: 'Lightweight compound-scaled convolutional neural network.',
        strengths: 'Extremely fast inference (~15ms on CPU), well suited for drone video streams.',
        limitations: 'Slightly lower recall on subtle bird-drop boundary features.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'svm',
        name: 'Tuned Support Vector Machine',
        architecture: 'RBF Kernel SVM on Engineered Features',
        reportedValAccuracy: 71.84,
        inputResolution: 'Color Histograms + Haralick Texture',
        weightsFile: 'svm_model.joblib',
        parameters: 'Kernel Vector',
        description: 'Classical machine learning baseline using handcrafted statistical descriptors.',
        strengths: 'Fast non-neural classification without GPU dependencies.',
        limitations: 'Vulnerable to sunlight angle shifts and cloud reflections.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'xgboost',
        name: 'Tuned XGBoost Classifier',
        architecture: 'Gradient Boosted Decision Trees',
        reportedValAccuracy: 69.54,
        inputResolution: 'Extracted Feature Vectors',
        weightsFile: 'xgboost_model.json',
        parameters: '500 Trees',
        description: 'Ensemble gradient boosted trees on tabular feature extractions.',
        strengths: 'Explicit feature importance ranking for color moments.',
        limitations: 'Disregards 2D spatial pixel neighbor patterns.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'random_forest',
        name: 'Tuned Random Forest',
        architecture: 'Random Forest (200 Estimators)',
        reportedValAccuracy: 67.24,
        inputResolution: 'Extracted Feature Vectors',
        weightsFile: 'rf_model.joblib',
        parameters: '200 Trees',
        description: 'Bagged ensemble of decision trees trained on color moments and local binary patterns.',
        strengths: 'Resistant to feature collinearity and fast training.',
        limitations: 'Sub-70% validation accuracy insufficient for high-consequence screening.',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
      {
        key: 'custom_cnn',
        name: 'Custom CNN (From Scratch)',
        architecture: '4-Layer Convolutional Network',
        reportedValAccuracy: 51.15,
        inputResolution: '150x150 RGB',
        weightsFile: 'custom_cnn.pth',
        parameters: '1.2M',
        description: 'Baseline convolutional architecture trained from random initialization without transfer learning.',
        strengths: 'Lightweight architecture demonstrating the critical necessity of pre-training.',
        limitations: 'Severe overfitting on limited training sample sizes (51.15% validation accuracy).',
        weightsPresent: false,
        runtimeMode: 'DEMO_MOCK_FALLBACK',
      },
    ];
  },

  async calculatePhysics(params: PhysicsParams): Promise<PhysicsResult> {
    try {
      const res = await fetch(`${API_BASE}/physics/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
        headers: { 'Content-Type': 'application/json' },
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

  async submitInspection(formData: FormData): Promise<any> {
    try {
      const res = await fetch(`${API_BASE}/inspections`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {
      // Fallback
    }

    // Client-side simulation fallback
    const classes = ['Clean', 'Bird-Drop', 'Dusty', 'Snow-Covered', 'Electrical-Damage', 'Physical-Damage'];
    const chosen = 'Dusty';
    return {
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
          statusNote: 'DEMO_MOCK_MODE (Demo simulation)',
        },
      },
    };
  },

  async getSites(): Promise<any[]> {
    try {
      const res = await fetch(`${API_BASE}/sites`);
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
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {}
    return [
      { id: 'p1', panelCode: 'HEL-STR01-MOD01', manufacturer: 'LONGi Solar', modelNumber: 'LR5-72HBD-540M', ratedPowerWatts: 540, status: 'ACTIVE', site: { name: 'Helios Array' } },
      { id: 'p2', panelCode: 'HEL-STR01-MOD02', manufacturer: 'LONGi Solar', modelNumber: 'LR5-72HBD-540M', ratedPowerWatts: 540, status: 'ACTIVE', site: { name: 'Helios Array' } },
      { id: 'p3', panelCode: 'NOOR-BLK-A04', manufacturer: 'JinkoSolar', modelNumber: 'Tiger Pro 72HC', ratedPowerWatts: 535, status: 'ACTIVE', site: { name: 'Noor Oasis' } },
      { id: 'p4', panelCode: 'NOOR-BLK-B12', manufacturer: 'JinkoSolar', modelNumber: 'Tiger Pro 72HC', ratedPowerWatts: 535, status: 'MAINTENANCE', site: { name: 'Noor Oasis' } },
    ];
  },

  async getTimeSeries(panelId?: string): Promise<any[]> {
    try {
      const url = panelId ? `${API_BASE}/analytics/time-series?panelId=${panelId}` : `${API_BASE}/analytics/time-series`;
      const res = await fetch(url);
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

  async getInspectionReport(id: string): Promise<any> {
    try {
      const res = await fetch(`${API_BASE}/reports/inspection/${id}`);
      if (res.ok) {
        const json = await res.json();
        return json.data;
      }
    } catch {}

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
        modelName: 'Fine-Tuned ResNet-50',
        modelArchitecture: 'ResNet-50 (Residual Deep CNN)',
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
