/**
 * Database CLI (local/server use only).
 *
 *   APP_ENV=demo|live picks the environment (required).
 *   DATABASE_URL picks a hosted database; without it, each environment
 *   has its own local database: .local/pgdata-demo, .local/pgdata-live.
 *
 *   npm run db:migrate                      apply pending migrations
 *   npm run db:status                       applied / pending / changed
 *   npm run db:init-env                     stamp the database with APP_ENV (once, permanent)
 *   npm run db:seed-catalog                 first content load from data/*.js (never overwrites)
 *   npm run demo:setup                      LOCAL DEMO ONLY: all of the above plus demo data, ready for `npm run dev`
 *   npm run demo:provision                  DEMO ONLY: all demo data + accounts with new passwords
 *   npm run demo:reset                      DEMO ONLY: rebuild demo records, keep accounts
 *   npm run sandbox:setup                   provider sandbox database (.local/pgdata-sandbox), see server/sandbox.ts
 *   npm run users:create -- --role owner --email you@example.com --name "Full Name"
 *                                           create an account; prints a temporary password once
 *   node server/db/cli.ts catalog-sql       print the first content load as SQL
 *   node server/db/cli.ts demo-sql [--accounts [--first-load]]   print the demo data as SQL (hosted demo;
 *                                       --first-load = insert-only, for an empty database)
 *
 * Demo passwords are written to .local/demo-credentials.<target>.json
 * (git-ignored) and printed once. Nothing secret is ever committed.
 */
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createPostgresDb, createPgliteDb, type Db } from './client.ts';
import { migrate, migrationStatus } from './migrate.ts';
import { catalogSql, seedCatalog } from './catalog.ts';
import { databaseEnvironment, initDatabaseEnvironment, isAppEnv, loadEnvFile, type AppEnv } from '../env.ts';
import { demoPlatformSql } from '../demo/platform.ts';
import { demoSeedSql, newDemoCredentials, provisionDemo, resetDemo, type DemoCredential } from '../demo/seed.ts';
import { provisionAccount } from '../auth/service.ts';
import { ROLES, type Role } from '../auth/authz.ts';
import { enterSandbox, SANDBOX_DB } from '../sandbox.ts';

loadEnvFile('.env.local');
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    role: { type: 'string' }, email: { type: 'string' }, name: { type: 'string' }, phone: { type: 'string' },
    accounts: { type: 'boolean', default: false }, 'first-load': { type: 'boolean', default: false }, out: { type: 'string' },
  },
});
const command = positionals[0] ?? 'status';
// Provider sandbox (server/sandbox.ts): its own local database, stamped 'live', never hosted.
const sandbox = command === 'sandbox:setup' || process.env.TCT_SANDBOX === '1';
if (sandbox) enterSandbox(process.cwd());

function appEnv(): AppEnv {
  const env = process.env.APP_ENV;
  if (!isAppEnv(env)) {
    console.error('Set APP_ENV=demo or APP_ENV=live (e.g. in .env.local).');
    process.exit(2);
  }
  return env;
}

