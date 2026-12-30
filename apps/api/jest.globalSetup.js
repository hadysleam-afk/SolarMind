// Brings the throwaway PostgreSQL database the test run uses up to date.
// It must be its own database (TEST_DATABASE_URL), never the development or
// production one, so no real data is ever involved.
const { execFileSync } = require('child_process');
const path = require('path');

const TEST_URL_PATTERN = /^postgres(ql)?:\/\//i;

module.exports = async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || !TEST_URL_PATTERN.test(databaseUrl)) {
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
    return new URL(databaseUrl).pathname.replace(/^\//, '').toLowerCase();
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

  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      cwd: __dirname,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    });
  } catch (error) {
    const stderr = error && error.stderr ? error.stderr.toString() : '';
    throw new Error(`Could not prepare the test database with "prisma migrate deploy":\n${stderr}`);
  }
};
