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
 * Self-registration never accepts a role.
 *
 * Zod strips unknown keys, so a caller that sends {"role":"ADMIN"} gets the default
 * role below. Administrator accounts are created by the seed script or by an
 * authenticated admin action, never by a stranger hitting this endpoint.
 */
const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(200, 'Password is too long'),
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

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email,
        passwordHash,
        role: SELF_REGISTERED_ROLE,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    const token = signAccessToken(user);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      data: { user, token },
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

    return res.json({
      success: true,
      message: 'Authentication successful',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
        },
        token,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user?.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    return res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

export default router;
