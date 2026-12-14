/**
 * Environment configuration and isolation — SERVER-SIDE ONLY.
 *
 * Every deployment runs as exactly one environment:
 *   APP_ENV=demo  → fictional data, simulated transactions, demo labels
 *   APP_ENV=live  → real business data only
 * and connects to its OWN database (DATABASE_URL). Each database is
 * stamped 'demo' or 'live' (app.environment). The server refuses every
 * database request when APP_ENV and the stamp disagree, so a demo
 * deployment can never read or write the live database (or vice versa).
 */
import { existsSync, readFileSync } from 'node:fs';
import { ApiError } from './api/errors.ts';
import { getDb, type Db, type Queryable } from './db/client.ts';

export type AppEnv = 'demo' | 'live';
export const APP_ENVS: readonly AppEnv[] = ['demo', 'live'];

export function isAppEnv(v: unknown): v is AppEnv {
  return v === 'demo' || v === 'live';
}

/** APP_ENV, or null when missing/invalid (never guessed). */
export function readAppEnv(): AppEnv | null {
  const v = process.env.APP_ENV;
  return isAppEnv(v) ? v : null;
}

export function requireAppEnv(): AppEnv {
  const env = readAppEnv();
  if (!env) throw new ApiError('SERVICE_UNAVAILABLE', 'This environment is not configured.', undefined, 'environment_not_configured');
  return env;
}

/** Allowed browser origins for state-changing requests (APP_ORIGINS, comma-separated). */
export function allowedOrigins(): string[] {
  return (process.env.APP_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
}

/** Load KEY=value lines from a git-ignored env file without overriding real env vars. */
export function loadEnvFile(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

/** The environment a database is stamped with, or null if never initialized. */
export async function databaseEnvironment(db: Queryable): Promise<AppEnv | null> {
  const [row] = await db.query<{ name: string | null }>(`select app.current_environment() as name`);
  return isAppEnv(row?.name) ? row.name : null;
}

/** Stamp a fresh database. Refuses to change an existing stamp. */
export async function initDatabaseEnvironment(db: Queryable, env: AppEnv): Promise<'created' | 'unchanged'> {
  const current = await databaseEnvironment(db);
  if (current === env) return 'unchanged';
  if (current) throw new Error(`This database is already stamped '${current}' and cannot become '${env}'.`);
  await db.query(`insert into app.environment (name) values ($1)`, [env]);
  return 'created';
}

/** Throws unless the database is stamped with `expected`. */
export async function assertDatabaseEnvironment(db: Queryable, expected: AppEnv): Promise<void> {
  const actual = await databaseEnvironment(db);
  if (actual !== expected) {
    console.error(`[env] database environment mismatch: APP_ENV=${expected}, database=${actual ?? 'unstamped'}`);
    throw new ApiError('SERVICE_UNAVAILABLE', 'This environment is not configured.', undefined, 'environment_mismatch');
  }
}

let override: Db | null = null;
const verified = new WeakMap<Db, AppEnv>();

/** Use a specific database (CLI and tests). Not reachable from HTTP. */
export function useDatabase(db: Db | null): void {
  override = db;
}

/**
 * The database for this deployment, verified once against APP_ENV.
 * All API code goes through this — never through getDb() directly.
 */
export async function getAppDb(): Promise<Db> {
  const env = requireAppEnv();
  const db = override ?? getDb();
  if (verified.get(db) !== env) {
    verified.delete(db);
    await assertDatabaseEnvironment(db, env);
    verified.set(db, env);
  }
  return db;
}

/** Forget verification results (tests switch databases and APP_ENV). */
export function resetEnvironmentCache(db: Db): void {
  verified.delete(db);
}
