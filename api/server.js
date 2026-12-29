/**
 * Vercel serverless entry for the SolarMind API.
 *
 * The Express app is built from apps/api (prisma generate, then tsc) and exported here
 * as the function handler. vercel.json routes /api/v1/* and /uploads/* to this file (api/server.js) and
 * leaves everything else to the static web build, so the app keeps one origin and the
 * browser sends no cross-origin requests.
 *
 * The app is created once per cold start and reused for every request the instance
 * handles, exactly like apps/api/src/index.ts does for the long-running server.
 */
const { createApp } = require('../apps/api/dist/app');

module.exports = createApp();
