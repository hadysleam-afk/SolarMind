// Creates (or brings up to date) the throwaway SQLite database the test run uses.
// The file lives in the system temp folder, so no development data is ever involved.
const { execFileSync } = require('child_process');
const path = require('path');
const os = require('os');

module.exports = async () => {
  const databaseUrl = `file:${path.join(os.tmpdir(), 'solarmind-jest.db')}`;

  execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate'], {
    cwd: __dirname,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'ignore',
  });
};
