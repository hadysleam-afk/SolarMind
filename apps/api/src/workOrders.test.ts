import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';

/**
 * Work orders end to end: opening a job from an inspection, the lifecycle with the
 * rules enforced on the server, the history it leaves behind, the filters, and the
 * promise that another company sees none of it.
 */

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface Account {
  token: string;
  userId: string;
  orgId: string;
  role: string;
}

const signUp = async (email: string, name: string, organizationName?: string): Promise<Account> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Work-Order-2026', organizationName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token,
    userId: res.body.data.user.id,
    orgId: res.body.data.user.organization.id,
    role: res.body.data.user.organization.role,
  };
};

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000);

let owner: Account;
let engineer: Account;
let technician: Account;
let outsider: Account;
let siteId: string;
let panelId: string;
let inspectionId: string;
let inspectionLoss: number;

beforeAll(async () => {
  await prisma.workOrderPhoto.deleteMany();
  await prisma.workOrderEvent.deleteMany();
  await prisma.workOrder.deleteMany();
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

  owner = await signUp('wo.owner@test.local', 'Work Owner', 'Work Orders Co');
  outsider = await signUp('wo.outsider@test.local', 'Outside Owner', 'Other Roofs Co');

  await request(app).post('/api/v1/org/members/invite').set(auth(owner.token)).send({ email: 'wo.engineer@test.local', role: 'ENGINEER' });
  engineer = await signUp('wo.engineer@test.local', 'Work Engineer');
  await request(app).post('/api/v1/org/members/invite').set(auth(owner.token)).send({ email: 'wo.tech@test.local', role: 'TECHNICIAN' });
  technician = await signUp('wo.tech@test.local', 'Work Technician');

  const site = await request(app)
    .post('/api/v1/sites')
    .set(auth(owner.token))
    .send({ name: 'Work Roof', location: 'Cairo', capacityKw: 40, installationDate: '2026-01-01T00:00:00.000Z' });
  expect(site.status).toBe(201);
  siteId = site.body.data.id;

  await request(app)
    .put(`/api/v1/decisions/cleaning?siteId=${siteId}`)
    .set(auth(owner.token))
    .send({ currency: 'EGP', pricePerKwh: 0.2, cleaningCostPerVisit: 100 });

  const panel = await request(app)
    .post('/api/v1/panels')
    .set(auth(owner.token))
    .send({ siteId, panelCode: 'WO-MOD-01', manufacturer: 'Jinko', modelNumber: 'Tiger 400', ratedPowerWatts: 400 });
  expect(panel.status).toBe(201);
  panelId = panel.body.data.id;

  const inspection = await request(app)
    .post('/api/v1/inspections')
    .set(auth(owner.token))
    .field('panelId', panelId)
    .attach('image', Buffer.from('89504e470d0a1a0a', 'hex'), { filename: 'wo.png', contentType: 'image/png' });
  expect(inspection.status).toBe(201);
  inspectionId = inspection.body.data.inspection.id;

  await prisma.inspection.update({ where: { id: inspectionId }, data: { status: 'FLAGGED', inspectionDate: daysAgo(10) } });
  await prisma.prediction.update({ where: { inspectionId }, data: { predictedClass: 'Electrical-Damage', classIndex: 4 } });

  // 0.35 × 0.4 kW × 4.5 sun-hours × 0.2 per kWh = 0.126 a day, 10 days open = 1.26
  inspectionLoss = 1.26;
});

describe('opening a job from an inspection', () => {
  it('carries the site, the module, the defect and the expected loss from the priority calculation', async () => {
    const res = await request(app)
      .post('/api/v1/work-orders')
      .set(auth(owner.token))
      .send({ inspectionId, assigneeId: engineer.userId, dueDate: new Date(Date.now() + 3 * 86400000).toISOString() });

    expect(res.status).toBe(201);
    const wo = res.body.data.workOrder;
    expect(wo.status).toBe('ASSIGNED');
    expect(wo.title).toBe('Electrical-Damage on WO-MOD-01');
    expect(wo.site.id).toBe(siteId);
    expect(wo.panel.panelCode).toBe('WO-MOD-01');
    expect(wo.predictedClass).toBe('Electrical-Damage');
    expect(wo.priorityBand).toBe('HIGH');
    expect(wo.priorityScore).toBeCloseTo(inspectionLoss, 6);
    expect(wo.currency).toBe('EGP');
    expect(wo.assignee.id).toBe(engineer.userId);
    expect(wo.isOverdue).toBe(false);

    const detail = await request(app).get(`/api/v1/work-orders/${wo.id}`).set(auth(owner.token));
    expect(detail.body.data.workOrder.events.map((e: any) => e.kind)).toEqual(['CREATED', 'ASSIGNED']);
  });

  it('refuses a person from another company as the assignee', async () => {
    const res = await request(app)
      .post('/api/v1/work-orders')
      .set(auth(owner.token))
      .send({ inspectionId, assigneeId: outsider.userId });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('not a member of your company');
  });

  it('refuses a technician opening a job', async () => {
    const res = await request(app).post('/api/v1/work-orders').set(auth(technician.token)).send({ inspectionId });
    expect(res.status).toBe(403);
  });
});

