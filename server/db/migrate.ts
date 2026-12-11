/**
 * Versioned migrations.
 *
 * Files: supabase/migrations/<version>_<name>.sql (version = 14-digit
 * timestamp, the Supabase CLI convention). Each file runs once, in
 * order, inside its own transaction, and is recorded in
 * app.schema_migrations with a SHA-256 checksum. Editing a file that
 * already ran is refused — add a new migration instead.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './client.ts';

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations');

export interface Migration {
  version: string;
  name: string;
  sql: string;
  checksum: string;
}

export interface MigrationStatus {
  version: string;
  name: string;
  state: 'applied' | 'pending' | 'changed';
}

const FILE_RE = /^(\d{14})_([a-z0-9_]+)\.sql$/;

/** Normalise line endings so Windows checkouts produce the same checksum. */
export const checksumOf = (sql: string): string =>
  createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');

export function loadMigrations(dir: string = MIGRATIONS_DIR): Migration[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((file) => {
      const m = FILE_RE.exec(file);
      if (!m) throw new Error(`Bad migration file name: ${file} (expected <14 digits>_<snake_name>.sql)`);
      const sql = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
      return { version: m[1], name: m[2], sql, checksum: checksumOf(sql) };
    });
}

async function appliedMap(db: Db): Promise<Map<string, string>> {
  const exists = await db.query<{ ok: boolean }>(`select to_regclass('app.schema_migrations') is not null as ok`);
  if (!exists[0]?.ok) return new Map();
  const rows = await db.query<{ version: string; checksum: string }>('select version, checksum from app.schema_migrations');
  return new Map(rows.map((r) => [r.version, r.checksum]));
}

export async function migrationStatus(db: Db, migrations = loadMigrations()): Promise<MigrationStatus[]> {
  const applied = await appliedMap(db);
  return migrations.map((m) => ({
    version: m.version,
    name: m.name,
    state: !applied.has(m.version) ? 'pending' : applied.get(m.version) === m.checksum ? 'applied' : 'changed',
  }));
}

/** Apply every pending migration. Returns the versions applied. */
export async function migrate(db: Db, migrations = loadMigrations()): Promise<string[]> {
  const status = await migrationStatus(db, migrations);
  const changed = status.filter((s) => s.state === 'changed');
  if (changed.length) {
    throw new Error(`Migrations changed after being applied: ${changed.map((c) => c.version).join(', ')}. Add a new migration instead.`);
  }
  const done: string[] = [];
  for (const m of migrations) {
    if (status.find((s) => s.version === m.version)?.state === 'applied') continue;
    await db.exec(`begin;\n${m.sql}\n;\ninsert into app.schema_migrations (version, name, checksum) values ('${m.version}', '${m.name}', '${m.checksum}');\ncommit;`)
      .catch(async (err) => {
        await db.exec('rollback;').catch(() => {});
        throw new Error(`Migration ${m.version}_${m.name} failed: ${(err as Error).message}`);
      });
    done.push(m.version);
  }
  return done;
}
