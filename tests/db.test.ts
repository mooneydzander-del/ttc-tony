/**
 * Database foundation tests — run with `npm test`.
 * Uses an in-memory PGlite Postgres, so no credentials are needed.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPgliteDb, type Db, type Queryable } from '../server/db/client.ts';
import { migrate, migrationStatus, loadMigrations } from '../server/db/migrate.ts';
import { seedCatalog } from '../server/db/catalog.ts';
import { insertRow, getById, updateById, deleteById, listRows, requireById, getBusinessSettings } from '../server/db/tables.ts';
import { toApiError, ApiError } from '../server/api/errors.ts';

let db: Db;

/** Expect a Postgres error with the given SQLSTATE (and optionally constraint). */
async function rejectsWith(p: Promise<unknown>, code: string, constraint?: string) {
  await assert.rejects(p, (e: { code?: string; constraint?: string; message?: string }) => {
    assert.equal(e.code, code, `expected SQLSTATE ${code}, got ${e.code}: ${e.message}`);
    if (constraint) assert.equal(e.constraint, constraint);
    return true;
  });
}

/** Run inside a transaction that always rolls back, keeping tests independent. */
async function scratch(fn: (tx: Queryable) => Promise<void>) {
  const ROLLBACK = new Error('rollback');
  await db.transaction(async (tx) => { await fn(savepointed(tx)); throw ROLLBACK; }).catch((e) => { if (e !== ROLLBACK) throw e; });
}

/** Each statement in its own savepoint, so one expected failure doesn't abort the scratch transaction. */
function savepointed(tx: Queryable): Queryable {
  return {
    async query<T>(text: string, params?: unknown[]): Promise<T[]> {
      await tx.query('savepoint t');
      try {
        const rows = await tx.query<T>(text, params);
        await tx.query('release savepoint t');
        return rows;
      } catch (e) {
        await tx.query('rollback to savepoint t');
        throw e;
      }
    },
  };
}

async function customer(tx: Queryable, email = `c${Math.random().toString(36).slice(2)}@example.com`) {
  return insertRow(tx, 'customers', { full_name: 'Test Customer', email });
}

async function booking(tx: Queryable, overrides: Record<string, unknown> = {}) {
  const c = await customer(tx);
  return insertRow(tx, 'bookings', {
    customer_id: c.id, event_date: '2027-06-15',
    event_starts_at: '2027-06-15T17:00:00-07:00', event_ends_at: '2027-06-15T21:00:00-07:00',
    ...overrides,
  } as never);
}

before(async () => {
  db = await createPgliteDb();          // memory://
});
after(async () => { await db.close(); });

// ---------------------------------------------------------------- migrations
test('migrations: apply in order on an empty database', async () => {
  const applied = await migrate(db);
  // Payments need an environment stamp (Section 08); these tests use demo rules.
  await db.query(`insert into app.environment (name) values ('demo')`);
  assert.deepEqual(applied, loadMigrations().map((m) => m.version));
  assert.ok(applied.length >= 5);
});

test('migrations: re-running applies nothing and all are recorded', async () => {
  assert.deepEqual(await migrate(db), []);
  const status = await migrationStatus(db);
  assert.ok(status.every((s) => s.state === 'applied'));
});

test('migrations: an edited migration is detected and refused', async () => {
  const edited = loadMigrations().map((m, i) => (i === 0 ? { ...m, checksum: 'x'.repeat(64) } : m));
  assert.equal((await migrationStatus(db, edited))[0].state, 'changed');
  await assert.rejects(migrate(db, edited), /changed after being applied/);
});

test('connectivity: database answers and uses the business timezone', async () => {
  const [r] = await db.query<{ one: number; tz: string }>(`select 1 as one, current_setting('TimeZone') as tz`);
  assert.equal(r.one, 1);
  assert.equal(r.tz, 'America/Los_Angeles');
});

test('schema: every app table has row level security enabled', async () => {
  const rows = await db.query<{ relname: string; relrowsecurity: boolean }>(
    `select relname, relrowsecurity from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r'`);
  assert.equal(rows.length, 48);
  assert.deepEqual(rows.filter((r) => !r.relrowsecurity), []);
});

