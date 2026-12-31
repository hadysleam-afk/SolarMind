import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * Batch photo upload for one site.
 *
 * A crew shoots a whole string and uploads it in one go, so the answer has to come back per
 * photo: one bad file must not lose the other thirty-nine, and every stored photo has to land
 * on the right panel and the right company.
 *
 * The model itself is replaced here. These tests are about the batch plumbing, not about
 * whether the classifier is right.
 */

jest.mock('./services/aiService', () => ({
  aiService: {
    predict: jest.fn(),
    calculatePhysics: jest.fn(),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { aiService } = require('./services/aiService');

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface SignedUp { token: string; userId: string; orgId: string }

let ownerA: SignedUp;
let ownerB: SignedUp;
let siteAId: string;
let siteBId: string;
let panelA1: string;
let panelA2: string;
let panelB1: string;

const signUp = async (email: string, name: string, orgName: string): Promise<SignedUp> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Batch-Pass-2026', organizationName: orgName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token as string,
    userId: res.body.data.user.id as string,
    orgId: res.body.data.user.organization.id as string,
  };
};

const fakePrediction = (predictedClass: string, confidence: number) => ({
  predicted_class: predictedClass,
  confidence,
  probabilities: { Clean: 0.1, Dusty: 0.7, 'Bird-Drop': 0.2 },
  class_index: 1,
  model_name: 'test-model',
  model_architecture: 'resnet18',
  model_version: 'v-test',
  inference_time_ms: 11,
  is_mock: false,
  status: 'ok',
});

beforeAll(async () => {
  await prisma.maintenanceRecord.deleteMany();
  await prisma.measurement.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.inspectionImage.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.solarPanel.deleteMany();
  await prisma.solarSite.deleteMany();
  await prisma.invitation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();

  ownerA = await signUp('batch.owner.a@test.local', 'Owner A', 'Batch Alpha');
  ownerB = await signUp('batch.owner.b@test.local', 'Owner B', 'Batch Beta');

  const siteA = await prisma.solarSite.create({
    data: {
      name: 'Riyadh String 1',
      location: 'Riyadh, Saudi Arabia',
      capacityKw: 120,
      installationDate: new Date('2026-04-01T00:00:00.000Z'),
      userId: ownerA.userId,
      orgId: ownerA.orgId,
    },
  });
  siteAId = siteA.id;

  const p1 = await prisma.solarPanel.create({
    data: {
      siteId: siteA.id,
      orgId: ownerA.orgId,
      panelCode: 'RYD-S1-M01',
      manufacturer: 'Jinko',
      modelNumber: 'JKM-550',
      ratedPowerWatts: 550,
      surfaceAreaM2: 2.6,
    },
  });
  panelA1 = p1.id;

  const p2 = await prisma.solarPanel.create({
    data: {
      siteId: siteA.id,
      orgId: ownerA.orgId,
      panelCode: 'RYD-S1-M02',
      manufacturer: 'Jinko',
      modelNumber: 'JKM-550',
      ratedPowerWatts: 550,
      surfaceAreaM2: 2.6,
    },
  });
  panelA2 = p2.id;

  const siteB = await prisma.solarSite.create({
    data: {
      name: 'Dubai Roof',
      location: 'Dubai, UAE',
      capacityKw: 80,
      installationDate: new Date('2026-05-01T00:00:00.000Z'),
      userId: ownerB.userId,
      orgId: ownerB.orgId,
    },
  });
  siteBId = siteB.id;

  const pB = await prisma.solarPanel.create({
    data: {
      siteId: siteB.id,
      orgId: ownerB.orgId,
      panelCode: 'DXB-R1-M01',
      manufacturer: 'Trina',
      modelNumber: 'TSM-550',
      ratedPowerWatts: 550,
      surfaceAreaM2: 2.6,
    },
  });
  panelB1 = pB.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
  (aiService.predict as jest.Mock).mockReset();
  (aiService.predict as jest.Mock).mockResolvedValue(fakePrediction('Dusty', 0.82));
});

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);

describe('batch upload for one site', () => {
  it('stores one inspection per photo and answers per photo', async () => {
    const before = await prisma.inspection.count();

    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelId', panelA1)
      .attach('images', jpeg, { filename: 'm1.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'm2.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'm3.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.data.summary).toEqual({ total: 3, saved: 3, failed: 0 });
    expect(res.body.data.results.map((r: any) => r.status)).toEqual(['saved', 'saved', 'saved']);
    expect(res.body.data.results.map((r: any) => r.filename)).toEqual(['m1.jpg', 'm2.jpg', 'm3.jpg']);
    expect(res.body.data.results[0].inspectionId).toBeTruthy();
    expect(await prisma.inspection.count()).toBe(before + 3);

    // Every stored photo is attached to the panel the caller named, and keeps its own name.
    const stored = await prisma.inspection.findMany({
      where: { panelId: panelA1 },
      orderBy: { createdAt: 'desc' },
      take: 3,
      include: { prediction: true },
    });
    expect(stored).toHaveLength(3);
    expect(stored.map((s) => s.originalFilename).sort()).toEqual(['m1.jpg', 'm2.jpg', 'm3.jpg']);
    expect(stored.every((s) => s.prediction?.predictedClass === 'Dusty')).toBe(true);
    expect(stored.every((s) => s.orgId === ownerA.orgId)).toBe(true);
  });

  it('assigns each photo to its own panel when panelIds is given', async () => {
    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelIds', JSON.stringify([panelA1, panelA2]))
      .attach('images', jpeg, { filename: 'first.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'second.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    const ids: string[] = res.body.data.results.map((r: any) => r.inspectionId);
    const first = await prisma.inspection.findUnique({ where: { id: ids[0] } });
    const second = await prisma.inspection.findUnique({ where: { id: ids[1] } });
    expect(first?.panelId).toBe(panelA1);
    expect(second?.panelId).toBe(panelA2);
  });

  it('keeps going when one photo fails, and says which one', async () => {
    (aiService.predict as jest.Mock)
      .mockResolvedValueOnce(fakePrediction('Dusty', 0.82))
      .mockRejectedValueOnce(new Error('The model is not reachable right now'))
      .mockResolvedValueOnce(fakePrediction('Clean', 0.91));

    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelId', panelA1)
      .attach('images', jpeg, { filename: 'ok1.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'broken.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'ok2.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.data.summary).toEqual({ total: 3, saved: 2, failed: 1 });
    const failed = res.body.data.results.find((r: any) => r.status === 'failed');
    expect(failed.filename).toBe('broken.jpg');
    expect(failed.error).toContain('not reachable');
  });

  it('flags a low-confidence result for a human, exactly like a single upload', async () => {
    (aiService.predict as jest.Mock).mockResolvedValue(fakePrediction('Bird-Drop', 0.41));

    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelId', panelA2)
      .attach('images', jpeg, { filename: 'unsure.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.data.results[0].needsReview).toBe(true);
    const stored = await prisma.prediction.findFirst({
      where: { inspectionId: res.body.data.results[0].inspectionId },
    });
    expect(stored?.needsReview).toBe(true);
  });

  it('refuses a panel from another company, photo by photo, without storing it', async () => {
    const before = await prisma.inspection.count();

    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelIds', JSON.stringify([panelA1, panelB1]))
      .attach('images', jpeg, { filename: 'mine.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'theirs.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.data.summary).toEqual({ total: 2, saved: 1, failed: 1 });
    expect(res.body.data.results[1]).toMatchObject({
      filename: 'theirs.jpg',
      status: 'failed',
      error: 'Panel not found in this site',
    });
    expect(await prisma.inspection.count()).toBe(before + 1);
  });

  it('refuses a site from another company', async () => {
    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteBId)
      .field('panelId', panelB1)
      .attach('images', jpeg, { filename: 'x.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(404);
  });

  it('needs a site and a panel, and says so', async () => {
    const noSite = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('panelId', panelA1)
      .attach('images', jpeg, { filename: 'x.jpg', contentType: 'image/jpeg' });
    expect(noSite.status).toBe(400);
    expect(noSite.body.error).toContain('siteId is required');

    const noPanel = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .attach('images', jpeg, { filename: 'x.jpg', contentType: 'image/jpeg' });
    expect(noPanel.status).toBe(400);
    expect(noPanel.body.error).toContain('panelId or panelIds is required');

    const mismatch = await request(app)
      .post('/api/v1/inspections/batch')
      .set(auth(ownerA.token))
      .field('siteId', siteAId)
      .field('panelIds', JSON.stringify([panelA1]))
      .attach('images', jpeg, { filename: 'a.jpg', contentType: 'image/jpeg' })
      .attach('images', jpeg, { filename: 'b.jpg', contentType: 'image/jpeg' });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error).toContain('entries for');
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app)
      .post('/api/v1/inspections/batch')
      .field('siteId', siteAId)
      .field('panelId', panelA1)
      .attach('images', jpeg, { filename: 'x.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(401);
  });
});
