import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, signAccessToken } from '../middleware/auth';
import { rateLimit, resetRateLimit, clientIp } from '../middleware/rateLimit';
import crypto from 'crypto';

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

// Whoever registers owns the company that is opened with them. The account role used to
// read VIEWER beside an OWNER membership, which told the person the opposite of the truth.
const SELF_REGISTERED_ROLE = 'OWNER';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Use at least 8 characters'),
});

const resetIssueSchema = z.object({ email: z.string().email('Invalid email address') });

const resetCompleteSchema = z.object({
  email: z.string().email('Invalid email address'),
  code: z.string().min(4, 'Enter the code you were given'),
  newPassword: z.string().min(8, 'Use at least 8 characters'),
});

const RESET_ADMIN_KEY = (process.env.RESET_ADMIN_KEY || '').trim();

const resetCompleteLimiter = rateLimit({
  name: 'password-reset',
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: req => clientIp(req),
  message: 'Too many attempts. Try again in a few minutes.',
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

      const invitation = await tx.invitation.findFirst({
        where: { email, acceptedAt: null },
        orderBy: { createdAt: 'asc' },
      });

      if (invitation) {
        const organization = await tx.organization.findUnique({
          where: { id: invitation.orgId },
          select: { id: true, name: true },
        });
        await tx.membership.create({
          data: { userId: user.id, orgId: invitation.orgId, role: invitation.role },
        });
        await tx.invitation.update({
          where: { id: invitation.id },
          data: { acceptedAt: new Date() },
        });

        return {
          user,
          organization: { id: invitation.orgId, name: organization?.name ?? 'Organization', role: invitation.role },
        };
      }

      const organization = await tx.organization.create({
        data: { name: data.organizationName?.trim() || `${data.name}'s organization` },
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

// POST /api/v1/auth/logout - end this account's sessions, including this one
router.post('/logout', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Bumping the version retires every token issued before now, so signing out ends the
    // session even if the token itself was copied somewhere else.
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { tokenVersion: { increment: 1 } },
    });

    return res.json({ success: true, message: 'Signed out. Every device will sign in again.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/password - change the password of the signed-in account
router.post('/password', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    if (BLOCKED_PASSWORDS.has(data.newPassword.toLowerCase())) {
      return res.status(400).json({
        success: false,
        error: 'This password is not allowed. Choose a password that has not been published anywhere.',
      });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      return res.status(401).json({ success: false, error: 'Sign in again.' });
    }

    const matches = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({
        success: false,
        error: 'The current password is not right.',
        code: 'WRONG_PASSWORD',
      });
    }

    const passwordHash = await bcrypt.hash(data.newPassword, await bcrypt.genSalt(10));
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
      select: { id: true, email: true, role: true, tokenVersion: true },
    });

    // Every other session ends here; this one gets a token from the new generation so the
    // person is not thrown out of the screen they just used.
    const token = signAccessToken(updated);

    return res.json({ success: true, message: 'Password changed. Other devices were signed out.', data: { token } });
  } catch (err) {
    next(err);
  }
});

/**
 * Issue a one-time reset code for an account (operator only).
 *
 * There is no email delivery in this stack, so the code is returned once, here, and the
 * operator passes it to the person out of band. The code is stored only as a hash and it
 * expires.
 */
router.post('/password-reset/issue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!RESET_ADMIN_KEY) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }
    const provided = req.header('x-admin-key')?.trim();
    if (!provided || provided !== RESET_ADMIN_KEY) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const { email } = resetIssueSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) {
      return res.status(404).json({ success: false, error: 'No account with that email.', code: 'ACCOUNT_NOT_FOUND' });
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, await bcrypt.genSalt(10));
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.passwordResetCode.create({ data: { userId: user.id, codeHash, expiresAt } });

    return res.status(201).json({
      success: true,
      message: 'Give this code to the account holder. It works once, for one hour.',
      data: { email: user.email, code, expiresAt: expiresAt.toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/password-reset/complete - set a new password with that code
router.post('/password-reset/complete', resetCompleteLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = resetCompleteSchema.parse(req.body);
    if (BLOCKED_PASSWORDS.has(data.newPassword.toLowerCase())) {
      return res.status(400).json({
        success: false,
        error: 'This password is not allowed. Choose a password that has not been published anywhere.',
      });
    }

    const user = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (!user) {
      return res.status(400).json({
        success: false,
        error: 'That code is not valid, or it has expired.',
        code: 'RESET_INVALID',
      });
    }

    const candidates = await prisma.passwordResetCode.findMany({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    let matched: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (await bcrypt.compare(data.code, candidate.codeHash)) {
        matched = candidate;
        break;
      }
    }

    if (!matched) {
      return res.status(400).json({
        success: false,
        error: 'That code is not valid, or it has expired.',
        code: 'RESET_INVALID',
      });
    }

    const passwordHash = await bcrypt.hash(data.newPassword, await bcrypt.genSalt(10));

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      prisma.passwordResetCode.update({ where: { id: matched.id }, data: { usedAt: new Date() } }),
    ]);

    return res.json({ success: true, message: 'Password set. Sign in with the new one.' });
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

export default router;
