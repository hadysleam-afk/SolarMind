import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';

// The signing key must come from the environment. There is no built-in default in any
// environment: if JWT_SECRET is missing the API refuses to start instead of silently
// signing tokens with a key that anyone reading this repository already knows.
//
// Values that have been published in this repository are never accepted, even if they
// are copied back into an environment file.
const PUBLISHED_KEYS = new Set([
  'solarmind_dev_jwt_secret_key_2026',
  'solarmind_super_secret_jwt_key_development_2026_solar_energy',
  'change-me-generate-with-openssl-rand-hex-32',
]);

const fromEnv = process.env.JWT_SECRET?.trim();
const isProduction = process.env.NODE_ENV === 'production';

if (!fromEnv) {
  throw new Error(
    'JWT_SECRET is not set. Generate a key for this environment with `openssl rand -hex 32`, ' +
      'put it in .env (see .env.example), and restart. Refusing to start without it.'
  );
}

if (PUBLISHED_KEYS.has(fromEnv)) {
  throw new Error(
    'JWT_SECRET is set to a value that is published in this repository. ' +
      'Generate a new key with `openssl rand -hex 32`, put it in .env, and restart.'
  );
}

if (fromEnv.length < 32) {
  // A short key is a guessable key. In development it is a warning; in production it
  // is a refusal, because a weak signing key lets anyone mint an ADMIN token.
  if (isProduction) {
    throw new Error(
      'JWT_SECRET is shorter than 32 characters. Production refuses to start with a weak ' +
        'signing key. Generate one with `openssl rand -hex 32`.'
    );
  }
  console.warn(
    '[auth] JWT_SECRET is shorter than 32 characters. Use `openssl rand -hex 32` for a strong key.'
  );
}

export const JWT_SECRET: string = fromEnv;

/** Access-token lifetime. Short by default; override with JWT_EXPIRES_IN. */
export const JWT_EXPIRES_IN: string = process.env.JWT_EXPIRES_IN?.trim() || '12h';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  /** Unique token id, so a single issued token can be identified in a log or revoked later. */
  jti?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export const signAccessToken = (user: {
  id: string;
  email: string;
  role: string;
  tokenVersion?: number;
}): string =>
  jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      jti: crypto.randomUUID(),
      // Which generation of this account's tokens this one belongs to. Signing out bumps
      // the account's version, which retires every token issued before it.
      ver: user.tokenVersion ?? 0,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );

/**
 * Verify the bearer token, then load the account it names.
 *
 * The database is the authority for identity and role, not the token body: a token
 * whose account was deleted is refused, and a role change takes effect on the next
 * request instead of waiting for the token to expire.
 */
export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Authentication token missing or invalid format',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  let decoded: jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  } catch {
    return res.status(401).json({
      success: false,
      error: 'Invalid, expired, or corrupted authentication token',
    });
  }

  if (!decoded || typeof decoded.id !== 'string') {
    return res.status(401).json({
      success: false,
      error: 'Invalid, expired, or corrupted authentication token',
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, email: true, role: true, tokenVersion: true },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid, expired, or corrupted authentication token',
      });
    }

    // A token from before the account's last sign-out is refused, even though its
    // signature is good and it has not expired.
    const issuedVersion = typeof decoded.ver === 'number' ? decoded.ver : 0;
    if (issuedVersion !== user.tokenVersion) {
      return res.status(401).json({
        success: false,
        error: 'This session has ended. Sign in again.',
        code: 'SESSION_ENDED',
      });
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      jti: typeof decoded.jti === 'string' ? decoded.jti : undefined,
    };
    return next();
  } catch (err) {
    return next(err);
  }
};

export const requireRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: requires one of the following roles: ${roles.join(', ')}`,
      });
    }
    next();
  };
};
