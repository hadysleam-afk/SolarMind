import request from 'supertest';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { JWT_SECRET, signAccessToken } from './middleware/auth';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * Authentication and authorization behaviour of the API.
 *
 * Every test runs against a throwaway PostgreSQL database and upload directory in the
 * system temp folder (see jest.setup.js and jest.globalSetup.js), never against the
 * development database or apps/api/uploads.
 */

const app = createApp();
const UPLOAD_DIR = process.env.UPLOAD_DIR as string;

// A 1x1 PNG: enough for multer's declared-type check.
const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
  'hex'
);

let userA: { id: string; email: string; role: string };
let userB: { id: string; email: string; role: string };
let orgA: { id: string };
let orgB: { id: string };
let tokenA: string;
let tokenB: string;
let siteAId: string;
let panelAId: string;
let inspectionAId: string;

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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

  const passwordHash = await bcrypt.hash('Test-Password-2026', 4);

  userA = await prisma.user.create({
    data: { name: 'Engineer A', email: 'engineer.a@test.local', passwordHash, role: 'ENGINEER' },
  });
  userB = await prisma.user.create({
    data: { name: 'Engineer B', email: 'engineer.b@test.local', passwordHash, role: 'ENGINEER' },
  });

  // Two separate companies: A owns the records below, B must never see them.
  orgA = await prisma.organization.create({ data: { name: 'Company A' } });
  orgB = await prisma.organization.create({ data: { name: 'Company B' } });
  await prisma.membership.create({ data: { userId: userA.id, orgId: orgA.id, role: 'OWNER' } });
  await prisma.membership.create({ data: { userId: userB.id, orgId: orgB.id, role: 'OWNER' } });

  tokenA = signAccessToken(userA);
  tokenB = signAccessToken(userB);

  const site = await prisma.solarSite.create({
    data: {
      name: 'Site A',
      location: 'Cairo, Egypt',
      capacityKw: 120,
      installationDate: new Date('2026-01-10T00:00:00.000Z'),
      userId: userA.id,
      orgId: orgA.id,
    },
  });
  siteAId = site.id;

  const panel = await prisma.solarPanel.create({
    data: {
      siteId: site.id,
      orgId: orgA.id,
      panelCode: 'A-STR01-MOD01',
      manufacturer: 'LONGi',
      modelNumber: 'LR5-540M',
    },
  });
  panelAId = panel.id;

  const inspection = await prisma.inspection.create({
    data: {
      panelId: panel.id,
      userId: userA.id,
      orgId: orgA.id,
      imagePath: '/uploads/test-a.png',
      originalFilename: 'test-a.png',
    },
  });
  inspectionAId = inspection.id;

  // The stored photo that the authenticated image route serves.
  fs.writeFileSync(path.join(UPLOAD_DIR, 'test-a.png'), PNG_BYTES);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('POST /auth/register', () => {
  it('ignores a requested role and creates the lowest-privileged account', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Mallory', email: 'mallory@test.local', password: 'Mallory-Pass-2026', role: 'ADMIN' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('VIEWER');
    expect(res.body.data.user.organization.role).toBe('OWNER');

    const me = await request(app).get('/api/v1/auth/me').set(auth(res.body.data.token));
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe('VIEWER');

    const stored = await prisma.user.findUnique({ where: { email: 'mallory@test.local' } });
    expect(stored?.role).toBe('VIEWER');
  });

  it('refuses a password shorter than 10 characters', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Short', email: 'short@test.local', password: 'abc123' });

    expect(res.status).toBe(400);
    const stored = await prisma.user.findUnique({ where: { email: 'short@test.local' } });
    expect(stored).toBeNull();
  });

  it('refuses the password that was published in this repository', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Legacy', email: 'legacy@test.local', password: 'solarmind2026!' });

    expect(res.status).toBe(400);
  });
});

