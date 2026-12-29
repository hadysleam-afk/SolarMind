import request from 'supertest';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * Multi-tenant behaviour: companies, members, roles, and the wall between companies.
 *
 * Everything here goes through the HTTP API the way a real client does, including
 * registration, so the tests cover the same path the product uses.
 */

const app = createApp();

const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
  'hex'
);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const register = (email: string, name: string, organizationName?: string) =>
  request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Tenant-Pass-2026', organizationName });

interface SignedUp {
  token: string;
  userId: string;
  orgId: string;
  role: string;
}

let ownerA: SignedUp;
let ownerB: SignedUp;

const signUp = async (email: string, name: string, orgName?: string): Promise<SignedUp> => {
  const res = await register(email, name, orgName);
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token as string,
    userId: res.body.data.user.id as string,
    orgId: res.body.data.user.organization.id as string,
    role: res.body.data.user.organization.role as string,
  };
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

  ownerA = await signUp('owner.a@tenancy.local', 'Owner A', 'Alpha Solar');
  ownerB = await signUp('owner.b@tenancy.local', 'Owner B', 'Beta Solar');
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('registration creates a company', () => {
  it('gives the first account of a company the OWNER role', async () => {
    expect(ownerA.role).toBe('OWNER');
    expect(ownerA.orgId).not.toBe(ownerB.orgId);

    const org = await request(app).get('/api/v1/org').set(auth(ownerA.token));
    expect(org.status).toBe(200);
    expect(org.body.data.organization.name).toBe('Alpha Solar');
    expect(org.body.data.role).toBe('OWNER');
    expect(org.body.data.members).toHaveLength(1);
  });

  it('names the company after the person when none was given', async () => {
    const res = await register('solo@tenancy.local', 'Solo Person');
    expect(res.status).toBe(201);
    expect(res.body.data.user.organization.name).toBe("Solo Person's organization");
    expect(res.body.data.user.organization.role).toBe('OWNER');
  });
});

describe('invitations', () => {
  it('puts an invited person into the company that invited them, with the invited role', async () => {
    const invite = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(ownerA.token))
      .send({ email: 'engineer.a@tenancy.local', role: 'ENGINEER' });

    expect(invite.status).toBe(201);
    expect(invite.body.data.invitation.role).toBe('ENGINEER');

    const joined = await signUp('engineer.a@tenancy.local', 'Engineer A');
    expect(joined.orgId).toBe(ownerA.orgId);
    expect(joined.role).toBe('ENGINEER');

    const org = await request(app).get('/api/v1/org').set(auth(ownerA.token));
    expect(org.body.data.members).toHaveLength(2);
    expect(org.body.data.invitations).toHaveLength(0);
  });

  it('refuses to invite somebody who already has a company', async () => {
    const res = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(ownerA.token))
      .send({ email: 'owner.b@tenancy.local', role: 'ENGINEER' });

    expect(res.status).toBe(409);
  });
});

