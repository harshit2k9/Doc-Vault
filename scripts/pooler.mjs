/**
 * Database connection helper.
 *
 * Some sandboxes have no IPv6 route, while the direct Supabase database host
 * (db.<ref>.supabase.co) is IPv6-only. In that case we connect through the
 * Supabase pooler (IPv4) using the same credentials as SUPABASE_DB_URL.
 *
 * The pooler user is "postgres.<project-ref>" and the host is
 * "aws-0-<region>.pooler.supabase.com" or "aws-1-<region>.pooler.supabase.com".
 * The discovered host is cached in scripts/.pooler-cache.json.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.join(here, '.pooler-cache.json');

const REGIONS = [
  'eu-west-3',
  'eu-west-2',
  'eu-west-1',
  'eu-central-1',
  'us-east-1',
  'us-east-2',
  'us-west-1',
  'us-west-2',
  'ap-south-1',
  'ap-southeast-1',
  'ap-southeast-2',
  'ap-northeast-1',
  'ap-northeast-2',
  'eu-north-1',
  'ca-central-1',
  'sa-east-1',
];

function poolerCandidates() {
  const hosts = [];
  for (const prefix of ['aws-0', 'aws-1']) {
    for (const region of REGIONS) hosts.push(`${prefix}-${region}.pooler.supabase.com`);
  }
  return hosts;
}

function buildPoolerConfig(dbUrl, password) {
  const u = new URL(dbUrl);
  const ref = u.hostname.replace(/^db\./, '').replace(/\.supabase\.co$/, '');
  const database = (u.pathname || '/postgres').replace(/^\//, '') || 'postgres';
  return { ref, database, password };
}

async function attempt(config, timeoutMs) {
  const client = new pg.Client({
    ...config,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: timeoutMs,
  });
  try {
    await client.connect();
    await client.query('select 1');
    return { ok: true, client };
  } catch (err) {
    try {
      await client.end();
    } catch {
      // ignore
    }
    return { ok: false, code: err.code, message: err.message || String(err) };
  }
}

/**
 * Returns { client, host, via } for the best reachable connection.
 */
export async function connectDb() {
  const dbUrl = process.env.SUPABASE_DB_URL;
  if (!dbUrl) throw new Error('SUPABASE_DB_URL is not set.');
  const parsed = new URL(dbUrl);
  const { ref, database, password } = buildPoolerConfig(dbUrl, decodeURIComponent(parsed.password || ''));

  // 1. Direct connection (works when the sandbox has IPv6).
  if (!parsed.hostname.includes('pooler.supabase.com')) {
    const direct = await attempt({ connectionString: dbUrl }, 5000);
    if (direct.ok) return { client: direct.client, host: parsed.hostname, via: 'direct' };
    console.log(`Direct connection unavailable (${direct.code || direct.message}); trying Supabase pooler...`);
  }

  // 2. Pooler connection.
  const poolerEnv = process.env.SUPABASE_POOLER_URL;
  if (poolerEnv) {
    const client = new pg.Client({ connectionString: poolerEnv, ssl: { rejectUnauthorized: false } });
    await client.connect();
    return { client, host: new URL(poolerEnv).hostname, via: 'pooler' };
  }

  let hosts = poolerCandidates();
  if (existsSync(CACHE_FILE)) {
    try {
      const cached = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
      if (cached.host) hosts = [cached.host, ...hosts.filter((h) => h !== cached.host)];
    } catch {
      // ignore bad cache
    }
  }

  const batchSize = 8;
  let lastError = '';
  for (let i = 0; i < hosts.length; i += batchSize) {
    const batch = hosts.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (host) => ({
        host,
        res: await attempt({ host, port: 5432, user: `postgres.${ref}`, password, database }, 6000),
      })),
    );
    const ok = results.find((r) => r.res.ok);
    if (ok) {
      writeFileSync(CACHE_FILE, JSON.stringify({ host: ok.host, ref }, null, 2));
      return { client: ok.res.client, host: ok.host, via: 'pooler' };
    }
    const wrongPassword = results.find((r) => r.res.code === '28P01');
    if (wrongPassword) {
      throw new Error(
        `The database at ${wrongPassword.host} rejected the password from SUPABASE_DB_URL ` +
          '(password authentication failed for user "postgres"). Re-copy the Session pooler connection string ' +
          'from Supabase Dashboard -> Connect, or reset the database password, then save SUPABASE_DB_URL again.',
      );
    }
    lastError = results
      .filter((r) => r.res.code !== 'ENOTFOUND' && !/not found/i.test(r.res.message || ''))
      .map((r) => `${r.host}: ${r.res.code || r.res.message}`)
      .slice(0, 2)
      .join(' | ');
  }

  throw new Error(`Could not reach the database directly or through the Supabase pooler. ${lastError}`);
}

export function anonKey() {
  return process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}

export function supabaseUrl() {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
}
