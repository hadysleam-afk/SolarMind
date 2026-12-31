import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';
import { signAccessToken } from './middleware/auth';

/**
 * Human review of model predictions.
 *
 * The model's answer must survive a technician's correction untouched, a correction belongs
 * to the company that owns the inspection, and only a role that may act on engineering
 * records may review at all.
 */

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface SignedUp {
  token: string;
  userId: string;
  orgId: string;
}

let ownerA: SignedUp;
let viewerA: SignedUp;
let ownerB: SignedUp;
let inspectionAId: string;
let inspectionBId: string;

const signUp = async (email: string, name: string, orgName?: string): Promise<SignedUp> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Review-Pass-2026', organizationName: orgName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token as string,
    userId: res.body.data.user.id as string,
    orgId: res.body.data.user.organization.id as string,
  };
};

const seedInspection = async (orgId: string, userId: string, code: string) => {
  const site = await prisma.solarSite.create({
    data: {
      name: `Site ${code}`,
      location: 'Riyadh, Saudi Arabia',
      capacityKw: 50,
      installationDate: new Date('2026-02-01T00:00:00.000Z'),
      userId,
      orgId,
    },
  });
  const panel = await prisma.solarPanel.create({
    data: {
      siteId: site.id,
      orgId,
      panelCode: code,
      manufacturer: 'Jinko',
      modelNumber: 'JKM-550',
      ratedPowerWatts: 550,
    },
  });
  const inspection = await prisma.inspection.create({
    data: {
      panelId: panel.id,
      orgId,
      userId,
      imagePath: `inspection-${code}.jpg`,
      originalFilename: `${code}.jpg`,
      inspectionDate: new Date('2026-12-30T08:00:00.000Z'),
    },
  });
  await prisma.prediction.create({
    data: {
      inspectionId: inspection.id,
      modelName: 'mobilenetv3-small',
      modelArchitecture: 'MobileNetV3-Small',
      predictedClass: 'Dusty',
      classIndex: 2,
      confidence: 0.42,
      probabilitiesJson: '{}',
      inferenceTimeMs: 12,
      isMock: false,
      needsReview: true,
    },
  });
  return inspection.id;
};

beforeAll(async () => {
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

  ownerA = await signUp('review.owner.a@test.local', 'Owner A', 'Alpha O&M');
  ownerB = await signUp('review.owner.b@test.local', 'Owner B', 'Beta O&M');
  // A viewer cannot register into someone else's company, so the account is created
  // directly with a membership in Alpha. Only the role matters for this suite.
  const viewer = await prisma.user.create({
    data: {
      name: 'Viewer A',
      email: 'review.viewer.a@test.local',
      passwordHash: 'not-used-in-this-suite',
      role: 'VIEWER',
    },
  });
  await prisma.membership.create({
    data: { userId: viewer.id, orgId: ownerA.orgId, role: 'VIEWER' },
  });
  viewerA = {
    token: signAccessToken({ id: viewer.id, email: viewer.email, role: viewer.role }),
    userId: viewer.id,
    orgId: ownerA.orgId,
  };

  inspectionAId = await seedInspection(ownerA.orgId, ownerA.userId, 'ALPHA-01');
  inspectionBId = await seedInspection(ownerB.orgId, ownerB.userId, 'BETA-01');
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('a technician reviews a prediction', () => {
  it('flags a low-confidence prediction for review', async () => {
    const prediction = await prisma.prediction.findUnique({ where: { inspectionId: inspectionAId } });
    expect(prediction?.needsReview).toBe(true);
    expect(prediction?.reviewStatus).toBe('PENDING');
  });

  it('confirms the model answer and keeps it untouched', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(ownerA.token))
      .send({ decision: 'CONFIRMED', note: 'Matches what I saw on site.' });

    expect(res.status).toBe(200);
    const p = res.body.data.prediction;
    expect(p.reviewStatus).toBe('CONFIRMED');
    expect(p.reviewedClass).toBe('Dusty');
    expect(p.predictedClass).toBe('Dusty');
    expect(p.needsReview).toBe(false);
    expect(p.reviewedByUserId).toBe(ownerA.userId);
  });

  it('refuses a correction that is not a known class', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(ownerA.token))
      .send({ decision: 'CORRECTED', correctedClass: 'Cracked' });
    expect(res.status).toBe(400);
  });

  it('refuses a correction that repeats the prediction', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(ownerA.token))
      .send({ decision: 'CORRECTED', correctedClass: 'Dusty' });
    expect(res.status).toBe(400);
  });

  it('stores the correction beside the original answer', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(ownerA.token))
      .send({ decision: 'CORRECTED', correctedClass: 'Bird-Drop', note: 'Droppings, not dust.' });

    expect(res.status).toBe(200);
    const p = res.body.data.prediction;
    expect(p.reviewStatus).toBe('CORRECTED');
    expect(p.reviewedClass).toBe('Bird-Drop');
    // The model's own answer survives the correction.
    expect(p.predictedClass).toBe('Dusty');
    expect(p.confidence).toBeCloseTo(0.42, 5);
  });

  it('does not let a viewer review engineering records', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(viewerA.token))
      .send({ decision: 'CONFIRMED' });
    expect(res.status).toBe(403);
  });

  it('does not let another company review this prediction', async () => {
    const res = await request(app)
      .patch(`/api/v1/inspections/${inspectionAId}/prediction/review`)
      .set(auth(ownerB.token))
      .send({ decision: 'CONFIRMED' });
    expect(res.status).toBe(404);

    const untouched = await prisma.prediction.findUnique({ where: { inspectionId: inspectionAId } });
    expect(untouched?.reviewStatus).toBe('CORRECTED');
  });
});

describe('corrections export', () => {
  it('exports only this company\'s corrections, with both classes', async () => {
    const res = await request(app)
      .get('/api/v1/reports/corrections.csv')
      .set(auth(ownerA.token));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('predicted_class,confidence,corrected_class');
    expect(res.text).toContain('ALPHA-01');
    expect(res.text).toContain('Dusty,0.42,Bird-Drop');
    expect(res.text).not.toContain('BETA-01');
  });

  it('gives another company no rows of ours', async () => {
    const res = await request(app)
      .get('/api/v1/reports/corrections.csv')
      .set(auth(ownerB.token));
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('ALPHA-01');
  });

  it('leaves an unreviewed prediction out of the export', async () => {
    const res = await request(app)
      .get('/api/v1/reports/corrections.csv')
      .set(auth(ownerA.token));
    expect(res.text).not.toContain('BETA-01');
    // BETA-01 is still PENDING in its own company, so its export is empty.
    const beta = await request(app)
      .get('/api/v1/reports/corrections.csv')
      .set(auth(ownerB.token));
    expect(beta.text.trim().split('\n').length).toBe(1);
  });
});