test('schema: every monetary column is an integer *_cents column', async () => {
  const money = await db.query<{ column_name: string; data_type: string }>(
    `select column_name, data_type from information_schema.columns
      where table_schema = 'app' and (column_name like '%price%' or column_name like '%amount%' or column_name like '%total%'
            or column_name like '%deposit%' or column_name like '%cents%') and column_name not like '%\\_days'`);
  assert.ok(money.length > 10);
  for (const c of money) {
    assert.match(c.column_name, /_cents$/, `${c.column_name} should be stored in cents`);
    assert.equal(c.data_type, 'integer');
  }
  const floats = await db.query(`select column_name from information_schema.columns
     where table_schema = 'app' and data_type in ('numeric','real','double precision','money')`);
  assert.deepEqual(floats, []);
});

test('schema: every timestamp is timezone-aware', async () => {
  const naive = await db.query(`select table_name, column_name from information_schema.columns
     where table_schema = 'app' and data_type = 'timestamp without time zone'`);
  assert.deepEqual(naive, []);
});

test('schema: every foreign key column is indexed or unique', async () => {
  const unindexed = await db.query<{ tbl: string; col: string }>(`
    select c.conrelid::regclass::text tbl, a.attname col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'app'::regnamespace
       and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
       and not exists (select 1 from pg_constraint x where x.conrelid = c.conrelid and x.contype = 'x'
                         and x.conkey[1] = c.conkey[1])`);
  // Low-volume lookup references (audit "who did it" columns etc.) are allowed unindexed.
  const allowed = new Set(['created_by', 'confirmed_by', 'recorded_by', 'author_user_id', 'supersedes_id',
    'package_id', 'menu_item_id', 'add_on_id', 'quote_id', 'hold_id', 'staff_id', 'truck_id', 'customer_id', 'request_id', 'booking_id', 'user_id']);
  assert.deepEqual(unindexed.filter((u) => !allowed.has(u.col)), []);
});

// ---------------------------------------------------------------- reference data
test('reference data: verified facts only', async () => {
  const s = await getBusinessSettings(db);
  assert.equal(s.timezone, 'America/Los_Angeles');
  assert.equal(s.deposit_cents, 20000);
  assert.equal(s.truck_count, 3);
  assert.equal(s.max_events_per_day, 3);
  assert.deepEqual(s.service_area, ['Kennewick', 'Pasco', 'Richland']);
  assert.equal(s.hold_duration_minutes, null);
  assert.equal(s.public_phone, null);
  assert.equal((await listRows(db, 'trucks')).length, 3);
  assert.deepEqual((await listRows(db, 'roles', { orderBy: 'code' })).map((r) => r.code), ['admin', 'agency', 'customer', 'manager', 'owner', 'staff']);
  const integrations = await listRows(db, 'integration_settings');
  assert.ok(integrations.length >= 5);
  assert.ok(integrations.every((i) => i.mode === 'disabled'));
});

test('catalog: synced from data/*.js, idempotent, prices in cents', async () => {
  await seedCatalog(db);
  await seedCatalog(db);
  const pkgs = await listRows(db, 'packages', { orderBy: 'sort_order' });
  assert.deepEqual(pkgs.map((p) => [p.slug, p.starting_price_cents]),
    [['backyard-fiesta', 100000], ['grand-fiesta', 200000], ['signature-celebration', 300000]]);
  assert.equal((await listRows(db, 'menu_items', { limit: 500 })).length, 9);
  assert.equal((await listRows(db, 'package_inclusions', { limit: 500 })).length, 12);
  const items = await listRows(db, 'menu_items', { limit: 500 });
  assert.ok(items.every((i) => i.dietary_labels.length === 0), 'no unverified dietary labels');
});