describe('unauthenticated access', () => {
  it('refuses every list route with no token', async () => {
    const routes = [
      '/api/v1/inspections',
      '/api/v1/analytics/overview',
      '/api/v1/analytics/time-series',
      '/api/v1/sites',
      '/api/v1/panels',
    ];

    for (const route of routes) {
      const res = await request(app).get(route);
      expect(`${route} -> ${res.status}`).toBe(`${route} -> 401`);
      expect(res.body.success).toBe(false);
    }
  });

  it('refuses every per-record route with no token', async () => {
    const routes = [
      `/api/v1/inspections/${inspectionAId}`,
      `/api/v1/inspections/${inspectionAId}/image`,
      `/api/v1/sites/${siteAId}`,
      `/api/v1/panels/${panelAId}`,
      `/api/v1/reports/inspection/${inspectionAId}`,
    ];

    for (const route of routes) {
      const res = await request(app).get(route);
      expect(`${route} -> ${res.status}`).toBe(`${route} -> 401`);
    }
  });

  it('refuses an anonymous inspection upload and writes neither a record nor a file', async () => {
    const before = await prisma.inspection.count();
    const filesBefore = fs.readdirSync(UPLOAD_DIR).length;

    const res = await request(app)
      .post('/api/v1/inspections')
      .field('panelId', panelAId)
      .attach('image', PNG_BYTES, { filename: 'anon.png', contentType: 'image/png' });

    expect(res.status).toBe(401);
    expect(await prisma.inspection.count()).toBe(before);
    expect(fs.readdirSync(UPLOAD_DIR).length).toBe(filesBefore);
  });

  it('keeps the public showcase routes open', async () => {
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    expect((await request(app).get('/api/v1/models')).status).toBe(200);
  });
});

describe('cross-user access', () => {
  it("returns 404 for another user's site, panel, inspection and report", async () => {
    const routes = [
      `/api/v1/sites/${siteAId}`,
      `/api/v1/panels/${panelAId}`,
      `/api/v1/inspections/${inspectionAId}`,
      `/api/v1/reports/inspection/${inspectionAId}`,
      `/api/v1/inspections/${inspectionAId}/image`,
    ];

    for (const route of routes) {
      const res = await request(app).get(route).set(auth(tokenB));
      expect(`${route} -> ${res.status}`).toBe(`${route} -> 404`);
    }
  });

  it("hides another user's records from the list endpoints", async () => {
    const sites = await request(app).get('/api/v1/sites').set(auth(tokenB));
    expect(sites.status).toBe(200);
    expect(sites.body.data).toHaveLength(0);

    const panels = await request(app).get('/api/v1/panels').set(auth(tokenB));
    expect(panels.body.data).toHaveLength(0);

    const inspections = await request(app).get('/api/v1/inspections').set(auth(tokenB));
    expect(inspections.body.data.inspections).toHaveLength(0);

    const ownSites = await request(app).get('/api/v1/sites').set(auth(tokenA));
    expect(ownSites.body.data).toHaveLength(1);
  });

  it("refuses to update or delete another user's site", async () => {
    const put = await request(app)
      .put(`/api/v1/sites/${siteAId}`)
      .set(auth(tokenB))
      .send({ name: 'Hijacked' });
    expect(put.status).toBe(404);

    const del = await request(app).delete(`/api/v1/sites/${siteAId}`).set(auth(tokenB));
    expect(del.status).toBe(404);

    const still = await prisma.solarSite.findUnique({ where: { id: siteAId } });
    expect(still?.name).toBe('Site A');
  });

  it("refuses to update another user's panel", async () => {
    const put = await request(app)
      .put(`/api/v1/panels/${panelAId}`)
      .set(auth(tokenB))
      .send({ status: 'INACTIVE' });
    expect(put.status).toBe(404);

    const still = await prisma.solarPanel.findUnique({ where: { id: panelAId } });
    expect(still?.status).toBe('ACTIVE');
  });

  it("refuses to register a panel on another user's site", async () => {
    const res = await request(app)
      .post('/api/v1/panels')
      .set(auth(tokenB))
      .send({ siteId: siteAId, panelCode: 'B-STR01-MOD99', manufacturer: 'Jinko', modelNumber: 'Tiger' });

    expect(res.status).toBe(404);
    expect(await prisma.solarPanel.count({ where: { panelCode: 'B-STR01-MOD99' } })).toBe(0);
  });

  it("refuses to create an inspection on another user's panel", async () => {
    const before = await prisma.inspection.count();

    const res = await request(app)
      .post('/api/v1/inspections')
      .set(auth(tokenB))
      .field('panelId', panelAId)
      .attach('image', PNG_BYTES, { filename: 'b.png', contentType: 'image/png' });

    expect(res.status).toBe(404);
    expect(await prisma.inspection.count()).toBe(before);
  });
});

