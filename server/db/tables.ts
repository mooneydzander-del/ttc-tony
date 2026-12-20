/**
 * Typed table access — SERVER-SIDE ONLY.
 *
 *   const truck = await getById(db, 'trucks', id);            // Row<'trucks'> | null
 *   const c = await insertRow(tx, 'customers', { full_name: 'Ana', email: 'ana@example.com' });
 *   await updateById(tx, 'customers', c.id, { notes: 'Prefers Spanish' });
 *   const rows = await listRows(db, 'bookings', { where: { status: 'confirmed' }, orderBy: 'event_date' });
 *
 * Row / Insert / Update types come from database.types.ts (generated
 * from the live schema). Table and column names are checked against an
 * allow-list before they reach SQL; all values are bound parameters.
 * Domain logic (booking, quoting) belongs in later service modules that
 * use these helpers inside db.transaction().
 */
import type { Database } from './database.types.ts';
import type { Queryable } from './client.ts';
import { ApiError } from '../api/errors.ts';

type AppTables = Database['app']['Tables'];
export type TableName = keyof AppTables;
export type Row<T extends TableName> = AppTables[T]['Row'];
export type Insert<T extends TableName> = AppTables[T]['Insert'];
export type Update<T extends TableName> = AppTables[T]['Update'];

/** Tables with a uuid `id` primary key (the generic helpers below). */
export type IdTable = { [K in TableName]: Row<K> extends { id: string } ? K : never }[TableName];

export const TABLES: readonly TableName[] = [
  'add_ons', 'announcements', 'audit_records', 'automation_events', 'availability_blocks', 'booking_policy', 'bookings', 'business_settings',
  'calendar_syncs', 'commission_entries', 'commission_payout_items', 'commission_payouts', 'commission_terms', 'contract_templates', 'contracts', 'customer_requests', 'customers', 'faq_items',
  'integration_checks', 'integration_settings', 'menu_categories', 'menu_items', 'message_templates', 'messages', 'notification_preferences',
  'notifications', 'package_inclusions', 'packages', 'payment_events', 'payments', 'portal_links', 'pricing_rules', 'promotions',
  'push_subscriptions', 'quote_lines', 'quotes', 'reservation_holds', 'resource_allocations', 'roles', 'schema_migrations', 'staff_members',
  'trucks', 'users',
] as const;

/** Tables written only by the database itself (triggers / migrations). */
const READ_ONLY: ReadonlySet<TableName> = new Set<TableName>(['audit_records', 'schema_migrations']);

const IDENT_RE = /^[a-z_][a-z0-9_]{0,62}$/;

function table(name: TableName): string {
  if (!TABLES.includes(name)) throw new Error(`Unknown table: ${String(name)}`);
  return `app.${name}`;
}

function column(name: string): string {
  if (!IDENT_RE.test(name)) throw new Error(`Invalid column name: ${name}`);
  return `"${name}"`;
}

function writable(name: TableName): string {
  if (READ_ONLY.has(name)) throw new Error(`${String(name)} is read-only`);
  return table(name);
}

/** Drop undefined values so column defaults apply. */
function entries(values: object): [string, unknown][] {
  return Object.entries(values).filter(([, v]) => v !== undefined);
}

export async function getById<T extends IdTable>(db: Queryable, name: T, id: string): Promise<Row<T> | null> {
  const rows = await db.query<Row<T>>(`select * from ${table(name)} where id = $1`, [id]);
  return rows[0] ?? null;
}

/** Like getById, but a missing row is a 404 in the shared error format. */
export async function requireById<T extends IdTable>(db: Queryable, name: T, id: string): Promise<Row<T>> {
  const row = await getById(db, name, id);
  if (!row) throw new ApiError('NOT_FOUND', 'That record was not found.');
  return row;
}

export async function insertRow<T extends TableName>(db: Queryable, name: T, values: Insert<T>): Promise<Row<T>> {
  const cols = entries(values);
  const sql = cols.length
    ? `insert into ${writable(name)} (${cols.map(([k]) => column(k)).join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning *`
    : `insert into ${writable(name)} default values returning *`;
  const rows = await db.query<Row<T>>(sql, cols.map(([, v]) => v));
  return rows[0];
}

export async function updateById<T extends IdTable>(db: Queryable, name: T, id: string, values: Update<T>): Promise<Row<T> | null> {
  const cols = entries(values).filter(([k]) => k !== 'id' && k !== 'created_at');
  if (!cols.length) return getById(db, name, id);
  const set = cols.map(([k], i) => `${column(k)} = $${i + 2}`).join(', ');
  const rows = await db.query<Row<T>>(`update ${writable(name)} set ${set} where id = $1 returning *`, [id, ...cols.map(([, v]) => v)]);
  return rows[0] ?? null;
}

export async function deleteById<T extends IdTable>(db: Queryable, name: T, id: string): Promise<boolean> {
  const rows = await db.query(`delete from ${writable(name)} where id = $1 returning id`, [id]);
  return rows.length > 0;
}

export interface ListOptions<T extends TableName> {
  /** Equality filters (AND). `null` matches IS NULL. */
  where?: Partial<Row<T>>;
  orderBy?: keyof Row<T> & string;
  direction?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export async function listRows<T extends TableName>(db: Queryable, name: T, opts: ListOptions<T> = {}): Promise<Row<T>[]> {
  const params: unknown[] = [];
  const conds = entries(opts.where ?? {}).map(([k, v]) => {
    if (v === null) return `${column(k)} is null`;
    params.push(v);
    return `${column(k)} = $${params.length}`;
  });
  const limit = Math.min(Math.max(1, Math.trunc(opts.limit ?? 100)), 500);
  const offset = Math.max(0, Math.trunc(opts.offset ?? 0));
  const sql = `select * from ${table(name)}`
    + (conds.length ? ` where ${conds.join(' and ')}` : '')
    + (opts.orderBy ? ` order by ${column(opts.orderBy)} ${opts.direction === 'desc' ? 'desc' : 'asc'}` : '')
    + ` limit ${limit} offset ${offset}`;
  return db.query<Row<T>>(sql, params);
}

/** The single business_settings row. */
export async function getBusinessSettings(db: Queryable): Promise<Row<'business_settings'>> {
  const rows = await db.query<Row<'business_settings'>>('select * from app.business_settings where id');
  if (!rows[0]) throw new ApiError('SERVICE_UNAVAILABLE', 'Business settings are missing; run the migrations.');
  return rows[0];
}
