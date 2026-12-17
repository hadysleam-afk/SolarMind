// The API has no built-in JWT signing key, so the test run provides an ephemeral one.
// It is generated per run and never written anywhere.
process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');

// Tests never reach the network: the AI/physics microservice is stubbed as offline,
// which is also what keeps a real socket from holding the Jest process open.
global.fetch = async () => {
  throw new Error('network access is disabled in tests');
};
