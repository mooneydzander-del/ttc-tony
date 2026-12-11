/**
 * Database CLI (local/server use only).
 *
 *   npm run db:migrate         apply pending migrations
 *   npm run db:status          list applied / pending migrations
 *   npm run db:seed-catalog    load menu + packages from data/*.js
 *   node server/db/cli.ts catalog-sql   print that sync as SQL (for the hosted DB)
 *
 * Target: DATABASE_URL if set (e.g. in .env.local, never committed),
 * otherwise the persistent local development database in .local/pgdata.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createPostgresDb, createPgliteDb, type Db } from './client.ts';
import { migrate, migrationStatus } from './migrate.ts';
import { catalogSql, seedCatalog } from './catalog.ts';

function loadEnvFile(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

async function open(): Promise<Db> {
  loadEnvFile('.env.local');
  if (process.env.DATABASE_URL) {
    console.log('Target: DATABASE_URL (remote Postgres)');
    return createPostgresDb(process.env.DATABASE_URL, { max: 1 });
  }
  console.log('Target: local development database (.local/pgdata)');
  mkdirSync('./.local', { recursive: true });
  return createPgliteDb('./.local/pgdata');
}

const command = process.argv[2] ?? 'status';
if (command === 'catalog-sql') { console.log(catalogSql()); process.exit(0); }
const db = await open();
try {
  if (command === 'migrate') {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date.');
  } else if (command === 'status') {
    for (const s of await migrationStatus(db)) console.log(`${s.state.padEnd(8)} ${s.version} ${s.name}`);
  } else if (command === 'seed-catalog') {
    const n = await seedCatalog(db);
    console.log(`Catalog synced: ${n.categories} categories, ${n.items} menu items, ${n.packages} packages, ${n.inclusions} inclusions.`);
  } else {
    console.error(`Unknown command: ${command}`);
    process.exitCode = 1;
  }
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await db.close();
}
