import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDbConnection, ensureSchema, initPool } from './db/pool.js';
import { seedDatabase } from './db/seed.js';

async function startServer() {
  await initPool();
  const dbStatus = await checkDbConnection();
  if (dbStatus.connected) {
    await ensureSchema();
    await seedDatabase();
    console.log(`[NHAA] PostgreSQL connected (${dbStatus.mode}) and schema/seed verified.`);
  } else {
    console.warn(`[NHAA] Warning: PostgreSQL connection failed (${dbStatus.error}). Server starting in degraded mode.`);
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[NHAA] Backend API listening on http://localhost:${env.port}`);
  });
}

startServer();
