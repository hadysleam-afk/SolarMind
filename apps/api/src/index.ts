import dotenv from 'dotenv';
dotenv.config();

// A rejected promise nobody awaited used to end the process with no line of explanation.
// It still ends it - an API that keeps running after an unknown failure is worse - but the
// reason is now in the deploy log.
process.on('unhandledRejection', (reason: unknown) => {
  console.error('FATAL: unhandled promise rejection:', reason);
  process.exit(1);
});
process.on('uncaughtException', (err: Error) => {
  console.error('FATAL: uncaught exception:', err);
  process.exit(1);
});

async function start(): Promise<void> {
  // The app (and its auth middleware) is loaded inside start() so a configuration
  // error such as a missing JWT_SECRET surfaces as one readable line instead of a
  // stack trace thrown from a module import.
  const { createApp } = await import('./app');

  const PORT = process.env.PORT || 4000;
  const app = createApp();

  const server = app.listen(PORT, () => {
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

  // A redeploy or a stop signal gets the requests already in flight finished and the
  // database connection closed, instead of cutting both off mid-query.
  const shutdown = (signal: string) => {
    console.log(`[api] ${signal} received, finishing open requests`);
    const forced = setTimeout(() => {
      console.error('[api] shutdown took too long, exiting');
      process.exit(1);
    }, 10_000);
    forced.unref();

    server.close(async () => {
      const { prisma } = await import('./lib/prisma');
      await prisma.$disconnect().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`FATAL: ${message}`);
  process.exit(1);
});
