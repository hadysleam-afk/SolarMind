// Close the Prisma connection pool once each test file finishes so the Jest
// process can exit on its own instead of being force-killed.
afterAll(async () => {
  try {
    const { prisma } = require('./src/lib/prisma');
    await prisma.$disconnect();
  } catch {
    // Prisma was never imported by this suite.
  }
});