// ---------------------------------------------------------------- constraints
test('constraint: only one business_settings row, fixed timezone', async () => {
  await scratch(async (tx) => { await rejectsWith(tx.query(`insert into app.business_settings (id) values (false)`), '23514'); });
  await scratch(async (tx) => { await rejectsWith(tx.query(`insert into app.business_settings (id) values (true)`), '23505'); });
  await scratch(async (tx) => { await rejectsWith(tx.query(`update app.business_settings set timezone = 'UTC'`), '23514'); });
});

test('constraint: customers need a contact and unique (case-insensitive) email', async () => {
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'customers', { full_name: 'No Contact' }), '23514', 'customers_contactable'); });
  await scratch(async (tx) => {
    await customer(tx, 'Ana@Example.com');
    await rejectsWith(customer(tx, 'ana@example.com'), '23505');
  });
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'customers', { full_name: 'Bad', email: 'not-an-email' }), '23514'); });
});

test('constraint: foreign keys reject unknown references', async () => {
  await scratch(async (tx) => {
    await rejectsWith(insertRow(tx, 'customer_requests', { customer_id: '00000000-0000-4000-8000-000000000000', source: 'website' }), '23503');
  });
});

test('constraint: quote totals must add up (integer cents)', async () => {
  await scratch(async (tx) => {
    const c = await customer(tx);
    await insertRow(tx, 'quotes', { customer_id: c.id, subtotal_cents: 200000, discount_cents: 10000, fee_cents: 5000, tax_cents: 0, total_cents: 195000, deposit_cents: 20000 });
    await rejectsWith(insertRow(tx, 'quotes', { customer_id: c.id, subtotal_cents: 200000, total_cents: 199999 }), '23514', 'quotes_total_math');
    await rejectsWith(insertRow(tx, 'quotes', { customer_id: c.id, subtotal_cents: 1000, total_cents: 1000, deposit_cents: 2000 }), '23514', 'quotes_deposit_le_total');
    // Fractional cents are not representable.
    await rejectsWith(tx.query(`insert into app.quotes (customer_id, subtotal_cents, total_cents) values ($1, $2, $2)`, [c.id, '10.5']), '22P02');
  });
  await scratch(async (tx) => {
    const c = await customer(tx);
    const q = await insertRow(tx, 'quotes', { customer_id: c.id });
    await insertRow(tx, 'quote_lines', { quote_id: q.id, kind: 'fee', description: 'Travel', quantity: 2, unit_price_cents: 2500, line_total_cents: 5000 });
    await rejectsWith(insertRow(tx, 'quote_lines', { quote_id: q.id, kind: 'fee', description: 'Travel', quantity: 2, unit_price_cents: 2500, line_total_cents: 4999 }), '23514', 'quote_lines_total_math');
  });
});

test('constraint: booking event_date is the Los Angeles local date of the start', async () => {
  // 23:30 PDT on June 15 is already June 16 in UTC — the local date must still be June 15.
  await scratch(async (tx) => {
    const b = await booking(tx, { event_date: '2027-06-15', event_starts_at: '2027-06-15T23:30:00-07:00', event_ends_at: '2027-06-16T01:00:00-07:00' });
    assert.equal(b.event_date, '2027-06-15');
    assert.equal(b.event_starts_at, '2027-06-16T06:30:00.000Z');
  });
  await scratch(async (tx) => {
    await rejectsWith(booking(tx, { event_date: '2027-06-16', event_starts_at: '2027-06-15T23:30:00-07:00', event_ends_at: '2027-06-16T01:00:00-07:00' }), '23514', 'bookings_local_date');
  });
  // Winter (PST, -08:00) works too.
  await scratch(async (tx) => {
    const b = await booking(tx, { event_date: '2027-12-31', event_starts_at: '2027-12-31T20:00:00-08:00', event_ends_at: '2027-12-31T23:00:00-08:00' });
    assert.equal(b.event_date, '2027-12-31');
  });
});

