import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';
import { aiService } from './services/aiService';

/**
 * The commercial layer: invitations that cannot be guessed, plan limits that are enforced
 * on the server, a trial that really ends, and invoices that nobody can self-activate.
 *
 * Everything goes through HTTP, the same path the product uses.
 */

const app = createApp();

const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
  'hex'
);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const PASSWORD = 'SaaS-Pass-2026';

interface Company {
  token: string;
  userId: string;
  orgId: string;
  role: string;
}

const signUp = async (email: string, name: string, orgName: string): Promise<Company> => {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: PASSWORD, organizationName: orgName });
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token,
    userId: res.body.data.user.id,
    orgId: res.body.data.user.organization.id,
    role: res.body.data.user.organization.role,
  };
};

const tokenOf = (inviteUrl: string) => inviteUrl.split('/invite/')[1];

const invite = async (inviterToken: string, email: string, role: string) => {
  const res = await request(app)
    .post('/api/v1/org/members/invite')
    .set(auth(inviterToken))
    .send({ email, role });
  return res;
};

const accept = (token: string, name: string, password = PASSWORD) =>
  request(app).post(`/api/v1/auth/invitation/${token}/accept`).send({ name, password });

const createSite = (token: string, name: string) =>
  request(app)
    .post('/api/v1/sites')
    .set(auth(token))
    .send({ name, location: 'Riyadh', capacityKw: 250, installationDate: '2026-01-15T00:00:00.000Z' });

let companyA: Company;
let companyB: Company;

beforeAll(async () => {
  // The limiters live in the process: a previous file's registrations must not
  // count against this one.
  resetAllRateLimits();
  // The classifier is stubbed. Tests never reach the network, and since the API now refuses
  // an inspection when the AI service cannot answer, the suite would otherwise be testing
  // the outage instead of tenancy. What happens to the reading when the physics service is
  // down has its own suite (evidence.test.ts).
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

  await prisma.invoice.deleteMany();
  // Work orders reference sites, panels and inspections: they have to go first or the
  // delete below fails and the whole file never starts.
  await prisma.workOrderPhoto.deleteMany();
  await prisma.workOrderEvent.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.inspectionImage.deleteMany();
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

  companyA = await signUp('owner.a@saas.local', 'Owner A', 'Alpha O&M');
  companyB = await signUp('owner.b@saas.local', 'Owner B', 'Beta O&M');
});

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('a new company starts on a real trial', () => {
  it('gives the company a 14-day trial and the trial limits', async () => {
    const res = await request(app).get('/api/v1/billing').set(auth(companyA.token));
    expect(res.status).toBe(200);
    expect(res.body.data.subscription.plan).toBe('TRIAL');
    expect(res.body.data.subscription.status).toBe('TRIALING');
    expect(res.body.data.subscription.trialDaysLeft).toBeGreaterThan(0);
    expect(res.body.data.subscription.limits.sites).toBe(3);
    expect(res.body.data.subscription.usage.sites).toBe(0);
    expect(res.body.data.invoices).toHaveLength(0);
    expect(res.body.data.billing.method).toBe('Bank transfer');
  });

  it('shows one company only its own invoices and usage', async () => {
    const site = await createSite(companyA.token, 'Alpha One');
    expect(site.status).toBe(201);

    const a = await request(app).get('/api/v1/billing').set(auth(companyA.token));
    const b = await request(app).get('/api/v1/billing').set(auth(companyB.token));

    expect(a.body.data.subscription.usage.sites).toBe(1);
    expect(b.body.data.subscription.usage.sites).toBe(0);
    expect(a.body.data.subscription.plan).toBe(b.body.data.subscription.plan);
    expect(b.body.data.invoices).toHaveLength(0);
  });
});

