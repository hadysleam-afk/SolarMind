import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * The two decision screens end to end: the cleaning decision from a site's own
 * readings and the customer's own economics, and the fault ranking by expected
 * revenue loss. Also proves both stay inside the caller's organization.
 */

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface SignedUp {
  token: string;
  userId: string;
  orgId: string;
}

const signUp = async (email: string, name: string, orgName: string): Promise<SignedUp> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Tenant-Pass-2026', organizationName: orgName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token,
    userId: res.body.data.user.id,
    orgId: res.body.data.user.organization.id,
  };
};

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000);

let owner: SignedUp;
let other: SignedUp;
let siteId: string;
let panelId: string;

beforeAll(async () => {
  await prisma.siteEconomics.deleteMany();
  await prisma.maintenanceRecord.deleteMany();
  await prisma.measurement.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.solarPanel.deleteMany();
  await prisma.solarSite.deleteMany();
  await prisma.invitation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();

  owner = await signUp('decisions.owner@test.local', 'Decisions Owner', 'Decisions Co');
  other = await signUp('decisions.other@test.local', 'Other Owner', 'Other Co');

  const site = await request(app)
    .post('/api/v1/sites')
    .set(auth(owner.token))
    .send({
      name: 'Decisions Roof',
      location: 'Cairo',
      capacityKw: 100,
      installationDate: '2026-01-01T00:00:00.000Z',
    });
  expect(site.status).toBe(201);
  siteId = site.body.data.id;

  const panel = await request(app)
    .post('/api/v1/panels')
    .set(auth(owner.token))
    .send({ siteId, panelCode: 'DEC-01', manufacturer: 'LONGi', modelNumber: 'LR5-540M' });
  expect(panel.status).toBe(201);
  panelId = panel.body.data.id;

  // One clean reading 30 days ago, then five dusty ones: the module's own best state
  // is the clean reading, so the shortfall of the recent five is its soiling loss.
  await prisma.measurement.create({
    data: {
      panelId,
      orgId: owner.orgId,
      voltage: 41,
      current: 8.0,
      irradiance: 1000,
      ambientTemp: 25,
      electricalPower: 328,
      solarInputPower: 1950,
      efficiencyPercent: 16.8,
      measuredAt: daysAgo(30),
    },
  });

  for (let i = 0; i < 5; i += 1) {
    await prisma.measurement.create({
      data: {
        panelId,
        orgId: owner.orgId,
        voltage: 40,
        current: 7.6,
        irradiance: 1000,
        ambientTemp: 25,
        electricalPower: 304,
        solarInputPower: 1950,
        efficiencyPercent: 15.6,
        measuredAt: daysAgo(10 - i),
      },
    });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('cleaning decision', () => {
  it('reports what is missing before it will invent a number', async () => {
    const res = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(owner.token));

    expect(res.status).toBe(200);
    expect(res.body.data.economics).toBeNull();
    expect(res.body.data.decision).toBeNull();
    expect(res.body.data.missing).toContain('economics');
  });

  it('measures the soiling loss from the site’s own readings', async () => {
    const res = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(owner.token));

    const soiling = res.body.data.soiling;
    expect(soiling.panelsMeasured).toBe(1);
    expect(soiling.readings).toBe(6);
    // Recent five: 40 V × 7.6 A = 304 W against 400 × (1 − 0.38/100 × 31.25) = 352.5 W → 0.8624
    // Best state: 41 × 8.0 = 328 W → 0.9305; loss = 1 − 0.8624/0.9305 = 0.0732
    expect(soiling.siteLossFraction).toBeCloseTo(0.0732, 3);
  });

  it('turns the customer’s own numbers into a schedule and a saving', async () => {
    const put = await request(app)
      .put(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(owner.token))
      .send({
        currency: 'EGP',
        pricePerKwh: 0.2,
        cleaningCostPerVisit: 200,
        currentIntervalDays: 60,
      });
    expect(put.status).toBe(200);
    expect(put.body.data.economics.currency).toBe('EGP');

    const res = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(owner.token));

    const decision = res.body.data.decision;
    expect(decision).not.toBeNull();
    // 100 kW × 4.5 kWh/kWp/day × 0.2 = 90 per day at full output
    expect(decision.dailyRevenueAtFullOutput).toBeCloseTo(90, 6);
    // T* = sqrt(2 × 200 / (90 × 0.005)) = 29.81 days
    expect(decision.optimalIntervalDays).toBeCloseTo(29.814, 2);
    // Loss at that point = 0.005 × 29.814 = 0.1491, above today's 0.0732 → wait
    expect(decision.lossAtOptimalCleaning).toBeCloseTo(0.1491, 3);
    expect(decision.recommendation).toBe('WAIT');
    expect(decision.daysUntilNextCleaning).toBe(16);
    // Cleaning every 60 days costs more per year than every ~30
    expect(decision.annualSavingsVersusCurrentInterval).toBeGreaterThan(0);
    // Defaults are labelled as defaults, not passed off as measurements
    expect(res.body.data.defaults.specificYieldIsDefault).toBe(true);
    expect(res.body.data.defaults.soilingRateIsDefault).toBe(true);
    expect(res.body.data.site.currency).toBe('EGP');
  });

  it('keeps the other company out', async () => {
    const read = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(other.token));
    expect(read.status).toBe(404);

    const write = await request(app)
      .put(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(other.token))
      .send({ currency: 'USD', pricePerKwh: 1, cleaningCostPerVisit: 1 });
    expect(write.status).toBe(404);
  });

  it('lets a technician read the decision but not set the money', async () => {
    await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(owner.token))
      .send({ email: 'decisions.tech@test.local', role: 'TECHNICIAN' });
    const tech = await signUp('decisions.tech@test.local', 'Tech', 'ignored');

    const read = await request(app)
      .get(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(tech.token));
    expect(read.status).toBe(200);

    const write = await request(app)
      .put(`/api/v1/decisions/cleaning?siteId=${siteId}`)
      .set(auth(tech.token))
      .send({ currency: 'USD', pricePerKwh: 1, cleaningCostPerVisit: 1 });
    expect(write.status).toBe(403);
  });
});