test('constraint: booking times, confirmation and cancellation rules', async () => {
  await scratch(async (tx) => { await rejectsWith(booking(tx, { event_ends_at: '2027-06-15T16:00:00-07:00' }), '23514', 'bookings_time_order'); });
  await scratch(async (tx) => { await rejectsWith(booking(tx, { status: 'confirmed' }), '23514', 'bookings_confirmed_fields'); });
  await scratch(async (tx) => {
    const b = await booking(tx, { status: 'confirmed', confirmed_at: new Date().toISOString(), total_cents: 250000, deposit_cents: 20000 });
    assert.equal(b.status, 'confirmed');
  });
  await scratch(async (tx) => { await rejectsWith(booking(tx, { status: 'cancelled' }), '23514', 'bookings_cancelled_fields'); });
  await scratch(async (tx) => { await rejectsWith(booking(tx, { guest_count: 0 }), '23514'); });
});

test('constraint: a truck cannot be allocated to overlapping events', async () => {
  await scratch(async (tx) => {
    const [truck] = await listRows(tx, 'trucks', { where: { code: 'truck-1' } });
    const b1 = await booking(tx);
    const b2 = await booking(tx);
    await insertRow(tx, 'resource_allocations', { booking_id: b1.id, resource_type: 'truck', truck_id: truck.id, period: '[2027-06-15 15:00-07, 2027-06-15 22:00-07)' });
    await rejectsWith(
      insertRow(tx, 'resource_allocations', { booking_id: b2.id, resource_type: 'truck', truck_id: truck.id, period: '[2027-06-15 21:00-07, 2027-06-15 23:00-07)' }),
      '23P01', 'resource_allocations_no_truck_overlap');
    // Back-to-back is fine: [15:00,22:00) and [22:00,23:00) do not overlap.
    await insertRow(tx, 'resource_allocations', { booking_id: b2.id, resource_type: 'truck', truck_id: truck.id, period: '[2027-06-15 22:00-07, 2027-06-15 23:00-07)' });
  });
  await scratch(async (tx) => {
    const [truck] = await listRows(tx, 'trucks', { where: { code: 'truck-2' } });
    const b1 = await booking(tx);
    const b2 = await booking(tx);
    await insertRow(tx, 'resource_allocations', { booking_id: b1.id, resource_type: 'truck', truck_id: truck.id, period: '[2027-06-15 15:00-07, 2027-06-15 22:00-07)', status: 'released' });
    await insertRow(tx, 'resource_allocations', { booking_id: b2.id, resource_type: 'truck', truck_id: truck.id, period: '[2027-06-15 15:00-07, 2027-06-15 22:00-07)' });
  });
  await scratch(async (tx) => {
    const b = await booking(tx);
    await rejectsWith(insertRow(tx, 'resource_allocations', { booking_id: b.id, resource_type: 'truck', period: '[2027-06-15 15:00-07, 2027-06-15 22:00-07)' }), '23514', 'resource_allocations_target');
  });
});

test('constraint: active reservation holds cannot overlap on one truck', async () => {
  await scratch(async (tx) => {
    const [truck] = await listRows(tx, 'trucks', { where: { code: 'truck-3' } });
    const expires = new Date(Date.now() + 3600_000).toISOString();
    await insertRow(tx, 'reservation_holds', { truck_id: truck.id, event_date: '2027-07-04', period: '[2027-07-04 12:00-07, 2027-07-04 18:00-07)', expires_at: expires });
    await rejectsWith(
      insertRow(tx, 'reservation_holds', { truck_id: truck.id, event_date: '2027-07-04', period: '[2027-07-04 17:00-07, 2027-07-04 20:00-07)', expires_at: expires }),
      '23P01', 'reservation_holds_no_truck_overlap');
    await rejectsWith(
      insertRow(tx, 'reservation_holds', { event_date: '2027-07-05', period: '[2027-07-04 12:00-07, 2027-07-04 18:00-07)', expires_at: expires }),
      '23514', 'reservation_holds_local_date');
  });
});

