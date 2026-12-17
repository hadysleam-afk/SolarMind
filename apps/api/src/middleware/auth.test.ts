import type { Request, Response, NextFunction } from 'express';

const OLD_DEV_FALLBACK = 'solarmind_dev_jwt_secret_key_2026';
const ENV_EXAMPLE_PLACEHOLDER = 'change-me-generate-with-openssl-rand-hex-32';

describe('JWT secret configuration', () => {
  const original = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.JWT_SECRET = original;
    jest.resetModules();
  });

  const loadAuthWith = (secret: string | undefined) => {
    if (secret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = secret;
    }
    return () => require('./auth');
  };

  it('refuses to load when JWT_SECRET is missing', () => {
    expect(loadAuthWith(undefined)).toThrow(/JWT_SECRET is not set/);
  });

  it('refuses the retired development fallback key', () => {
    expect(loadAuthWith(OLD_DEV_FALLBACK)).toThrow(/published in this repository/);
  });

  it('refuses the .env.example placeholder value', () => {
    expect(loadAuthWith(ENV_EXAMPLE_PLACEHOLDER)).toThrow(/published in this repository/);
  });

  const fakeResponse = () =>
    ({ status: jest.fn().mockReturnThis(), json: jest.fn() }) as unknown as Response;

  it('signs and verifies tokens with the configured secret', async () => {
    const secret = require('crypto').randomBytes(32).toString('hex');
    process.env.JWT_SECRET = secret;
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET, authenticate } = require('./auth');
    const { prisma } = require('../lib/prisma');

    expect(JWT_SECRET).toBe(secret);

    const user = await prisma.user.create({
      data: {
        email: `auth-unit-${Date.now()}@test.local`,
        name: 'Auth Unit',
        passwordHash: 'not-used',
        role: 'ADMIN',
      },
    });

    const token = jwt.sign({ id: user.id, email: user.email, role: 'ADMIN' }, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } } as unknown as Request & {
      user?: { id: string; role: string };
    };
    const res = fakeResponse();
    const next = jest.fn() as NextFunction;

    await authenticate(req as never, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user?.role).toBe('ADMIN');
  });

  it('refuses a valid token whose account no longer exists', async () => {
    const secret = require('crypto').randomBytes(32).toString('hex');
    process.env.JWT_SECRET = secret;
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET, authenticate } = require('./auth');

    const token = jwt.sign({ id: 'usr-deleted-account', email: 'gone@test.local', role: 'ADMIN' }, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } } as unknown as Request;
    const res = fakeResponse();
    const next = jest.fn() as NextFunction;

    await authenticate(req as never, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('rejects a token signed with the retired fallback key', async () => {
    process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');
    const jwt = require('jsonwebtoken');
    const { authenticate } = require('./auth');

    const oldToken = jwt.sign({ id: 'usr-1', email: 'a@b.c', role: 'ADMIN' }, OLD_DEV_FALLBACK);
    const req = { headers: { authorization: `Bearer ${oldToken}` } } as unknown as Request;
    const res = fakeResponse();
    const next = jest.fn() as NextFunction;

    await authenticate(req as never, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
