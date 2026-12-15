import { ensureSchema, getPool, initPool } from './pool.js';

async function runMigrate() {
  try {
    await initPool();
    await ensureSchema();
    console.log('[NHAA] Database migration completed successfully.');
  } finally {
    await getPool().end();
  }
}

runMigrate().catch((err) => {
  console.error('[NHAA] Migration failed:', err);
  process.exit(1);
});
