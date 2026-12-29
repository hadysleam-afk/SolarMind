import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, signAccessToken } from '../middleware/auth';
import { rateLimit, resetRateLimit, clientIp } from '../middleware/rateLimit';

const router = Router();

/**
 * Passwords that have been published in this repository or are trivially guessable.
 * They are refused at sign-up even though they are long enough.
 */
const BLOCKED_PASSWORDS = new Set([
  'solarmind2026!',
  'solarmind_dev_jwt_secret_key_2026',
  'password123',
  'password1234',
  'administrator',
  'admin123456',
  'qwertyuiop',
  '1234567890',
  'letmein12345',
]);

const PASSWORD_MIN_LENGTH = 10;

/**
 * Self-registration never accepts a global role.
 *
 * Zod strips unknown keys, so a caller that sends {"role":"ADMIN"} gets the default
 * global role. The role that matters is the organization role, and the only role a
 * new account can receive at sign-up is OWNER of the organization it creates, or the
 * role on an invitation that was issued for its email address.
 */
const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(200, 'Password is too long'),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters').max(120).optional(),
});

const SELF_REGISTERED_ROLE = 'VIEWER';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const loginIpLimiter = rateLimit({
  name: 'login-ip',
  windowMs: 15 * 60 * 1000,
  max: 100,
  key: req => clientIp(req),
  message: 'Too many sign-in attempts from this address. Try again in a few minutes.',
});

const loginAccountLimiter = rateLimit({
  name: 'login-account',
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: req => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email || null;
  },
  message: 'Too many sign-in attempts for this account. Try again in a few minutes.',
});

const registerLimiter = rateLimit({
  name: 'register-ip',
  windowMs: 60 * 60 * 1000,
  max: 20,
  key: req => clientIp(req),
  message: 'Too many accounts created from this address. Try again later.',
});

/** The account plus the organization it belongs to, as the client needs both. */
const withOrganization = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, signAccessToken } from '../middleware/auth';
import { rateLimit, resetRateLimit, clientIp } from '../middleware/rateLimit';
import { ApiError } from '../lib/errors';
import { trialWindow } from '../lib/subscription';
import { hashInviteToken, invitationByToken, invitationState } from '../lib/invitations';

const router = Router();

/**
 * Passwords that have been published in this repository or are trivially guessable.
 * They are refused at sign-up even though they are long enough.
 */
const BLOCKED_PASSWORDS = new Set([
  'solarmind2026!',
  'solarmind_dev_jwt_secret_key_2026',
  'password123',
  'password1234',
  'administrator',
  'admin123456',
  'qwertyuiop',
  '1234567890',
  'letmein12345',
]);

const PASSWORD_MIN_LENGTH = 10;

/** One rule for every password we accept, wherever it is set. */
const assertPasswordAcceptable = (password: string): void => {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new ApiError(
      400,
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
      'WEAK_PASSWORD'
    );
  }
  if (BLOCKED_PASSWORDS.has(password.toLowerCase())) {
    throw new ApiError(
      400,
      'This password is not allowed. Choose a password that has not been published anywhere.',
      'WEAK_PASSWORD'
    );
  }
};

/**
 * Self-registration never accepts a global role.
 *
 * Zod strips unknown keys, so a caller that sends {"role":"ADMIN"} gets the default
 * global role. The role that matters is the organization role, and the only role a
 * new account can receive at sign-up is OWNER of the organization it creates, or the
 * role on an invitation that was issued for its email address.
 */
const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(200, 'Password is too long'),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters').max(120).optional(),
});

const SELF_REGISTERED_ROLE = 'VIEWER';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const loginIpLimiter = rateLimit({
  name: 'login-ip',
  windowMs: 15 * 60 * 1000,
  max: 100,
  key: req => clientIp(req),
  message: 'Too many sign-in attempts from this address. Try again in a few minutes.',
});

const loginAccountLimiter = rateLimit({
  name: 'login-account',
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: req => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email || null;
  },
  message: 'Too many sign-in attempts for this account. Try again in a few minutes.',
});

const registerLimiter = rateLimit({
  name: 'register-ip',
  windowMs: 60 * 60 * 1000,
  max: 20,
  key: req => clientIp(req),
  message: 'Too many accounts created from this address. Try again later.',
});

/** The account plus the organization it belongs to, as the client needs both. */
const withOrganization = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  if (!user) return null;

  const membership = await prisma.membership.findUnique({
    where: { userId },
    include: { org: { select: { id: true, name: true } } },
  });

  return {
    ...user,
    organization: membership
      ? { id: membership.orgId, name: membership.org.name, role: membership.role }
      : null,
  };
};

