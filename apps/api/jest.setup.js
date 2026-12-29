// The API has no built-in JWT signing key, so the test run provides an ephemeral one.
// It is generated per run and never written anywhere.
process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');

// Tests always use their own throwaway PostgreSQL database and upload directory.
// They never touch the development or production database, or apps/api/uploads.
const path = require('path');
const os = require('os');

process.env.NODE_ENV = 'test';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl || !/^postgres(ql)?:\/\//i.test(testDatabaseUrl)) {
  throw new Error(
    'Tests need a PostgreSQL database of their own: set TEST_DATABASE_URL ' +
      '(for example postgresql://user:pass@host/solarmind_test?sslmode=require).',
  );
}
process.env.DATABASE_URL = testDatabaseUrl;
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'solarmind-jest-uploads');

// The billing activation route only exists when an operator key is configured. The test
// run provides one so activation can be exercised without any real key.
process.env.BILLING_ADMIN_KEY = process.env.BILLING_ADMIN_KEY || 'test-admin-key';

// Tests never reach the network: the AI/physics microservice is stubbed as offline,
// which is also what keeps a real socket from holding the Jest process open.
global.fetch = async () => {
  throw new Error('network access is disabled in tests');
};
