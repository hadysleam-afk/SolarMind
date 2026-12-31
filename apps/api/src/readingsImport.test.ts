import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * CSV import of inverter readings.
 *
 * The file a logger exports is never the same twice, so the caller maps columns. These tests
 * cover the mapping, the per-row validation, the preview that writes nothing, and the wall
 * between companies.
 */

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface SignedUp { token: string; userId: string; orgId: string }

let ownerA: SignedUp;
let ownerB: SignedUp;
let siteAId: string;
let panelAId: string;

const signUp = async (email: string, name: string, orgName: string): Promise<SignedUp> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Import-Pass-2026', organizationName: orgName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token as string,
    userId: res.body.data.user.id as string,
    orgId: res.body.data.user.organization.id as string,
  };
};

const CSV = [
  'time,V,A,G,T',
  '2026-12-30T08:00:00Z,32.1,8.4,720,31',
  '2026-12-30T08:05:00Z,31.8,8.1,700,32',
  '2026-12-30T08:10:00Z,0,0,690,33',
  '2026-12-30T08:15:00Z,30.2,7.9,not-a-number,30',
].join('\n');

const MAPPING = {
  timestamp: 'time',
  voltage: 'V',
  current: 'A',
  irradiance: 'G',
  temperature: 'T',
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

  ownerA = await signUp('import.owner.a@test.local', 'Owner A', 'Import Alpha');
  ownerB = await signUp('import.owner.b@test.local', 'Owner B', 'Import Beta');

  const site = await prisma.solarSite.create({
    data: {
      name: 'Riyadh Plant',
      location: 'Riyadh, Saudi Arabia',
      capacityKw: 250,
      installationDate: new Date('2026-03-01T00:00:00.000Z'),
      userId: ownerA.userId,
      orgId: ownerA.orgId,
    },
  });
  siteAId = site.id;

  const panel = await prisma.solarPanel.create({
    data: {
      siteId: site.id,
      orgId: ownerA.orgId,
      panelCode: 'RYD-STR1-M01',
      manufacturer: 'Jinko',
      modelNumber: 'JKM-550',
      ratedPowerWatts: 550,
      surfaceAreaM2: 2.6,
    },
  });
  panelAId = panel.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('preview writes nothing', () => {
  it('reports valid and rejected rows without storing anything', async () => {
    const before = await prisma.measurement.count();
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerA.token))
      .send({ csv: CSV, mapping: MAPPING, panelId: panelAId, dryRun: true });

    expect(res.status).toBe(200);
    expect(res.body.data.totalRows).toBe(4);
    expect(res.body.data.validRows).toBe(2);
    expect(res.body.data.rejectedRows).toBe(2);
    expect(res.body.data.errors.map((e: any) => e.line)).toEqual([4, 5]);
    expect(await prisma.measurement.count()).toBe(before);
  });

  it('names the column that is missing from the file', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerA.token))
      .send({ csv: CSV, mapping: { ...MAPPING, voltage: 'Volts' }, panelId: panelAId, dryRun: true });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Volts');
    expect(res.body.error).toContain('time, V, A, G, T');
  });
});

describe('import', () => {
  it('stores the valid rows with first-principles power and efficiency', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerA.token))
      .send({ csv: CSV, mapping: MAPPING, panelId: panelAId, dryRun: false });

    expect(res.status).toBe(201);
    expect(res.body.data.imported).toBe(2);

    const rows = await prisma.measurement.findMany({
      where: { panelId: panelAId },
      orderBy: { measuredAt: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].voltage).toBeCloseTo(32.1, 3);
    expect(rows[0].electricalPower).toBeCloseTo(32.1 * 8.4, 3);
    expect(rows[0].solarInputPower).toBeCloseTo(720 * 2.6, 3);
    expect(rows[0].isSimulated).toBe(false);
    expect(rows[0].ambientTempAssumed).toBe(false);
  });

  it('refuses a file whose rows all fail instead of importing nothing quietly', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerA.token))
      .send({
        csv: 'time,V,A,G,T\nbad,0,0,0,0',
        mapping: MAPPING,
        panelId: panelAId,
        dryRun: false,
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('No row passed validation');
  });

  it('refuses a panel that belongs to another site', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerA.token))
      .send({ csv: CSV, mapping: MAPPING, panelId: 'not-a-panel', dryRun: true });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('not part of this site');
  });
});

describe('the wall between companies', () => {
  it('does not let another company import into this site', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .set(auth(ownerB.token))
      .send({ csv: CSV, mapping: MAPPING, panelId: panelAId, dryRun: true });
    expect(res.status).toBe(404);
  });

  it('does not let a caller import without a session', async () => {
    const res = await request(app)
      .post(`/api/v1/sites/${siteAId}/readings/import`)
      .send({ csv: CSV, mapping: MAPPING, panelId: panelAId, dryRun: true });
    expect(res.status).toBe(401);
  });
});
