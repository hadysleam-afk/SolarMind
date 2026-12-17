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
    }
  }
);

// POST /api/v1/org/members/invite - invite by email, or attach an account that exists
router.post(
  '/members/invite',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = inviteSchema.parse(req.body);
      const email = data.email.toLowerCase();
      const orgId = req.org!.id;

      // An admin may not create another admin; only the owner may.
      if (data.role === 'ADMIN' && req.org!.role !== 'OWNER') {
        return res.status(403).json({
          success: false,
          error: 'Only the organization owner can add another administrator',
        });
      }

      const existingUser = await prisma.user.findUnique({
        where: { email },
        include: { membership: true },
      });

      if (existingUser?.membership) {
        return res.status(409).json({
          success: false,
          error:
            existingUser.membership.orgId === orgId
              ? 'This person is already a member of the organization'
              : 'This account already belongs to another organization',
        });
      }

      if (existingUser) {
        // The account exists but has no company yet: attach it directly.
        const membership = await prisma.membership.create({
          data: { userId: existingUser.id, orgId, role: data.role },
        });
        return res.status(201).json({
          success: true,
          message: 'Member added',
          data: {
            member: { userId: existingUser.id, name: existingUser.name, email, role: membership.role },
          },
        });
      }

      const invitation = await prisma.invitation.upsert({
        where: { orgId_email: { orgId, email } },
        update: { role: data.role, invitedByUserId: req.user!.id, acceptedAt: null },
        create: { orgId, email, role: data.role, invitedByUserId: req.user!.id },
      });

      return res.status(201).json({
        success: true,
        message:
          'Invitation created. It is claimed by the first account that registers with this email.',
        data: { invitation: { id: invitation.id, email: invitation.email, role: invitation.role } },
      });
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
        return res.status(403).json({
          success: false,
          error: "The organization owner's role cannot be changed",
        });
      }

      if (req.org!.role === 'ADMIN' && (membership.role === 'ADMIN' || data.role === 'ADMIN')) {
        return res.status(403).json({
          success: false,
          error: 'Only the organization owner can change an administrator',
        });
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

// DELETE /api/v1/org/members/:userId - remove somebody from the organization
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
        return res.status(403).json({
          success: false,
          error: 'The organization owner cannot be removed',
        });
      }

      if (req.org!.role === 'ADMIN' && membership.role === 'ADMIN') {
        return res.status(403).json({
          success: false,
          error: 'Only the organization owner can remove an administrator',
        });
      }

      await prisma.membership.delete({ where: { id: membership.id } });

      return res.json({ success: true, message: 'Member removed from the organization' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
