import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';

const router = Router();

const inviteSchema = z.object({
  email: z.string().email('Invalid email address'),
  role: z.enum(['ADMIN', 'ENGINEER', 'TECHNICIAN']).default('TECHNICIAN'),
});

const roleSchema = z.object({
  role: z.enum(['ADMIN', 'ENGINEER', 'TECHNICIAN']),
});

const orgSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters').max(120),
});

const memberList = async (orgId: string) => {
  const memberships = await prisma.membership.findMany({
    where: { orgId },
    include: { user: { select: { id: true, name: true, email: true, createdAt: true } } },
    orderBy: [{ createdAt: 'asc' }],
  });

  return memberships.map(m => ({
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    joinedAt: m.createdAt,
  }));
};

// GET /api/v1/org - the organization, the caller's role in it, and the team
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const [members, invitations] = await Promise.all([
      memberList(req.org!.id),
      prisma.invitation.findMany({
        where: { orgId: req.org!.id, acceptedAt: null },
        select: { id: true, email: true, role: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        organization: { id: req.org!.id, name: req.org!.name },
        role: req.org!.role,
        members,
        invitations,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/org - rename the organization (owner only)
router.patch(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = orgSchema.parse(req.body);
      const organization = await prisma.organization.update({
        where: { id: req.org!.id },
        data: { name: data.name },
      });

      return res.json({
        success: true,
        data: { organization: { id: organization.id, name: organization.name } },
      });
    } catch (err) {
      next(err);
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { enforceLimit } from '../middleware/limits';
import { ApiError } from '../lib/errors';
import { readSubscription } from '../lib/subscription';
import {
  INVITE_TTL_DAYS,
  createInviteToken,
  hashInviteToken,
  inviteExpiry,
  inviteUrlFor,
  invitationState,
} from '../lib/invitations';

const router = Router();

const inviteSchema = z.object({
  email: z.string().email('Invalid email address'),
  role: z.enum(['ADMIN', 'ENGINEER', 'TECHNICIAN']).default('TECHNICIAN'),
});

const roleSchema = z.object({
  role: z.enum(['ADMIN', 'ENGINEER', 'TECHNICIAN']),
});

const orgSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters').max(120),
});

/**
 * Only the owner may grant ADMIN. Checked before the seat limit so the answer is the
 * permission rule, not the plan, when both would apply.
 */
const ownerOnlyGrantsAdmin = (req: OrgRequest, res: Response, next: NextFunction) => {
  if (req.body?.role === 'ADMIN' && req.org?.role !== 'OWNER') {
    return next(
      new ApiError(403, 'Only the company owner can add another administrator.', 'ROLE_NOT_ALLOWED')
    );
  }
  return next();
};

const memberList = async (orgId: string) => {
  const memberships = await prisma.membership.findMany({
    where: { orgId },
    include: { user: { select: { id: true, name: true, email: true, createdAt: true } } },
    orderBy: [{ createdAt: 'asc' }],
  });

  return memberships.map(m => ({
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    joinedAt: m.createdAt,
  }));
};

const invitationList = async (orgId: string) => {
  const invitations = await prisma.invitation.findMany({
    where: { orgId, acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return invitations.map(invitation => ({
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    state: invitationState(invitation),
    createdAt: invitation.createdAt.toISOString(),
    expiresAt: invitation.expiresAt ? invitation.expiresAt.toISOString() : null,
    acceptedAt: invitation.acceptedAt ? invitation.acceptedAt.toISOString() : null,
  }));
};

// GET /api/v1/org - the company, the caller's role in it, the team and open invitations
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const [members, invitations, subscription] = await Promise.all([
      memberList(req.org!.id),
      invitationList(req.org!.id),
      readSubscription(req.org!.id),
    ]);

    return res.json({
      success: true,
      data: {
        organization: { id: req.org!.id, name: req.org!.name },
        role: req.org!.role,
        members,
        invitations,
        subscription: {
          plan: subscription.plan,
          planName: subscription.planName,
          status: subscription.status,
          trialDaysLeft: subscription.trialDaysLeft,
          limits: subscription.limits,
          usage: subscription.usage,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/org - rename the organization (owner only)
router.patch(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = orgSchema.parse(req.body);
      const organization = await prisma.organization.update({
        where: { id: req.org!.id },
        data: { name: data.name },
      });

      return res.json({
        success: true,
        data: { organization: { id: organization.id, name: organization.name } },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/org/onboarding - what a new company has done, and what to do next
router.get('/onboarding', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const [sites, panels, inspections] = await Promise.all([
      prisma.solarSite.count({ where: { orgId } }),
      prisma.solarPanel.count({ where: { orgId } }),
      prisma.inspection.count({ where: { orgId } }),
    ]);

    const steps = [
      {
        key: 'site',
        title: 'Create your first site',
        detail: 'Name the plant, its location and its capacity. Everything else hangs off it.',
        done: sites > 0,
        count: sites,
        href: '/assets',
      },
      {
        key: 'panel',
        title: 'Add the panels you inspect',
        detail: 'A panel code and its rated power are enough. The rest can stay at the defaults.',
        done: panels > 0,
        count: panels,
        href: '/assets',
      },
      {
        key: 'inspection',
        title: 'Run the first inspection',
        detail: 'Photograph one panel. You get the condition, the efficiency and the money it is losing.',
        done: inspections > 0,
        count: inspections,
        href: '/studio',
      },
    ];

    return res.json({
      success: true,
      data: {
        completed: steps.every(step => step.done),
        steps,
        nextStep: steps.find(step => !step.done)?.key ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/org/members/invite - invite by email, or attach an account that has no company
router.post(
  '/members/invite',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  ownerOnlyGrantsAdmin,
  enforceLimit('members'),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = inviteSchema.parse(req.body);
      const email = data.email.toLowerCase();
      const orgId = req.org!.id;

      // An admin may not create another admin; only the owner may.
      if (data.role === 'ADMIN' && req.org!.role !== 'OWNER') {
        throw new ApiError(
          403,
          'Only the company owner can add another administrator.',
          'ROLE_NOT_ALLOWED'
        );
      }

      const existingUser = await prisma.user.findUnique({
        where: { email },
        include: { membership: true },
      });

      if (existingUser?.membership) {
        throw new ApiError(
          409,
          existingUser.membership.orgId === orgId
            ? 'This person is already a member of the company.'
            : 'This account already belongs to another company. An account works in one company at a time.',
          'ALREADY_A_MEMBER'
        );
      }

      if (existingUser) {
        // The account exists but has no company yet: attach it directly. There is no
        // password to set and no link to send, so this is the one case with no token.
        const membership = await prisma.membership.create({
          data: { userId: existingUser.id, orgId, role: data.role },
        });
        return res.status(201).json({
          success: true,
          message: 'Member added',
          data: {
            member: { userId: existingUser.id, name: existingUser.name, email, role: membership.role },
            invitation: null,
          },
        });
      }

      const token = createInviteToken();
      const expiresAt = inviteExpiry();

      const invitation = await prisma.invitation.upsert({
        where: { orgId_email: { orgId, email } },
        update: {
          role: data.role,
          invitedByUserId: req.user!.id,
          tokenHash: hashInviteToken(token),
          expiresAt,
          revokedAt: null,
          acceptedAt: null,
          acceptedByUserId: null,
        },
        create: {
          orgId,
          email,
          role: data.role,
          invitedByUserId: req.user!.id,
          tokenHash: hashInviteToken(token),
          expiresAt,
        },
      });

      // The link is returned once, to the person inviting. It is not stored anywhere in
      // readable form, so if it is lost the invitation is resent instead.
      return res.status(201).json({
        success: true,
        message: `Invitation ready for ${email}. Send them the link; it works once and expires in ${INVITE_TTL_DAYS} days.`,
        data: {
          invitation: {
            id: invitation.id,
            email: invitation.email,
            role: invitation.role,
            expiresAt: expiresAt.toISOString(),
            state: 'PENDING',
          },
          inviteUrl: inviteUrlFor(token),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/org/invitations/:id/resend - a fresh link, because the old one is not recoverable
router.post(
  '/invitations/:id/resend',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const invitation = await prisma.invitation.findFirst({
        where: { id: req.params.id, orgId: req.org!.id },
      });

      if (!invitation) throw new ApiError(404, 'Invitation not found', 'INVITE_NOT_FOUND');

      if (invitation.acceptedAt) {
        throw new ApiError(409, 'This invitation has already been accepted.', 'INVITE_ALREADY_USED');
      }

      const token = createInviteToken();
      const expiresAt = inviteExpiry();

      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { tokenHash: hashInviteToken(token), expiresAt, revokedAt: null },
      });

      return res.json({
        success: true,
        message: `New link for ${invitation.email}. The previous link no longer works.`,
        data: { inviteUrl: inviteUrlFor(token), expiresAt: expiresAt.toISOString() },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/v1/org/invitations/:id - withdraw an invitation that has not been used
router.delete(
  '/invitations/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const invitation = await prisma.invitation.findFirst({
        where: { id: req.params.id, orgId: req.org!.id },
      });

      if (!invitation) throw new ApiError(404, 'Invitation not found', 'INVITE_NOT_FOUND');

      if (invitation.acceptedAt) {
        throw new ApiError(
          409,
          'This invitation was already accepted. Remove the member instead.',
          'INVITE_ALREADY_USED'
        );
      }

      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { revokedAt: new Date() },
      });

      return res.json({ success: true, message: 'Invitation withdrawn' });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/v1/org/members/:userId - change a member's role
router.patch(
  '/members/:userId',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = roleSchema.parse(req.body);
      const orgId = req.org!.id;

      const membership = await prisma.membership.findFirst({
        where: { userId: req.params.userId, orgId },
      });

      if (!membership) {
        return res.status(404).json({ success: false, error: 'Member not found' });
      }

      if (membership.role === 'OWNER') {
        throw new ApiError(403, "The company owner's role cannot be changed.", 'ROLE_NOT_ALLOWED');
      }

      if (req.org!.role === 'ADMIN' && (membership.role === 'ADMIN' || data.role === 'ADMIN')) {
        throw new ApiError(403, 'Only the company owner can change an administrator.', 'ROLE_NOT_ALLOWED');
      }

      const updated = await prisma.membership.update({
        where: { id: membership.id },
        data: { role: data.role },
      });

      return res.json({
        success: true,
        data: { member: { userId: updated.userId, role: updated.role } },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/v1/org/members/:userId - remove somebody from the company
router.delete(
  '/members/:userId',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.org!.id;

      const membership = await prisma.membership.findFirst({
        where: { userId: req.params.userId, orgId },
      });

      if (!membership) {
        return res.status(404).json({ success: false, error: 'Member not found' });
      }

      if (membership.role === 'OWNER') {
        throw new ApiError(403, 'The company owner cannot be removed.', 'ROLE_NOT_ALLOWED');
      }

      if (req.org!.role === 'ADMIN' && membership.role === 'ADMIN') {
        throw new ApiError(403, 'Only the company owner can remove an administrator.', 'ROLE_NOT_ALLOWED');
      }

      await prisma.membership.delete({ where: { id: membership.id } });

      return res.json({ success: true, message: 'Member removed from the company' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