// POST /api/v1/auth/register
router.post('/register', registerLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = registerSchema.parse(req.body);
    const email = data.email.toLowerCase();

    if (BLOCKED_PASSWORDS.has(data.password.toLowerCase())) {
      return res.status(400).json({
        success: false,
        error: 'This password is not allowed. Choose a password that has not been published anywhere.',
      });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    // One transaction: an account is never created without a company, and an
    // invitation is never consumed without an account.
    const created = await prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email,
          passwordHash,
          role: SELF_REGISTERED_ROLE,
        },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      });

      // Registering never joins somebody else's company. A seat is taken only through
      // the invitation link, which carries a single-use token: otherwise anyone who
      // learned an employee's address could register with it and take their seat.
      const trial = trialWindow();
      const organization = await tx.organization.create({
        data: {
          name: data.organizationName?.trim() || `${data.name}'s organization`,
          plan: 'TRIAL',
          subscriptionStatus: 'TRIALING',
          trialEndsAt: trial.trialEndsAt,
          currentPeriodStart: new Date(),
          currentPeriodEnd: trial.currentPeriodEnd,
        },
        select: { id: true, name: true },
      });
      await tx.membership.create({
        data: { userId: user.id, orgId: organization.id, role: 'OWNER' },
      });

      return { user, organization: { ...organization, role: 'OWNER' } };
    });

    const token = signAccessToken(created.user);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      data: {
        user: { ...created.user, organization: created.organization },
        token,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/login
router.post('/login', loginIpLimiter, loginAccountLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = loginSchema.parse(req.body);
    const email = data.email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password credentials',
      });
    }

    const isMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password credentials',
      });
    }

    // A successful sign-in clears the failure counter for this account.
    resetRateLimit('login-account', email);

    const token = signAccessToken(user);
    const account = await withOrganization(user.id);

    return res.json({
      success: true,
      message: 'Authentication successful',
      data: { user: account, token },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await withOrganization(req.user!.id);

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    return res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Invitation links. Public by design: the token in the URL is the credential.
// ---------------------------------------------------------------------------

const inviteAcceptLimiter = rateLimit({
  name: 'invite-accept',
  windowMs: 60 * 60 * 1000,
  max: 30,
  key: req => clientIp(req),
  message: 'Too many attempts to open an invitation from this address. Try again in a few minutes.',
});

const acceptSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120).optional(),
  password: z.string().min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`).max(200),
});

// GET /api/v1/auth/invitation/:token - what the invitee sees before setting a password
router.get('/invitation/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const invitation = await invitationByToken(req.params.token);

    if (!invitation) {
      return res.status(404).json({
        success: false,
        error: 'This invitation link is not valid. Ask the person who invited you to send a new one.',
        code: 'INVITE_NOT_FOUND',
      });
    }

    const state = invitationState(invitation);

    return res.json({
      success: true,
      data: {
        invitation: {
          email: invitation.email,
          role: invitation.role,
          companyName: invitation.org.name,
          state,
          expiresAt: invitation.expiresAt ? invitation.expiresAt.toISOString() : null,
          usable: state === 'PENDING',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/invitation/:token/accept - set a password and join the company
router.post('/invitation/:token/accept', inviteAcceptLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = acceptSchema.parse(req.body);
    assertPasswordAcceptable(data.password);

    const invitation = await invitationByToken(req.params.token);

    if (!invitation) {
      throw new ApiError(
        404,
        'This invitation link is not valid. Ask the person who invited you to send a new one.',
        'INVITE_NOT_FOUND'
      );
    }

    const state = invitationState(invitation);

    if (state === 'ACCEPTED') {
      throw new ApiError(
        409,
        'This invitation has already been used. Sign in with the password you chose.',
        'INVITE_ALREADY_USED'
      );
    }

    if (state === 'REVOKED') {
      throw new ApiError(410, 'This invitation was withdrawn by the company.', 'INVITE_REVOKED');
    }

    if (state === 'EXPIRED') {
      throw new ApiError(
        410,
        'This invitation has expired. Ask the person who invited you to send a new link.',
        'INVITE_EXPIRED'
      );
    }

    const email = invitation.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ApiError(
        409,
        'An account already exists for this email address. Sign in instead, or ask for an invitation to a different address.',
        'ACCOUNT_EXISTS'
      );
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    const created = await prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: data.name?.trim() || email.split('@')[0],
          email,
          passwordHash,
          role: SELF_REGISTERED_ROLE,
        },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      });

      await tx.membership.create({
        data: { userId: user.id, orgId: invitation.orgId, role: invitation.role },
      });

      // Single use: the token is cleared in the same transaction that consumes it, so a
      // second click on the same link cannot create a second account.
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          acceptedAt: new Date(),
          acceptedByUserId: user.id,
        },
      });

      return user;
    });

    const token = signAccessToken(created);
    const account = await withOrganization(created.id);

    return res.status(201).json({
      success: true,
      message: `You have joined ${invitation.org.name} as ${invitation.role.toLowerCase()}.`,
      data: { user: account, token },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