describe('the wall between companies', () => {
  let siteId: string;
  let panelId: string;
  let inspectionId: string;

  beforeAll(async () => {
    const site = await request(app)
      .post('/api/v1/sites')
      .set(auth(ownerA.token))
      .send({
        name: 'Alpha Roof',
        location: 'Cairo, Egypt',
        capacityKw: 40,
        installationDate: '2026-02-01T00:00:00.000Z',
      });
    expect(site.status).toBe(201);
    siteId = site.body.data.id;

    const panel = await request(app)
      .post('/api/v1/panels')
      .set(auth(ownerA.token))
      .send({
        siteId,
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { resetAllRateLimits } from './middleware/rateLimit';

/**
 * Multi-tenant behaviour: companies, members, roles, and the wall between companies.
 *
 * Everything here goes through the HTTP API the way a real client does, including
 * registration, so the tests cover the same path the product uses.
 */

const app = createApp();

const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
  'hex'
);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const register = (email: string, name: string, organizationName?: string) =>
  request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'Tenant-Pass-2026', organizationName });

interface SignedUp {
  token: string;
  userId: string;
  orgId: string;
  role: string;
}

let ownerA: SignedUp;
let ownerB: SignedUp;

/** The token at the end of an invite link. */
const inviteTokenOf = (inviteUrl: string): string => inviteUrl.split('/invite/')[1];

/**
 * Invite somebody and accept the invitation the way a real invitee does: open the link
 * that the inviter was given, choose a password, and land in the company.
 */
const inviteAndJoin = async (
  inviterToken: string,
  email: string,
  role: 'ADMIN' | 'ENGINEER' | 'TECHNICIAN',
  name: string
): Promise<SignedUp> => {
  const invite = await request(app)
    .post('/api/v1/org/members/invite')
    .set(auth(inviterToken))
    .send({ email, role });

  expect(invite.status).toBe(201);
  expect(invite.body.data.inviteUrl).toBeTruthy();

  const accepted = await request(app)
    .post(`/api/v1/auth/invitation/${inviteTokenOf(invite.body.data.inviteUrl)}/accept`)
    .send({ name, password: 'Tenant-Pass-2026' });

  expect(accepted.status).toBe(201);

  return {
    token: accepted.body.data.token as string,
    userId: accepted.body.data.user.id as string,
    orgId: accepted.body.data.user.organization.id as string,
    role: accepted.body.data.user.organization.role as string,
  };
};

const signUp = async (email: string, name: string, orgName?: string): Promise<SignedUp> => {
  const res = await register(email, name, orgName);
  expect(res.status).toBe(201);
  return {
    token: res.body.data.token as string,
    userId: res.body.data.user.id as string,
    orgId: res.body.data.user.organization.id as string,
    role: res.body.data.user.organization.role as string,
  };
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

  ownerA = await signUp('owner.a@tenancy.local', 'Owner A', 'Alpha Solar');
  ownerB = await signUp('owner.b@tenancy.local', 'Owner B', 'Beta Solar');
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  resetAllRateLimits();
});

describe('registration creates a company', () => {
  it('gives the first account of a company the OWNER role', async () => {
    expect(ownerA.role).toBe('OWNER');
    expect(ownerA.orgId).not.toBe(ownerB.orgId);

    const org = await request(app).get('/api/v1/org').set(auth(ownerA.token));
    expect(org.status).toBe(200);
    expect(org.body.data.organization.name).toBe('Alpha Solar');
    expect(org.body.data.role).toBe('OWNER');
    expect(org.body.data.members).toHaveLength(1);
  });

  it('names the company after the person when none was given', async () => {
    const res = await register('solo@tenancy.local', 'Solo Person');
    expect(res.status).toBe(201);
    expect(res.body.data.user.organization.name).toBe("Solo Person's organization");
    expect(res.body.data.user.organization.role).toBe('OWNER');
  });
});

describe('invitations', () => {
  it('puts an invited person into the company that invited them, with the invited role', async () => {
    const invite = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(ownerA.token))
      .send({ email: 'engineer.a@tenancy.local', role: 'ENGINEER' });

    expect(invite.status).toBe(201);
    expect(invite.body.data.invitation.role).toBe('ENGINEER');
    expect(invite.body.data.inviteUrl).toContain('/invite/');

    const joined = await inviteAndJoin(ownerA.token, 'engineer.a@tenancy.local', 'ENGINEER', 'Engineer A');
    expect(joined.orgId).toBe(ownerA.orgId);
    expect(joined.role).toBe('ENGINEER');

    const org = await request(app).get('/api/v1/org').set(auth(ownerA.token));
    expect(org.body.data.members).toHaveLength(2);
    expect(org.body.data.invitations).toHaveLength(0);
  });

  it('does not let a registration claim a seat by knowing the email address', async () => {
    // An invitation exists for this address, but nobody holds the link.
    const invite = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(ownerA.token))
      .send({ email: 'not.yet@tenancy.local', role: 'ADMIN' });
    expect(invite.status).toBe(201);

    const squatter = await signUp('not.yet@tenancy.local', 'Somebody Else');
    expect(squatter.orgId).not.toBe(ownerA.orgId);
    expect(squatter.role).toBe('OWNER');

    const org = await request(app).get('/api/v1/org').set(auth(ownerA.token));
    expect(org.body.data.members.map((m: { email: string }) => m.email)).not.toContain(
      'not.yet@tenancy.local'
    );

    // The seat the invitation was holding is given back.
    const withdraw = await request(app)
      .delete(`/api/v1/org/invitations/${invite.body.data.invitation.id}`)
      .set(auth(ownerA.token));
    expect(withdraw.status).toBe(200);
  });

  it('refuses to invite somebody who already has a company', async () => {
    const res = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(ownerA.token))
      .send({ email: 'owner.b@tenancy.local', role: 'ENGINEER' });

    expect(res.status).toBe(409);
  });
});

