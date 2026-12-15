import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let activePool = null;

async function createEmbeddedPostgresPool() {
  const { PGlite } = await import('@electric-sql/pglite');
  const dataDir = path.resolve(__dirname, '../../storage/pgdata');
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  await db.waitReady;

  const clientWrapper = {
    query: (text, params = []) => db.query(text, params),
    release: () => {},
  };

  return {
    query: (text, params = []) => db.query(text, params),
    connect: async () => clientWrapper,
    end: () => db.close(),
  };
}

export async function initPool() {
  if (activePool) return activePool;
  if (env.useEmbeddedPostgres) {
    activePool = await createEmbeddedPostgresPool();
    return activePool;
  }
  activePool = new Pool({
    connectionString: env.databaseUrl,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  return activePool;
}

export function getPool() {
  if (!activePool) {
    activePool = new Pool({
      connectionString: env.databaseUrl,
      max: 15,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return activePool;
}

export function setPool(customPool) {
  activePool = customPool;
}

export async function query(text, params = []) {
  const pool = activePool || (await initPool());
  return pool.query(text, params);
}

export async function withTransaction(fn) {
  const pool = activePool || (await initPool());
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const raw = fs.readFileSync(schemaPath, 'utf8');
  const cleaned = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await query(stmt);
  }
}

export async function checkDbConnection() {
  try {
    await query('SELECT 1 AS ok');
    return {
      connected: true,
      mode: env.useEmbeddedPostgres ? 'embedded-postgresql (PGlite)' : 'postgresql',
    };
  } catch (err) {
    return { connected: false, error: err.message };
  }
}
