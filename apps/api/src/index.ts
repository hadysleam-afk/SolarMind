import dotenv from 'dotenv';
dotenv.config();

import { createApp } from './app';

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