test('constraint: payments are positive cents with unique provider references', async () => {
  await scratch(async (tx) => {
    const b = await booking(tx);
    await insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 20000, provider: 'simulated', provider_payment_id: 'sim_1' });
    // Demo environment: real providers are refused (environment guard).
    await rejectsWith(insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 20000, provider: 'simulated', provider_payment_id: 'sim_1' }), '23505');
    await rejectsWith(insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 0, provider: 'simulated' }), '23514');
    await rejectsWith(insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 100, provider: 'simulated', status: 'succeeded' }), '23514', 'payments_succeeded_has_time');
    await rejectsWith(insertRow(tx, 'payments', { kind: 'deposit', amount_cents: 100, provider: 'simulated' }), '23514', 'payments_has_target');
    await rejectsWith(insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 100, provider: 'venmo' }), '23514');
    await rejectsWith(insertRow(tx, 'payments', { booking_id: b.id, kind: 'deposit', amount_cents: 100, provider: 'stripe' }), '23514', 'payments_environment');
  });
});

test('constraint: pricing rules, add-ons, availability, notifications, automation, contracts, integrations', async () => {
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'pricing_rules', { name: 'x', rule_type: 'fee', amount_cents: 100, percent_bps: 50 }), '23514', 'pricing_rules_one_value'); });
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'pricing_rules', { name: 'x', rule_type: 'fee' }), '23514', 'pricing_rules_one_value'); });
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'add_ons', { slug: 'x', name_en: 'x', name_es: 'x', pricing_unit: 'quoted', price_cents: 500 }), '23514'); });
  await scratch(async (tx) => { await rejectsWith(insertRow(tx, 'availability_blocks', { scope: 'business', kind: 'closed', period: '[2027-01-01 00:00-08, 2027-01-01 00:00-08)' }), '23514'); });
  await scratch(async (tx) => {
    const [truck] = await listRows(tx, 'trucks', { limit: 1 });
    await rejectsWith(insertRow(tx, 'availability_blocks', { scope: 'business', truck_id: truck.id, kind: 'closed', period: '[2027-01-01 00:00-08, 2027-01-02 00:00-08)' }), '23514', 'availability_blocks_scope_target');
  });
  await scratch(async (tx) => {
    const c = await customer(tx);
    await rejectsWith(insertRow(tx, 'notifications', { recipient_type: 'user', customer_id: c.id, channel: 'email', template: 'quote.sent' }), '23514', 'notifications_recipient');
  });
  await scratch(async (tx) => {
    await insertRow(tx, 'automation_events', { event_type: 'booking.confirmed', aggregate_type: 'booking', idempotency_key: 'k1' });
    await rejectsWith(insertRow(tx, 'automation_events', { event_type: 'booking.confirmed', aggregate_type: 'booking', idempotency_key: 'k1' }), '23505');
    await rejectsWith(insertRow(tx, 'automation_events', { event_type: 'NotDotted', aggregate_type: 'booking', idempotency_key: 'k2' }), '23514');
  });
  await scratch(async (tx) => {
    const b = await booking(tx);
    await insertRow(tx, 'contracts', { booking_id: b.id, version: 1 });
    await rejectsWith(insertRow(tx, 'contracts', { booking_id: b.id, version: 1 }), '23505');
    await rejectsWith(insertRow(tx, 'contracts', { booking_id: b.id, version: 2, status: 'signed' }), '23514', 'contracts_signed_fields');
  });
  await scratch(async (tx) => {
    await rejectsWith(tx.query(`update app.integration_settings set mode = 'on' where provider = 'n8n'`), '23514');
    await rejectsWith(tx.query(`update app.integration_settings set secret_env_var = 'not a variable name' where provider = 'n8n'`), '23514');
  });
});

// ---------------------------------------------------------------- triggers & audit
test('trigger: updated_at changes on update', async () => {
  // Separate statements (autocommit) so now() differs between insert and update.
  const c = await customer(db);
  await new Promise((r) => setTimeout(r, 15));
  const after = await updateById(db, 'customers', c.id, { notes: 'Prefers texts' });
  assert.ok(after && after.updated_at > c.updated_at, 'updated_at moved forward');
  assert.equal(after.created_at, c.created_at);
  await deleteById(db, 'customers', c.id);
});

