/**
 * Apply Doc-Vault SQL migrations to the Supabase Postgres database.
 *
 * Usage: SUPABASE_DB_URL="postgresql://..." node scripts/apply-migrations.mjs [file.sql ...]
 * Without arguments, every *.sql file in supabase/migrations is applied in name order.
 * When the direct database host is IPv6-only and unreachable, the Supabase pooler is used.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDb } from './pooler.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'supabase', 'migrations');
const args = process.argv.slice(2);
const files = args.length ? args : readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

let client;
try {
  const conn = await connectDb();
  client = conn.client;
  console.log(`Connected via ${conn.via} (${conn.host})`);
} catch (err) {
  console.error('Connection failed:', err.message);
  process.exit(1);
}

for (const file of files) {
  const full = path.isAbsolute(file) ? file : path.join(dir, file);
  const sql = readFileSync(full, 'utf8');
  process.stdout.write(`applying ${path.basename(file)} ... `);
  try {
    await client.query(sql);
    console.log('ok');
  } catch (err) {
    console.log('FAILED');
    console.error('  message :', err.message);
    if (err.where) console.error('  where   :', err.where);
    if (err.hint) console.error('  hint    :', err.hint);
    if (typeof err.position === 'number') {
      const around = sql.slice(Math.max(0, err.position - 200), err.position + 200);
      console.error('  context :', around.replace(/\s+/g, ' '));
    }
    await client.end().catch(() => {});
    process.exit(1);
  }
}

await client.end();
console.log('All migrations applied.');
