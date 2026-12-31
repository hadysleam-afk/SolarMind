module.exports = {
  preset: 'ts-jest',
  // Type-checking inside the test run costs minutes per suite and repeats what `tsc` already
  // does before every deploy. The tests check behaviour; the compiler checks types.
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { isolatedModules: true }],
  },
  globalSetup: '<rootDir>/jest.globalSetup.js',
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.teardown.js'],
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  // The tests run against a real PostgreSQL database, which may need to wake up
  // (serverless compute) or answer over the network; 5s is too tight for that.
  testTimeout: 30000,
  moduleFileExtensions: ['ts', 'js', 'json'],
};