describe('fault priorities', () => {
  beforeAll(async () => {
    const older = await request(app)
      .post('/api/v1/inspections')
      .set(auth(owner.token))
      .field('panelId', panelId)
      .attach('image', Buffer.from('89504e470d0a1a0a', 'hex'), {
        filename: 'a.png',
        contentType: 'image/png',
      });

    await prisma.inspection.update({
      where: { id: older.body.data.inspection.id },
      data: { status: 'FLAGGED', inspectionDate: daysAgo(10) },
    });
    await prisma.prediction.update({
      where: { inspectionId: older.body.data.inspection.id },
      data: { predictedClass: 'Electrical-Damage', classIndex: 4 },
    });

    const newer = await request(app)
      .post('/api/v1/inspections')
      .set(auth(owner.token))
      .field('panelId', panelId)
      .attach('image', Buffer.from('89504e470d0a1a0a', 'hex'), {
        filename: 'b.png',
        contentType: 'image/png',
      });

    await prisma.inspection.update({
      where: { id: newer.body.data.inspection.id },
      data: { status: 'REVIEW_NEEDED', inspectionDate: daysAgo(2) },
    });
    await prisma.prediction.update({
      where: { inspectionId: newer.body.data.inspection.id },
      data: { predictedClass: 'Dusty', classIndex: 2 },
    });
  });

  it('ranks by expected revenue loss, not by date', async () => {
    const res = await request(app).get('/api/v1/decisions/priorities').set(auth(owner.token));

    expect(res.status).toBe(200);
    const items = res.body.data.items;
    expect(items).toHaveLength(2);
    expect(items[0].predictedClass).toBe('Electrical-Damage');
    expect(items[0].rank).toBe(1);
    // 0.35 × 0.4 kW × 4.5 sun-hours × 0.2 per kWh = 0.126 per day, 10 days open = 1.26
    expect(items[0].dailyEnergyLossKwh).toBeCloseTo(0.63, 6);
    expect(items[0].dailyLoss).toBeCloseTo(0.126, 6);
    expect(items[0].expectedLoss).toBeCloseTo(1.26, 6);
    expect(items[0].currency).toBe('EGP');
    // The newer but milder fault comes second
    expect(items[1].predictedClass).toBe('Dusty');
    expect(res.body.data.totals.openIssues).toBe(2);
  });

  it('shows the other company nothing', async () => {
    const res = await request(app).get('/api/v1/decisions/priorities').set(auth(other.token));
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(0);
    expect(res.body.data.totals.openIssues).toBe(0);
  });
});
