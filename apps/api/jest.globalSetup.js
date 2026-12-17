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