describe('the wall between companies', () => {
  let siteId: string;
  let panelId: string;
  let inspectionId: string;

  beforeAll(async () => {
    const site = await request(app)
      .post('/api/v1/sites')
      .set(auth(ownerA.token))
      .send({
        name: 'Alpha Roof',
        location: 'Cairo, Egypt',
        capacityKw: 40,
        installationDate: '2026-02-01T00:00:00.000Z',
      });
    expect(site.status).toBe(201);
    siteId = site.body.data.id;

    const panel = await request(app)
      .post('/api/v1/panels')
      .set(auth(ownerA.token))
      .send({
        siteId,
        panelCode: 'ALPHA-01',
        manufacturer: 'LONGi',
        modelNumber: 'LR5-540M',
      });
    expect(panel.status).toBe(201);
    panelId = panel.body.data.id;

    const inspection = await request(app)
      .post('/api/v1/inspections')
      .set(auth(ownerA.token))
      .field('panelId', panelId)
      .attach('image', PNG_BYTES, { filename: 'alpha.png', contentType: 'image/png' });
    expect(inspection.status).toBe(201);
    inspectionId = inspection.body.data.inspection.id;
  });

  it('keeps another company out of every record, answering 404', async () => {
    const routes = [
      `/api/v1/sites/${siteId}`,
      `/api/v1/panels/${panelId}`,
      `/api/v1/inspections/${inspectionId}`,
      `/api/v1/inspections/${inspectionId}/image`,
      `/api/v1/reports/inspection/${inspectionId}`,
    ];

    for (const route of routes) {
      const res = await request(app).get(route).set(auth(ownerB.token));
      expect(`${route} -> ${res.status}`).toBe(`${route} -> 404`);
    }
  });

  it('keeps another company out of the list endpoints', async () => {
    const sites = await request(app).get('/api/v1/sites').set(auth(ownerB.token));
    expect(sites.body.data).toHaveLength(0);

    const panels = await request(app).get('/api/v1/panels').set(auth(ownerB.token));
    expect(panels.body.data).toHaveLength(0);

    const inspections = await request(app).get('/api/v1/inspections').set(auth(ownerB.token));
    expect(inspections.body.data.inspections).toHaveLength(0);

    const analytics = await request(app).get('/api/v1/analytics/overview').set(auth(ownerB.token));
    expect(analytics.body.data.registeredSites).toBe(0);
    expect(analytics.body.data.completedInspections).toBe(0);
  });

  it('keeps another company from changing or deleting anything', async () => {
    const putSite = await request(app)
      .put(`/api/v1/sites/${siteId}`)
      .set(auth(ownerB.token))
      .send({ name: 'Stolen' });
    expect(putSite.status).toBe(404);

    const deleteSite = await request(app).delete(`/api/v1/sites/${siteId}`).set(auth(ownerB.token));
    expect(deleteSite.status).toBe(404);

    const putPanel = await request(app)
      .put(`/api/v1/panels/${panelId}`)
      .set(auth(ownerB.token))
      .send({ status: 'INACTIVE' });
    expect(putPanel.status).toBe(404);

    const still = await prisma.solarSite.findUnique({ where: { id: siteId } });
    expect(still?.name).toBe('Alpha Roof');
  });

  it('keeps another company from adding records to a site it does not own', async () => {
    const panel = await request(app)
      .post('/api/v1/panels')
      .set(auth(ownerB.token))
      .send({ siteId, panelCode: 'BETA-01', manufacturer: 'Jinko', modelNumber: 'Tiger' });
    expect(panel.status).toBe(404);

    const inspection = await request(app)
      .post('/api/v1/inspections')
      .set(auth(ownerB.token))
      .field('panelId', panelId)
      .attach('image', PNG_BYTES, { filename: 'beta.png', contentType: 'image/png' });
    expect(inspection.status).toBe(404);
  });

  it('lets the owning company read everything it owns', async () => {
    const site = await request(app).get(`/api/v1/sites/${siteId}`).set(auth(ownerA.token));
    expect(site.status).toBe(200);

    const report = await request(app)
      .get(`/api/v1/reports/inspection/${inspectionId}`)
      .set(auth(ownerA.token));
    expect(report.status).toBe(200);
  });
});

