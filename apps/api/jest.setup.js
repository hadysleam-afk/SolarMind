// The API has no built-in JWT signing key, so the test run provides an ephemeral one.
// It is generated per run and never written anywhere.
process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');

// Tests always use their own throwaway SQLite file and upload directory in the
// system temp folder. They never touch the development database or apps/api/uploads.
const path = require('path');
const os = require('os');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = `file:${path.join(os.tmpdir(), 'solarmind-jest.db')}`;
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'solarmind-jest-uploads');

// Tests never reach the network: the AI/physics microservice is stubbed as offline,
// which is also what keeps a real socket from holding the Jest process open.
global.fetch = async () => {
  throw new Error('network access is disabled in tests');
};