test('audit: changes are recorded with the actor, and records are append-only', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  let bookingId = '';
  await db.transaction(async (tx) => {
    const b = await booking(tx);
    bookingId = b.id;
    await updateById(tx, 'bookings', b.id, { guest_count: 80 });
  }, { actorType: 'user', actorId: userId, requestId: 'req-test-1' });
  const audit = await listRows(db, 'audit_records', { where: { table_name: 'bookings', record_id: bookingId }, orderBy: 'id' });
  assert.deepEqual(audit.map((a) => a.action), ['insert', 'update']);
  assert.equal(audit[0].actor_type, 'user');
  assert.equal(audit[0].actor_id, userId);
  assert.equal(audit[0].request_id, 'req-test-1');
  assert.deepEqual(audit[1].changed, ['guest_count']);
  await rejectsWith(db.query(`update app.audit_records set action = 'delete' where id = $1`, [audit[0].id]), 'P0001');
  await rejectsWith(db.query(`delete from app.audit_records where id = $1`, [audit[0].id]), 'P0001');
});

// ---------------------------------------------------------------- typed helpers
test('tables: typed insert / get / update / list / delete', async () => {
  await scratch(async (tx) => {
    const t = await insertRow(tx, 'trucks', { code: 'test-truck', name: 'Test Truck' });
    assert.equal(t.is_active, true);
    assert.match(t.created_at, /^\d{4}-\d{2}-\d{2}T.*Z$/);
    assert.equal((await getById(tx, 'trucks', t.id))?.name, 'Test Truck');
    assert.equal((await updateById(tx, 'trucks', t.id, { name: 'Renamed' }))?.name, 'Renamed');
    assert.equal((await listRows(tx, 'trucks', { where: { code: 'test-truck' } })).length, 1);
    assert.equal(await deleteById(tx, 'trucks', t.id), true);
    await assert.rejects(requireById(tx, 'trucks', t.id), (e: ApiError) => e.code === 'NOT_FOUND' && e.status === 404);
  });
  await assert.rejects(insertRow(db, 'audit_records', { action: 'insert', table_name: 'x' }), /read-only/);
  await assert.rejects(listRows(db, 'trucks', { where: { 'name; drop table x': 'y' } as never }), /Invalid column name/);
});

test('errors: database failures map to the shared API error format', async () => {
  const overlap = await scratchError(async (tx) => {
    const [truck] = await listRows(tx, 'trucks', { limit: 1 });
    const expires = new Date(Date.now() + 3600_000).toISOString();
    await insertRow(tx, 'reservation_holds', { truck_id: truck.id, event_date: '2027-08-01', period: '[2027-08-01 12:00-07, 2027-08-01 18:00-07)', expires_at: expires });
    await insertRow(tx, 'reservation_holds', { truck_id: truck.id, event_date: '2027-08-01', period: '[2027-08-01 13:00-07, 2027-08-01 14:00-07)', expires_at: expires });
  });
  const e1 = toApiError(overlap);
  assert.equal(e1.code, 'CONFLICT');
  assert.equal(e1.status, 409);
  const body = e1.toBody('req-1');
  assert.deepEqual(Object.keys(body.error).sort(), ['code', 'details', 'message', 'requestId']);
  assert.doesNotMatch(JSON.stringify(body), /select|insert into/i);

  const check = toApiError(await scratchError(async (tx) => { await insertRow(tx, 'customers', { full_name: 'x' }); }));
  assert.equal(check.code, 'VALIDATION_ERROR');
  assert.equal(check.status, 422);

  const unknown = toApiError(new Error('connect ECONNREFUSED 10.0.0.1:5432 password=secret'));
  assert.equal(unknown.code, 'INTERNAL_ERROR');
  assert.doesNotMatch(JSON.stringify(unknown.toBody()), /secret|ECONNREFUSED/);
});

async function scratchError(fn: (tx: Queryable) => Promise<void>): Promise<unknown> {
  try { await db.transaction(fn); } catch (e) { return e; }
  assert.fail('expected an error');
}
