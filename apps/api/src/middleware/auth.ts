import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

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
  console.warn(
    '[auth] JWT_SECRET is shorter than 32 characters. Use `openssl rand -hex 32` for a strong key.'
  );
}

export const JWT_SECRET: string = fromEnv;

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
  };
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Authentication token missing or invalid format',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: string;
      email: string;
      role: string;
    };
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Invalid, expired, or corrupted authentication token',
    });
  }
};

export const optionalAuthenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as {
        id: string;
        email: string;
        role: string;
      };
      req.user = decoded;
    } catch {
      // Ignored for optional
    }
  }
  next();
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
