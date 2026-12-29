import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';
import { aiService } from './services/aiService';

/**
 * A reading is evidence, and money only ever comes from one.
 *
 * These go through HTTP like a real client: the classification is stubbed so an
 * inspection can be created, and the physics service stays unreachable exactly as it is
 * when it is asleep in production.
 */

const app = createApp();

const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
  'hex'
);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

let token: string;
let siteId: string;
let panelWithReadings: string;
let panelWithout: string;

beforeAll(async () => {
  // The limiters live in the process: a previous file's registrations must not
  // count against this one.
  resetAllRateLimits();
  await prisma.invoice.deleteMany();
  await prisma.workOrderEvent.deleteMany();
  await prisma.workOrderPhoto.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.measurement.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.inspectionImage.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.solarPanel.deleteMany();
  await prisma.siteEconomics.deleteMany();
  await prisma.solarSite.deleteMany();
  await prisma.invitation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();

  const registered = await request(app).post('/api/v1/auth/register').send({
    name: 'Evidence Owner',
    email: 'evidence@saas.local',
    password: 'Evidence-Pass-2026',
    organizationName: 'Evidence O&M',
  });
  expect(registered.status).toBe(201);
  token = registered.body.data.token;

  // The classifier is stubbed: this suite is about what happens to the reading, not about
  // the model. Everything else stays as it is in production, including the dead network.
  jest.spyOn(aiService, 'predict').mockResolvedValue({
    model_name: 'test-model',
    model_architecture: 'test',
    model_version: 'test',
    predicted_class: 'Dusty',
    class_index: 2,
    confidence: 0.88,
    probabilities: { Clean: 0.02, Dusty: 0.88 },
    inference_time_ms: 5,
    is_mock: false,
    status: 'ok',
  } as any);

  const site = await request(app)
    .post('/api/v1/sites')
    .set(auth(token))
    .send({ name: 'Evidence Site', location: 'Riyadh', capacityKw: 250, installationDate: '2026-01-15T00:00:00.000Z' });
  expect(site.status).toBe(201);
  siteId = site.body.data.id;

  const economics = await request(app)
    .put(`/api/v1/decisions/cleaning?siteId=${siteId}`)
    .set(auth(token))
    .send({ currency: 'SAR', pricePerKwh: 0.2, cleaningCostPerVisit: 400 });
  expect(economics.status).toBe(200);

  const first = await request(app)
    .post('/api/v1/panels')
    .set(auth(token))
    .send({ siteId, panelCode: 'EVD-01', manufacturer: 'Jinko', modelNumber: 'Tiger' });
  panelWithReadings = first.body.data.id;

  const second = await request(app)
    .post('/api/v1/panels')
    .set(auth(token))
    .send({ siteId, panelCode: 'EVD-02', manufacturer: 'Jinko', modelNumber: 'Tiger' });
  panelWithout = second.body.data.id;
});

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('a reading survives a calculation that did not run', () => {
  it('saves voltage, current, irradiance and temperature even when the physics service is down', async () => {
    const created = await request(app)
      .post('/api/v1/inspections')
      .set(auth(token))
      .field('panelId', panelWithReadings)
      .field('voltage', '33.2')
      .field('current', '9.2')
      .field('irradiance', '900')
      .field('ambientTemp', '30')
      .attach('image', PNG_BYTES, { filename: 'reading.png', contentType: 'image/png' });

    expect(created.status).toBe(201);
    expect(created.body.data.inspection.id).toBeTruthy();

    const measurement = await prisma.measurement.findFirst({
      where: { panelId: panelWithReadings },
    });

    expect(measurement).not.toBeNull();
    expect(measurement!.voltage).toBeCloseTo(33.2, 3);
    expect(measurement!.current).toBeCloseTo(9.2, 3);
    expect(measurement!.irradiance).toBe(900);
    expect(measurement!.ambientTemp).toBe(30);
    // The calculation did not run, and the row says so instead of disappearing.
    expect(measurement!.calculationStatus).toBe('NOT_COMPUTED');
    expect(measurement!.efficiencyPercent).toBeNull();
    expect(measurement!.calculationNote).toContain('physics service did not answer');
  });

  it('creates a photo-only inspection with no measurement at all', async () => {
    const created = await request(app)
      .post('/api/v1/inspections')
      .set(auth(token))
      .field('panelId', panelWithout)
      .attach('image', PNG_BYTES, { filename: 'photo-only.png', contentType: 'image/png' });

    expect(created.status).toBe(201);
    const measurements = await prisma.measurement.count({ where: { panelId: panelWithout } });
    expect(measurements).toBe(0);
  });
});

describe('the fault list prices what was measured and refuses what was not', () => {
  it('gives the inspected module a measured loss and the photo-only one no money', async () => {
    const priorities = await request(app)
      .get(`/api/v1/decisions/priorities?siteId=${siteId}`)
      .set(auth(token));

    expect(priorities.status).toBe(200);
    const items = priorities.body.data.items as any[];
    expect(items.length).toBe(2);

    const measured = items.find(item => item.panelCode === 'EVD-01');
    const guessed = items.find(item => item.panelCode === 'EVD-02');

    expect(measured.basis).toBe('MEASURED');
    expect(measured.lossFraction).toBeGreaterThan(0);
    expect(measured.expectedLoss).not.toBeNull();
    expect(measured.basisNote).toContain('Measured');

    expect(guessed.basis).toBe('ESTIMATED');
    expect(guessed.expectedLoss).toBeNull();
    expect(guessed.dailyLoss).toBeNull();
    expect(guessed.basisNote).toContain('no money figure');

    // The class weight is still there as a guess, and it is not money.
    expect(guessed.severityWeight).toBeGreaterThan(0);

    const totals = priorities.body.data.totals;
    expect(totals.measuredIssues).toBe(1);
    expect(totals.estimatedIssues).toBe(1);
    expect(totals.expectedLossBasis).toBe('MEASURED');
    expect(priorities.body.data.note).toContain('no usable reading');
  });

  it('names the defaults the cleaning maths fell back on', async () => {
    const cleaning = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(token));

    expect(cleaning.status).toBe(200);
    // One reading is not enough for the soiling comparison, and the answer says so
    // rather than inventing a number.
    expect(cleaning.body.data.missing).toContain('readings');
    expect(cleaning.body.data.defaults.specificYieldIsDefault).toBe(true);
    expect(cleaning.body.data.defaults.soilingRateIsDefault).toBe(true);
  });
});