describe('roles inside a company', () => {
  let technician: SignedUp;
  let engineer: SignedUp;

  beforeAll(async () => {
    technician = await inviteAndJoin(ownerA.token, 'tech.a@tenancy.local', 'TECHNICIAN', 'Technician A');
    engineer = await inviteAndJoin(ownerA.token, 'eng.a2@tenancy.local', 'ENGINEER', 'Engineer A2');
  });

  it('lets a technician run inspections but not create sites or panels', async () => {
    const site = await request(app)
      .post('/api/v1/sites')
      .set(auth(technician.token))
      .send({
        name: 'Tech Site',
        location: 'Giza',
        capacityKw: 10,
        installationDate: '2026-03-01T00:00:00.000Z',
      });
    expect(site.status).toBe(403);

    const panels = await request(app).get('/api/v1/panels').set(auth(technician.token));
    expect(panels.status).toBe(200);

    const panelId = panels.body.data[0]?.id;
    expect(panelId).toBeTruthy();

    const inspection = await request(app)
      .post('/api/v1/inspections')
      .set(auth(technician.token))
      .field('panelId', panelId)
      .attach('image', PNG_BYTES, { filename: 'tech.png', contentType: 'image/png' });
    expect(inspection.status).toBe(201);
    expect(inspection.body.data.inspection.userId).toBe(technician.userId);
  });

  it('lets an engineer create sites but not manage the team', async () => {
    const site = await request(app)
      .post('/api/v1/sites')
      .set(auth(engineer.token))
      .send({
        name: 'Engineer Site',
        location: 'Alexandria',
        capacityKw: 25,
        installationDate: '2026-04-01T00:00:00.000Z',
      });
    expect(site.status).toBe(201);

    const invite = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(engineer.token))
      .send({ email: 'someone@tenancy.local', role: 'TECHNICIAN' });
    expect(invite.status).toBe(403);

    const change = await request(app)
      .patch(`/api/v1/org/members/${technician.userId}`)
      .set(auth(engineer.token))
      .send({ role: 'ENGINEER' });
    expect(change.status).toBe(403);
  });

  it('lets the owner change a role, and never touches the owner', async () => {
    const promote = await request(app)
      .patch(`/api/v1/org/members/${technician.userId}`)
      .set(auth(ownerA.token))
      .send({ role: 'ENGINEER' });
    expect(promote.status).toBe(200);
    expect(promote.body.data.member.role).toBe('ENGINEER');

    const demoteOwner = await request(app)
      .patch(`/api/v1/org/members/${ownerA.userId}`)
      .set(auth(ownerA.token))
      .send({ role: 'TECHNICIAN' });
    expect(demoteOwner.status).toBe(403);

    const removeOwner = await request(app)
      .delete(`/api/v1/org/members/${ownerA.userId}`)
      .set(auth(ownerA.token));
    expect(removeOwner.status).toBe(403);
  });

  it('keeps an admin from creating or removing another admin', async () => {
    // The owner promotes the engineer to admin.
    const promote = await request(app)
      .patch(`/api/v1/org/members/${engineer.userId}`)
      .set(auth(ownerA.token))
      .send({ role: 'ADMIN' });
    expect(promote.status).toBe(200);

    // That admin may invite an engineer...
    const invite = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(engineer.token))
      .send({ email: 'helper@tenancy.local', role: 'ENGINEER' });
    expect(invite.status).toBe(201);

    // ...but may not create another admin.
    const inviteAdmin = await request(app)
      .post('/api/v1/org/members/invite')
      .set(auth(engineer.token))
      .send({ email: 'second.admin@tenancy.local', role: 'ADMIN' });
    expect(inviteAdmin.status).toBe(403);
  });

  it('removes a member, whose session then has no company to work in', async () => {
    const remove = await request(app)
      .delete(`/api/v1/org/members/${technician.userId}`)
      .set(auth(ownerA.token));
    expect(remove.status).toBe(200);

    const org = await request(app).get('/api/v1/org').set(auth(technician.token));
    expect(org.status).toBe(403);

    const sites = await request(app).get('/api/v1/sites').set(auth(technician.token));
    expect(sites.status).toBe(403);

    const members = await prisma.membership.findMany({ where: { orgId: ownerA.orgId } });
    expect(members.map(m => m.userId)).not.toContain(technician.userId);
  });
});
