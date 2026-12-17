import dotenv from 'dotenv';
dotenv.config();

async function start(): Promise<void> {
  // The app (and its auth middleware) is loaded inside start() so a configuration
  // error such as a missing JWT_SECRET surfaces as one readable line instead of a
  // stack trace thrown from a module import.
  const { createApp } = await import('./app');

  const PORT = process.env.PORT || 4000;
  const app = createApp();

  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`  SolarMind AI Backend API Server`);
    console.log(`  Listening on http://localhost:${PORT}`);
    console.log(`  Health Check: http://localhost:${PORT}/api/v1/health`);
    // Never print the password of the connection string into the deploy logs.
    const databaseUrl = (process.env.DATABASE_URL || '').replace(
      /:\/\/([^:/@]+):[^@]*@/,
      '://$1:***@',
    );
    console.log(`  Database: ${databaseUrl || 'not configured'}`);
    console.log(`=======================================================`);
  });
}

start().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`FATAL: ${message}`);
  process.exit(1);
});
