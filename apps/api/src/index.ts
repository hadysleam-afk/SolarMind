import dotenv from 'dotenv';
dotenv.config();

import { createApp } from './app';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
  console.error('FATAL: JWT_SECRET is not set. Refusing to start in production.');
  process.exit(1);
}

const PORT = process.env.PORT || 4000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`  SolarMind AI Backend API Server`);
  console.log(`  Listening on http://localhost:${PORT}`);
  console.log(`  Health Check: http://localhost:${PORT}/api/v1/health`);
  console.log(`  Database URL: ${process.env.DATABASE_URL || 'dev.db'}`);
  console.log(`=======================================================`);
});