describe('invitation links', () => {
  it('gives the invited person exactly the invited role and no more', async () => {
    const created = await invite(companyA.token, 'eng.a@saas.local', 'ENGINEER');
    expect(created.status).toBe(201);
    expect(created.body.data.inviteUrl).toContain('/invite/');

    const joined = await accept(tokenOf(created.body.data.inviteUrl), 'Engineer A');
    expect(joined.status).toBe(201);
    expect(joined.body.data.user.organization.id).toBe(companyA.orgId);
    expect(joined.body.data.user.organization.role).toBe('ENGINEER');

    // An engineer may not promote themselves, and may not invite anybody.
    const selfPromote = await request(app)
      .patch(`/api/v1/org/members/${joined.body.data.user.id}`)
      .set(auth(joined.body.data.token))
      .send({ role: 'ADMIN' });
    expect(selfPromote.status).toBe(403);

    const inviteAttempt = await invite(joined.body.data.token, 'sneaky@saas.local', 'ADMIN');
    expect(inviteAttempt.status).toBe(403);
  });

  it('is single use', async () => {
    const created = await invite(companyA.token, 'once@saas.local', 'TECHNICIAN');
    const token = tokenOf(created.body.data.inviteUrl);

    const first = await accept(token, 'First Time');
    expect(first.status).toBe(201);

    const second = await accept(token, 'Second Time');
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('INVITE_ALREADY_USED');
  });

  it('stops working when it expires', async () => {
    const created = await invite(companyA.token, 'late@saas.local', 'TECHNICIAN');
    const token = tokenOf(created.body.data.inviteUrl);

    await prisma.invitation.update({
      where: { id: created.body.data.invitation.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const res = await accept(token, 'Too Late');
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('INVITE_EXPIRED');
  });

  it('stops working when the company withdraws it', async () => {
    const created = await invite(companyA.token, 'withdrawn@saas.local', 'TECHNICIAN');
    const token = tokenOf(created.body.data.inviteUrl);

    const withdrawn = await request(app)
      .delete(`/api/v1/org/invitations/${created.body.data.invitation.id}`)
      .set(auth(companyA.token));
    expect(withdrawn.status).toBe(200);

    const res = await accept(token, 'Withdrawn Person');
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('INVITE_REVOKED');
  });

  it('refuses a token that was never issued', async () => {
    const res = await accept('not-a-real-token-000000000000', 'Nobody');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('INVITE_NOT_FOUND');
  });

  it('tells the invitee which company and role the link is for', async () => {
    const created = await invite(companyA.token, 'preview@saas.local', 'ADMIN');
    const preview = await request(app).get(
      `/api/v1/auth/invitation/${tokenOf(created.body.data.inviteUrl)}`
    );

    expect(preview.status).toBe(200);
    expect(preview.body.data.invitation.companyName).toBe('Alpha O&M');
    expect(preview.body.data.invitation.role).toBe('ADMIN');
    expect(preview.body.data.invitation.usable).toBe(true);
  });
});

describe('plan limits are enforced on the server', () => {
  it('refuses the site that would go past the trial limit, with a message a buyer can act on', async () => {
    // Company B is untouched: it has 0 sites and the trial allows 3.
    for (const name of ['B One', 'B Two', 'B Three']) {
      const created = await createSite(companyB.token, name);
      expect(created.status).toBe(201);
    }

    const refused = await createSite(companyB.token, 'B Four');
    expect(refused.status).toBe(402);
    expect(refused.body.code).toBe('LIMIT_REACHED');
    expect(refused.body.details.meter).toBe('sites');
    expect(refused.body.details.limit).toBe(3);
    expect(refused.body.details.upgradeTo).toBe('STARTER');
    expect(refused.body.error).toContain('Starter');
    expect(refused.body.error).toContain('Subscription');

    const billing = await request(app).get('/api/v1/billing').set(auth(companyB.token));
    expect(billing.body.data.subscription.usage.sites).toBe(3);
  });

  it('keeps what the company already has when a limit is hit', async () => {
    const sites = await request(app).get('/api/v1/sites').set(auth(companyB.token));
    expect(sites.status).toBe(200);
    expect(sites.body.data).toHaveLength(3);
  });
});

describe('a trial that ended', () => {
  beforeAll(async () => {
  // The limiters live in the process: a previous file's registrations must not
  // count against this one.
  resetAllRateLimits();
    await prisma.organization.update({
      where: { id: companyB.orgId },
      data: { trialEndsAt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
  });

  it('blocks the paid actions and says why', async () => {
    const site = await createSite(companyB.token, 'After Trial');
    expect(site.status).toBe(402);
    expect(site.body.code).toBe('TRIAL_EXPIRED');
    expect(site.body.error).toContain('Subscription');

    const invited = await invite(companyB.token, 'after@saas.local', 'TECHNICIAN');
    expect(invited.status).toBe(402);
    expect(invited.body.code).toBe('TRIAL_EXPIRED');
  });

  it('still lets the company read everything it recorded', async () => {
    const sites = await request(app).get('/api/v1/sites').set(auth(companyB.token));
    expect(sites.status).toBe(200);
    expect(sites.body.data).toHaveLength(3);

    const billing = await request(app).get('/api/v1/billing').set(auth(companyB.token));
    expect(billing.body.data.subscription.status).toBe('TRIAL_EXPIRED');
  });
});

describe('choosing a plan and paying by transfer', () => {
  it('lets only the owner ask for a plan', async () => {
    const created = await invite(companyA.token, 'admin.a@saas.local', 'ADMIN');
    expect(created.status).toBe(201);

    const joined = await accept(tokenOf(created.body.data.inviteUrl), 'Admin A');
    expect(joined.status).toBe(201);

    const res = await request(app)
      .post('/api/v1/billing/plan')
      .set(auth(joined.body.data.token))
      .send({ plan: 'STARTER' });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('OWNER');
  });

  it('issues an invoice instead of charging anything, then activation switches the plan on', async () => {
    const requested = await request(app)
      .post('/api/v1/billing/plan')
      .set(auth(companyB.token))
      .send({ plan: 'STARTER' });

    expect(requested.status).toBe(201);
    expect(requested.body.data.invoice.status).toBe('DUE');
    expect(requested.body.data.invoice.amount).toBe(29);
    expect(requested.body.data.activation.steps.length).toBe(3);

    // The plan is not active yet: the request only opens an invoice.
    const before = await request(app).get('/api/v1/billing').set(auth(companyB.token));
    expect(before.body.data.subscription.plan).toBe('TRIAL');
    expect(before.body.data.subscription.requestedPlan).toBe('STARTER');
    expect(before.body.data.invoices).toHaveLength(1);

    // Nobody can activate it without the operator key.
    const refused = await request(app)
      .post('/api/v1/billing/activate')
      .send({ invoiceId: requested.body.data.invoice.id });
    expect(refused.status).toBe(403);

    const activated = await request(app)
      .post('/api/v1/billing/activate')
      .set('x-admin-key', 'test-admin-key')
      .send({ invoiceId: requested.body.data.invoice.id });
    expect(activated.status).toBe(200);
    expect(activated.body.data.invoice.status).toBe('PAID');

    const after = await request(app).get('/api/v1/billing').set(auth(companyB.token));
    expect(after.body.data.subscription.plan).toBe('STARTER');
    expect(after.body.data.subscription.status).toBe('ACTIVE');
    expect(after.body.data.subscription.limits.sites).toBe(10);
    expect(after.body.data.subscription.trialDaysLeft).toBeNull();

    // And the limit that was blocking now lets the fourth site through.
    const fourth = await createSite(companyB.token, 'B Four');
    expect(fourth.status).toBe(201);
  });

  it('refuses the trial as a plan and refuses a second invoice for the same period', async () => {
    const trial = await request(app)
      .post('/api/v1/billing/plan')
      .set(auth(companyB.token))
      .send({ plan: 'TRIAL' });
    expect(trial.status).toBe(400);

    const first = await request(app).post('/api/v1/billing/invoices').set(auth(companyB.token));
    const second = await request(app).post('/api/v1/billing/invoices').set(auth(companyB.token));
    expect(first.status).toBe(201);
    expect(second.body.data.invoice.id).toBe(first.body.data.invoice.id);
  });
});

describe('first-run onboarding', () => {
  it('walks a new company from an empty dashboard to its first inspection', async () => {
    const companyC = await signUp('owner.c@saas.local', 'Owner C', 'Gamma Solar');

    const start = await request(app).get('/api/v1/org/onboarding').set(auth(companyC.token));
    expect(start.status).toBe(200);
    expect(start.body.data.completed).toBe(false);
    expect(start.body.data.nextStep).toBe('site');

    const site = await createSite(companyC.token, 'Gamma One');
    expect(site.status).toBe(201);

    const panel = await request(app)
      .post('/api/v1/panels')
      .set(auth(companyC.token))
      .send({
        siteId: site.body.data.id,
        panelCode: 'GAM-01-MOD-01',
        manufacturer: 'Jinko',
        modelNumber: 'Tiger Neo',
      });
    expect(panel.status).toBe(201);

    const inspection = await request(app)
      .post('/api/v1/inspections')
      .set(auth(companyC.token))
      .field('panelId', panel.body.data.id)
      .attach('image', PNG_BYTES, { filename: 'gamma.png', contentType: 'image/png' });
    expect(inspection.status).toBe(201);

    const done = await request(app).get('/api/v1/org/onboarding').set(auth(companyC.token));
    expect(done.body.data.completed).toBe(true);
    expect(done.body.data.nextStep).toBeNull();
  });
});
