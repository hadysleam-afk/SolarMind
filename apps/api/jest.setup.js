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
// The suite deletes every row in the database it points at, so it refuses any database
// that looks like production. Point TEST_DATABASE_URL at a throwaway database, never at
// the one the live site uses.
const testDatabaseName = (() => {
  try {
    return new URL(testDatabaseUrl).pathname.replace(/^\//, '').toLowerCase();
  } catch {
    return '';
  }
})();
if (!testDatabaseName || testDatabaseName === 'solarmind' || testDatabaseName.endsWith('_prod')) {
  throw new Error(
    'Refusing to run the API tests against "' + (testDatabaseName || 'an unnamed database') + '": ' +
      'that looks like a production database. Set TEST_DATABASE_URL to a throwaway database such as solarmind_test.',
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'solarmind-jest-uploads');

// Tests never reach the network: the AI/physics microservice is stubbed as offline,
// which is also what keeps a real socket from holding the Jest process open.
global.fetch = async () => {
  throw new Error('network access is disabled in tests');
};
