/**
 * Database client — SERVER-SIDE ONLY.
 *
 * One small interface (`Db`) over two drivers:
 *   • `postgres` — node-postgres Pool using DATABASE_URL (Supabase / any Postgres)
 *   • `pglite`   — embedded Postgres for local development and tests
 *                  (persistent in .local/pgdata, or in-memory)
 *
 * Never import this from browser code. DATABASE_URL is read from the
 * server environment only and is never logged.
 */
import pg from 'pg';
import { ApiError } from '../api/errors.ts';
import { SUPABASE_ROOT_CA } from './supabase-ca.ts';

export type Params = readonly unknown[];

export interface Queryable {
  /** Run one parameterised statement and return its rows. */
  query<T = Record<string, unknown>>(text: string, params?: Params): Promise<T[]>;
}

/** Who is making a change — recorded by the audit triggers. */
export interface AuditContext {
  actorType?: 'user' | 'customer' | 'system' | 'integration';
  actorId?: string | null;
  requestId?: string | null;
}

export interface Db extends Queryable {
  readonly kind: 'postgres' | 'pglite';
  /** Run multi-statement SQL without parameters (migrations). */
  exec(sql: string): Promise<void>;
  /** Run `fn` in a transaction; rolls back if it throws. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>, ctx?: AuditContext): Promise<T>;
  close(): Promise<void>;
}

// Same value shapes from both drivers (they match database.types.ts):
//   date        -> 'YYYY-MM-DD' (a local calendar date; no accidental UTC shift)
//   timestamptz -> ISO 8601 UTC string, e.g. '2027-06-16T00:00:00.000Z'
//   int8        -> number (identity counters stay far below 2^53)
const DATE_OID = 1082;
const TIMESTAMPTZ_OID = 1184;
const INT8_OID = 20;

/** '2027-06-15 17:00:00.5-07' (Postgres text) -> '2027-06-16T00:00:00.500Z'. */
export function parseTimestamptz(v: string): string {
  const iso = v.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error('Unparseable timestamptz from database');
  return d.toISOString();
}
const parseInt8 = (v: string): number => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error('int8 value exceeds safe integer range');
  return n;
};
pg.types.setTypeParser(DATE_OID, (v: string) => v);
pg.types.setTypeParser(TIMESTAMPTZ_OID, parseTimestamptz);
pg.types.setTypeParser(INT8_OID, parseInt8);

async function applyContext(tx: Queryable, ctx?: AuditContext): Promise<void> {
  if (!ctx) return;
  await tx.query(
    `select set_config('app.actor_type', $1, true),
            set_config('app.actor_id',   $2, true),
            set_config('app.request_id', $3, true)`,
    [ctx.actorType ?? 'system', ctx.actorId ?? '', ctx.requestId ?? ''],
  );
}

const TLS_PARAMS = ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'sslnegotiation', 'uselibpqcompat'];

/**
 * Connection settings with full certificate verification: the chain must
 * lead to Supabase's CA and the host name must match. TLS options in the
 * URL are dropped, because node-postgres lets them override `ssl`
 * (`?sslmode=no-verify` would switch verification off).
 */
export function connectionConfig(connectionString: string): { connectionString: string; ssl: false | { ca: string; rejectUnauthorized: true } } {
  let url: URL;
  try { url = new URL(connectionString); } catch { throw new Error('DATABASE_URL is not a valid connection string.'); } // never echo it
  for (const p of TLS_PARAMS) url.searchParams.delete(p);
  // A `host` option would redirect the connection after the check below
  for (const p of ['host', 'port']) url.searchParams.delete(p);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return { connectionString: url.toString(), ssl: local ? false : { ca: SUPABASE_ROOT_CA, rejectUnauthorized: true } };
}

/** node-postgres implementation (Supabase in production). */
export function createPostgresDb(connectionString: string, opts: { max?: number } = {}): Db {
  const pool = new pg.Pool({
    ...connectionConfig(connectionString),
    max: opts.max ?? 3,                       // serverless: keep it small
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
  });
  const q = async <T>(c: pg.Pool | pg.PoolClient, text: string, params?: Params) =>
    (await c.query(text, params as unknown[] | undefined)).rows as T[];

  return {
    kind: 'postgres',
    query: (text, params) => q(pool, text, params),
    async exec(sql) { await pool.query(sql); },
    async transaction(fn, ctx) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const tx: Queryable = { query: (t, p) => q(client, t, p) };
        await applyContext(tx, ctx);
        const result = await fn(tx);
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Embedded Postgres (PGlite) for local development and tests. */
export async function createPgliteDb(dataDir: string = 'memory://'): Promise<Db> {
  // Dev dependency: loaded lazily so production bundles never need it.
  const { PGlite } = await import('@electric-sql/pglite');
  const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
  const db = new PGlite(dataDir, { extensions: { btree_gist } });
  await db.waitReady;
  // PGlite ignores per-database settings; match the hosted database's timezone.
  await db.exec("set timezone to 'America/Los_Angeles'");
  const parsers = { [DATE_OID]: (v: string) => v, [TIMESTAMPTZ_OID]: parseTimestamptz, [INT8_OID]: parseInt8 };
  type Runner = { query: (t: string, p?: unknown[], o?: unknown) => Promise<{ rows: unknown[] }> };
  const q = async <T>(r: Runner, text: string, params?: Params) =>
    (await r.query(text, params as unknown[] | undefined, { parsers })).rows as T[];

  return {
    kind: 'pglite',
    query: (text, params) => q(db as unknown as Runner, text, params),
    async exec(sql) { await db.exec(sql); },
    transaction: (fn, ctx) => db.transaction(async (t) => {
      const tx: Queryable = { query: (text, params) => q(t as unknown as Runner, text, params) };
      await applyContext(tx, ctx);
      return fn(tx);
    }),
    close: () => db.close(),
  };
}

let shared: Db | null = null;

/**
 * The server's database. Uses DATABASE_URL; without it, requests fail
 * with a clear 503 instead of touching any other database.
 */
export function getDb(): Db {
  if (shared) return shared;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new ApiError('SERVICE_UNAVAILABLE', 'The database is not configured for this environment.');
  }
  shared = createPostgresDb(url);
  return shared;
}