describe('the lifecycle and its rules', () => {
  let id: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/work-orders')
      .set(auth(owner.token))
      .send({ inspectionId, assigneeId: engineer.userId });
    id = res.body.data.workOrder.id;
  });

  it('refuses skipping straight to done', async () => {
    const res = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(owner.token)).send({ status: 'DONE' });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('cannot go straight to');
  });

  it('refuses a different engineer moving somebody else\'s job', async () => {
    await request(app).post('/api/v1/org/members/invite').set(auth(owner.token)).send({ email: 'wo.engineer2@test.local', role: 'ENGINEER' });
    const second = await signUp('wo.engineer2@test.local', 'Second Engineer');
    const res = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(second.token)).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Only the person assigned');
  });

  it('walks the job from assigned to verified, recording who did what', async () => {
    const start = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(engineer.token)).send({ status: 'IN_PROGRESS' });
    expect(start.status).toBe(200);
    expect(start.body.data.workOrder.status).toBe('IN_PROGRESS');

    const note = await request(app).post(`/api/v1/work-orders/${id}/notes`).set(auth(engineer.token)).send({ message: 'Replaced the bypass diode on string 2' });
    expect(note.status).toBe(201);

    const cost = await request(app)
      .patch(`/api/v1/work-orders/${id}`)
      .set(auth(engineer.token))
      .send({ costAmount: 450, costCurrency: 'EGP', partsUsed: '1x bypass diode' });
    expect(cost.status).toBe(200);
    expect(cost.body.data.workOrder.costAmount).toBe(450);

    const done = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(engineer.token)).send({ status: 'DONE' });
    expect(done.status).toBe(200);
    expect(done.body.data.workOrder.completedAt).not.toBeNull();

    const engineerVerify = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(engineer.token)).send({ status: 'VERIFIED' });
    expect(engineerVerify.status).toBe(409);

    const verified = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(owner.token)).send({ status: 'VERIFIED' });
    expect(verified.status).toBe(200);
    expect(verified.body.data.workOrder.verifiedAt).not.toBeNull();

    const detail = await request(app).get(`/api/v1/work-orders/${id}`).set(auth(owner.token));
    const events = detail.body.data.workOrder.events;
    expect(events.map((e: any) => e.kind)).toEqual(['CREATED', 'ASSIGNED', 'STATUS_CHANGED', 'NOTE', 'COST_UPDATED', 'STATUS_CHANGED', 'STATUS_CHANGED']);
    expect(events[2].toStatus).toBe('IN_PROGRESS');
    expect(events[3].message).toContain('bypass diode');
    expect(events[6].actor.name).toBe('Work Owner');
  });

  it('refuses to reopen a verified job', async () => {
    const res = await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(owner.token)).send({ status: 'CANCELED' });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('verified job cannot change status');
  });

  it('refuses an engineer editing the assignee', async () => {
    const res = await request(app).patch(`/api/v1/work-orders/${id}`).set(auth(engineer.token)).send({ assigneeId: technician.userId });
    expect(res.status).toBe(403);
  });
});

describe('the board', () => {
  it('filters by status, assignee and lateness, and counts what is open and late', async () => {
    const overdue = await request(app)
      .post('/api/v1/work-orders')
      .set(auth(owner.token))
      .send({ inspectionId, title: 'Late job on WO-MOD-01', assigneeId: technician.userId, dueDate: daysAgo(2).toISOString() });
    expect(overdue.status).toBe(201);
    expect(overdue.body.data.workOrder.isOverdue).toBe(true);

    const open = await request(app).get('/api/v1/work-orders?openOnly=true').set(auth(owner.token));
    expect(open.status).toBe(200);
    expect(open.body.data.workOrders.every((w: any) => ['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(w.status))).toBe(true);

    const late = await request(app).get('/api/v1/work-orders?overdue=true').set(auth(owner.token));
    expect(late.body.data.workOrders.map((w: any) => w.title)).toEqual(['Late job on WO-MOD-01']);

    const mine = await request(app).get(`/api/v1/work-orders?assigneeId=${technician.userId}`).set(auth(owner.token));
    expect(mine.body.data.workOrders).toHaveLength(1);

    const summary = await request(app).get('/api/v1/work-orders/summary').set(auth(owner.token));
    expect(summary.status).toBe(200);
    expect(summary.body.data.open).toBeGreaterThanOrEqual(2);
    expect(summary.body.data.overdue).toBeGreaterThanOrEqual(1);
    expect(summary.body.data.byStatus.VERIFIED).toBe(1);

    const bad = await request(app).get('/api/v1/work-orders?status=NOT_A_STATUS').set(auth(owner.token));
    expect(bad.status).toBe(400);
  });
});

describe('another company', () => {
  it('sees none of it and cannot touch it', async () => {
    const list = await request(app).get('/api/v1/work-orders').set(auth(outsider.token));
    expect(list.status).toBe(200);
    expect(list.body.data.workOrders).toHaveLength(0);

    const own = await request(app).post('/api/v1/work-orders').set(auth(owner.token)).send({ inspectionId });
    const id = own.body.data.workOrder.id;

    expect((await request(app).get(`/api/v1/work-orders/${id}`).set(auth(outsider.token))).status).toBe(404);
    expect((await request(app).patch(`/api/v1/work-orders/${id}`).set(auth(outsider.token)).send({ title: 'Hijacked' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/work-orders/${id}/transition`).set(auth(outsider.token)).send({ status: 'CANCELED' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/work-orders/${id}/notes`).set(auth(outsider.token)).send({ message: 'hi' })).status).toBe(404);
    expect((await request(app).get('/api/v1/work-orders/summary').set(auth(outsider.token))).body.data.open).toBe(0);
  });
});