function saveCredentials(target: string, credentials: DemoCredential[], path?: string): string {
  mkdirSync('./.local', { recursive: true });
  const file = path ?? `./.local/demo-credentials.${target}.json`;
  writeFileSync(file, JSON.stringify({ environment: 'demo', target, createdAt: new Date().toISOString(), accounts: credentials }, null, 2) + '\n', { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* Windows */ }
  return file;
}

if (command === 'catalog-sql') { console.log(catalogSql()); process.exit(0); }
if (command === 'demo-sql') {
  // For a hosted demo database you cannot reach with DATABASE_URL: the SQL
  // re-checks the environment stamp itself and refuses outside demo.
  if (values.accounts) {
    const { credentials, hashes } = await newDemoCredentials();
    const file = saveCredentials('hosted', credentials, values.out);
    console.error(`Demo passwords saved to ${file} (git-ignored).`);
    console.log(demoSeedSql(hashes, { firstLoad: values['first-load'] }) + '\n' + demoPlatformSql());
  } else {
    console.log(demoSeedSql() + '\n' + demoPlatformSql());
  }
  process.exit(0);
}

const setup = command === 'demo:setup';
if (setup && process.env.DATABASE_URL) { console.error('Refusing: demo:setup only builds the local demo database. Unset DATABASE_URL.'); process.exit(2); }
const env = setup ? 'demo' : appEnv();
let db: Db;
let target: string;
if (process.env.DATABASE_URL) {
  target = 'hosted';
  console.log(`Target: DATABASE_URL (${env})`);
  db = createPostgresDb(process.env.DATABASE_URL, { max: 1 });
} else {
  const folder = sandbox ? SANDBOX_DB : `pgdata-${env}`;
  target = sandbox ? 'local-sandbox' : `local-${env}`;
  mkdirSync('./.local', { recursive: true });
  console.log(`Target: local ${sandbox ? 'provider sandbox' : env} database (.local/${folder})`);
  db = await createPgliteDb(`./.local/${folder}`);
}

async function requireStamp(): Promise<void> {
  const actual = await databaseEnvironment(db);
  if (actual !== env) throw new Error(`Refusing: APP_ENV=${env} but this database is ${actual ? `stamped '${actual}'` : 'not stamped (run db:init-env)'}.`);
}

try {
  if (command === 'migrate') {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date.');
  } else if (command === 'status') {
    for (const s of await migrationStatus(db)) console.log(`${s.state.padEnd(8)} ${s.version} ${s.name}`);
    console.log(`Environment stamp: ${(await databaseEnvironment(db).catch(() => null)) ?? 'none'}`);
  } else if (command === 'init-env') {
    const r = await initDatabaseEnvironment(db, env);
    console.log(r === 'created' ? `Database stamped as '${env}'.` : `Database already stamped as '${env}'.`);
  } else if (command === 'seed-catalog') {
    await requireStamp();
    const n = await seedCatalog(db);
    console.log(`Content loaded (existing records kept): ${n.categories} categories, ${n.items} menu items, ${n.packages} packages, ${n.faqs} FAQs.`);
  } else if (command === 'sandbox:setup') {
    await migrate(db);
    await initDatabaseEnvironment(db, 'live');
    await seedCatalog(db);
    console.log('Provider sandbox ready (no accounts, no records). Next: TCT_SANDBOX=1 npm run users:create -- --role owner …, then npm run dev:sandbox');
  } else if (setup) {
    await migrate(db);
    await initDatabaseEnvironment(db, 'demo');
    await seedCatalog(db);
    const { credentials, counts } = await provisionDemo(db);
    console.log(`Local demo ready: ${JSON.stringify(counts)}`);
    console.log(`Sign-in details are in ${saveCredentials(target, credentials)} (git-ignored). Next: npm run dev`);
  } else if (command === 'demo:provision') {
    if (env !== 'demo') throw new Error('Refusing: demo:provision only runs with APP_ENV=demo.');
    await requireStamp();
    const { credentials, counts } = await provisionDemo(db);
    const file = saveCredentials(target, credentials);
    console.log(`Demo data loaded: ${JSON.stringify(counts)}`);
    console.log(`Demo accounts (passwords also saved to ${file}, git-ignored):`);
    for (const c of credentials) console.log(`  ${c.role.padEnd(9)} ${c.email.padEnd(38)} ${c.password}`);
  } else if (command === 'demo:reset') {
    if (env !== 'demo') throw new Error('Refusing: demo:reset only runs with APP_ENV=demo.');
    await requireStamp();
    console.log(`Demo data restored: ${JSON.stringify(await resetDemo(db))}`);
  } else if (command === 'users:create') {
    await requireStamp();
    const role = values.role as Role;
    if (!ROLES.includes(role) || !values.email || !values.name) {
      throw new Error('Usage: users:create --role owner|admin|staff|customer --email <email> --name "<full name>" [--phone <phone>]');
    }
    const created = await provisionAccount(db, { role, email: values.email, fullName: values.name, phone: values.phone ?? null }, 'cli-users-create');
    console.log(`Created ${role} account ${values.email} (${env}).`);
    console.log(`Temporary password (shown once; must be changed at first sign-in): ${created.temporaryPassword}`);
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
