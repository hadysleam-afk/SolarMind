import request from 'supertest';
import { createApp } from './app';

describe('SolarMind AI API Server', () => {
  const app = createApp();

  it('GET /api/v1/health returns 200 with service information', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.service).toContain('SolarMind AI');
  });

  it('GET /api/v1/models lists the deployed model and labels published figures as external', async () => {
    const res = await request(app).get('/api/v1/models');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.models)).toBe(true);
    // Five published benchmarks, plus the deployed model when the AI service answers.
    expect(res.body.data.models.length).toBeGreaterThanOrEqual(5);

    const published = res.body.data.models.find((m: any) => m.key === 'literature_resnet50');
    expect(published).toBeDefined();
    expect(published.reportedValAccuracy).toBe(91.38);
    // A published number is never presented as this deployment's own measurement.
    expect(published.evaluationSource).toBe('EXTERNAL_LITERATURE');
    expect(published.weightsPresent).toBe(false);
  });

  it('POST /api/v1/physics/calculate performs first-principles PV calculations', async () => {
    const payload = {
      voltage: 40.0,
      current: 10.0,
      irradiance: 1000.0,
      panel_area: 2.0,
      ambient_temp: 25.0,
      noct: 45.0,
      temp_coefficient: -0.38,
    };
    const res = await request(app)
      .post('/api/v1/physics/calculate')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.electrical_power_watts).toBe(400);
    expect(res.body.data.solar_input_power_watts).toBe(2000);
    expect(res.body.data.instantaneous_efficiency_percent).toBe(20);
    expect(res.body.data.is_physically_viable).toBe(true);
  });

  it('POST /api/v1/physics/calculate rejects physically invalid negative inputs', async () => {
    const payload = {
      voltage: -15.0,
      current: 10.0,
      irradiance: 1000.0,
      panel_area: 2.0,
    };
    const res = await request(app)
      .post('/api/v1/physics/calculate')
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