describe('the owner still has full access', () => {
  it('reads its own site, panel, inspection and report', async () => {
    for (const route of [
      `/api/v1/sites/${siteAId}`,
      `/api/v1/panels/${panelAId}`,
      `/api/v1/inspections/${inspectionAId}`,
      `/api/v1/reports/inspection/${inspectionAId}`,
    ]) {
      const res = await request(app).get(route).set(auth(tokenA));
      expect(`${route} -> ${res.status}`).toBe(`${route} -> 200`);
    }
  });

  it('serves its own stored image through the authenticated route', async () => {
    const res = await request(app).get(`/api/v1/inspections/${inspectionAId}/image`).set(auth(tokenA));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
  });

  it('records the caller as the owner of a new inspection', async () => {
    const res = await request(app)
      .post('/api/v1/inspections')
      .set(auth(tokenA))
      .field('panelId', panelAId)
      .field('modelName', 'resnet50')
      .attach('image', PNG_BYTES, { filename: 'own.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.data.inspection.userId).toBe(userA.id);

    const stored = await prisma.inspection.findUnique({ where: { id: res.body.data.inspection.id } });
    expect(stored?.userId).toBe(userA.id);
  });

  it('scopes the analytics overview to the caller', async () => {
    const mine = await request(app).get('/api/v1/analytics/overview').set(auth(tokenA));
    expect(mine.status).toBe(200);
    expect(mine.body.data.registeredSites).toBe(1);
    expect(mine.body.data.completedInspections).toBeGreaterThanOrEqual(1);

    const theirs = await request(app).get('/api/v1/analytics/overview').set(auth(tokenB));
    expect(theirs.body.data.registeredSites).toBe(0);
    expect(theirs.body.data.completedInspections).toBe(0);
    expect(theirs.body.data.recentInspections).toHaveLength(0);
  });
});

describe('token handling', () => {
  it('refuses an expired token', async () => {
    const expired = jwt.sign({ id: userA.id, email: userA.email, role: 'ENGINEER' }, JWT_SECRET, {
      expiresIn: '-1s',
    });
    const res = await request(app).get('/api/v1/sites').set(auth(expired));
    expect(res.status).toBe(401);
  });

  it('refuses a token signed with another key', async () => {
    const forged = jwt.sign(
      { id: userA.id, email: userA.email, role: 'ADMIN' },
      'some-other-key-0123456789abcdef'
    );
    const res = await request(app).get('/api/v1/sites').set(auth(forged));
    expect(res.status).toBe(401);
  });

  it('refuses a corrupted token', async () => {
    const res = await request(app).get('/api/v1/sites').set(auth(`${tokenA}tampered`));
    expect(res.status).toBe(401);
  });
});

describe('login protection', () => {
  it('answers an unknown email and a wrong password identically', async () => {
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@test.local', password: 'Wrong-Password-1' });
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'engineer.a@test.local', password: 'Wrong-Password-1' });

    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error).toBe(wrong.body.error);
  });

  it('locks an account out after ten failed attempts', async () => {
    const attempt = () =>
      request(app).post('/api/v1/auth/login').send({ email: 'engineer.b@test.local', password: 'nope-nope-1' });

    for (let i = 0; i < 10; i += 1) {
      const res = await attempt();
      expect(res.status).toBe(401);
    }

    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('lets the real password through when the account is under the limit', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'engineer.a@test.local', password: 'Test-Password-2026' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('engineer.a@test.local');
    expect(typeof res.body.data.token).toBe('string');
  });
});

describe('transport hardening', () => {
  it('does not serve the upload directory publicly', async () => {
    const res = await request(app).get('/uploads/test-a.png');
    expect(res.status).toBe(404);
  });

  it('sends security headers and hides the server banner', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('grants CORS to a configured origin and not to a stranger', async () => {
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const foreign = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
  });
});
