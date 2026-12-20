/**
 * Section 08 — authentication, authorization (code + Row Level Security)
 * and demo/live environment isolation. Two separate in-memory databases:
 * one stamped 'demo' (fictional data + demo accounts), one stamped 'live'.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPgliteDb, type Db, type Queryable } from '../server/db/client.ts';
import { migrate } from '../server/db/migrate.ts';
import { seedCatalog } from '../server/db/catalog.ts';
import { initDatabaseEnvironment, getAppDb, useDatabase, databaseEnvironment } from '../server/env.ts';
import { hashPassword, verifyPassword, checkPasswordPolicy, generatePassword } from '../server/auth/password.ts';
import { validateSession, hashToken, readSessionToken, sessionCookie } from '../server/auth/session.ts';
import { login, logout, changePassword, provisionAccount, createAccountAs, disableAccountAs, LOCKOUT, IP_THROTTLE } from '../server/auth/service.ts';
import { can, withPrincipal, manageableRoles, PERMISSIONS, type Principal, type Role } from '../server/auth/authz.ts';
import { provisionDemo, resetDemo, demoSeedSql, type DemoCredential } from '../server/demo/seed.ts';
import { ApiError } from '../server/api/errors.ts';

let demo: Db;
let live: Db;
let creds: DemoCredential[];
const pw = (email: string) => creds.find((c) => c.email === email)!.password;
const E = {
  owner: 'owner@demo.tctacos.invalid', admin: 'admin@demo.tctacos.invalid',
  marco: 'staff.marco@demo.tctacos.invalid', lucia: 'staff.lucia@demo.tctacos.invalid',
  ana: 'ana.rivera@demo.tctacos.invalid', ben: 'ben.carter@demo.tctacos.invalid',
};

async function principal(db: Db, email: string, password = pw(email)): Promise<Principal> {
  const r = await login(db, { email, password });
  return (await validateSession(db, r.token)).principal;
}

/** Expect an ApiError with code + reason. */
async function rejectsApi(p: Promise<unknown>, code: string, reason?: string) {
  await assert.rejects(p, (e: ApiError) => {
    assert.ok(e instanceof ApiError, `expected ApiError, got ${(e as Error)?.message}`);
    assert.equal(e.code, code);
    if (reason) assert.equal(e.reason, reason);
    return true;
  });
}
async function rejectsPg(p: Promise<unknown>, code: string) {
  await assert.rejects(p, (e: { code?: string; message?: string }) => { assert.equal(e.code, code, e.message); return true; });
}
/** Run as a principal, then roll back so tests stay independent. */
async function as<T>(db: Db, p: Principal, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  let out: T;
  const STOP = new Error('rollback');
  await withPrincipal(db, p, async (tx) => { out = await fn(tx); throw STOP; }).catch((e) => { if (e !== STOP) throw e; });
  return out!;
}

before(async () => {
  demo = await createPgliteDb();
  live = await createPgliteDb();
  for (const [db, env] of [[demo, 'demo'], [live, 'live']] as const) {
    await migrate(db);
    await initDatabaseEnvironment(db, env);
    await seedCatalog(db);
  }
  creds = (await provisionDemo(demo)).credentials;
});
after(async () => { await demo.close(); await live.close(); });

// ---------------------------------------------------------------- passwords
test('passwords: scrypt hashes verify, never store plain text, enforce policy', async () => {
  const h = await hashPassword('correct horse battery');
  assert.match(h, /^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.ok(!h.includes('correct'));
  assert.equal(await verifyPassword('correct horse battery', h), true);
  assert.equal(await verifyPassword('correct horse batterY', h), false);
  assert.notEqual(await hashPassword('same password 1'), await hashPassword('same password 1'));
  assert.throws(() => checkPasswordPolicy('short', 'a@b.co'), (e: ApiError) => e.code === 'VALIDATION_ERROR');
  assert.throws(() => checkPasswordPolicy('aaaaaaaaaaaaaaaa', 'a@b.co'));
  assert.throws(() => checkPasswordPolicy('xx-jordan-2027-yy', 'jordan@example.com'));
  assert.equal(generatePassword(20).length, 20);
  const stored = await demo.query<{ password_hash: string }>(`select password_hash from app.user_credentials`);
  assert.equal(stored.length, 7);
  for (const c of creds) assert.ok(stored.every((s) => !s.password_hash.includes(c.password)));
});

// ---------------------------------------------------------------- sign-in
test('login: every role signs in; session token is stored only as a hash', async () => {
  for (const [email, role] of [[E.owner, 'owner'], [E.admin, 'admin'], [E.marco, 'staff'], [E.ana, 'customer']] as const) {
    const r = await login(demo, { email: email.toUpperCase(), password: pw(email) });
    assert.equal(r.user.role, role);
    assert.match(r.token, /^[\w-]{43}$/);
    const rows = await demo.query(`select 1 from app.sessions where token_hash = $1`, [hashToken(r.token)]);
    assert.equal(rows.length, 1);
    const none = await demo.query(`select 1 from app.sessions where token_hash = $1`, [r.token]);
    assert.equal(none.length, 0);
    const { principal: p } = await validateSession(demo, r.token);
    assert.equal(p.role, role);
    if (role === 'customer') assert.ok(p.customerId);
    if (role === 'staff') assert.ok(p.staffId);
  }
});

test('login errors: same message for unknown email and wrong password', async () => {
  await rejectsApi(login(demo, { email: 'nobody@demo.tctacos.invalid', password: 'whatever-123456' }), 'UNAUTHORIZED', 'invalid_credentials');
  await rejectsApi(login(demo, { email: E.ben, password: 'wrong-password-123' }), 'UNAUTHORIZED', 'invalid_credentials');
  const a = await login(demo, { email: 'nobody@x.invalid', password: 'x' }).catch((e: ApiError) => e.message);
  const b = await login(demo, { email: E.ben, password: 'x' }).catch((e: ApiError) => e.message);
  assert.equal(a, b);
});

test('login lockout: 5 failures lock the account for 15 minutes, even with the right password', async () => {
  const p = await provisionAccount(demo, { role: 'customer', email: 'lockout@demo.tctacos.invalid', fullName: 'Lockout (Demo)', password: 'a-good-password-1' });
  for (let i = 0; i < LOCKOUT.maxFailures; i++) {
    await rejectsApi(login(demo, { email: 'lockout@demo.tctacos.invalid', password: `wrong-${i}-xxxxxx` }), 'UNAUTHORIZED', 'invalid_credentials');
  }
  await rejectsApi(login(demo, { email: 'lockout@demo.tctacos.invalid', password: 'a-good-password-1' }), 'RATE_LIMITED', 'account_locked');
  await demo.query(`update app.user_credentials set locked_until = now() - interval '1 second' where user_id = $1`, [p.userId]);
  const ok = await login(demo, { email: 'lockout@demo.tctacos.invalid', password: 'a-good-password-1' });
  assert.ok(ok.token);
});

test('login throttling: too many failures from one network are refused', async () => {
  const ip = '203.0.113.77';
  await demo.query(`insert into app.auth_events (event, ip) select 'login_failed', $1::inet from generate_series(1, $2)`, [ip, IP_THROTTLE.maxFailures]);
  await rejectsApi(login(demo, { email: E.ben, password: pw(E.ben) }, { ip }), 'RATE_LIMITED', 'too_many_attempts');
  const ok = await login(demo, { email: E.ben, password: pw(E.ben) }, { ip: '203.0.113.78' });
  assert.ok(ok.token);
});

test('sessions: missing, unknown, expired, idle, revoked and disabled states', async () => {
  await rejectsApi(validateSession(demo, null), 'UNAUTHORIZED', 'not_signed_in');
  await rejectsApi(validateSession(demo, 'A'.repeat(43)), 'UNAUTHORIZED', 'session_invalid');

  const r1 = await login(demo, { email: E.ben, password: pw(E.ben) });
  await demo.query(`update app.sessions set expires_at = now() - interval '1 second', idle_expires_at = now() - interval '1 second', created_at = now() - interval '1 hour' where token_hash = $1`, [hashToken(r1.token)]);
  await rejectsApi(validateSession(demo, r1.token), 'UNAUTHORIZED', 'session_expired');

  const r2 = await login(demo, { email: E.ben, password: pw(E.ben) });
  await demo.query(`update app.sessions set idle_expires_at = now() - interval '1 second' where token_hash = $1`, [hashToken(r2.token)]);
  await rejectsApi(validateSession(demo, r2.token), 'UNAUTHORIZED', 'session_expired');

  const r3 = await login(demo, { email: E.ben, password: pw(E.ben) });
  await logout(demo, (await validateSession(demo, r3.token)).principal);
  await rejectsApi(validateSession(demo, r3.token), 'UNAUTHORIZED', 'session_ended');

  const temp = await provisionAccount(demo, { role: 'staff', email: 'temp.staff@demo.tctacos.invalid', fullName: 'Temp (Demo Staff)', password: 'temp-staff-password' });
  const r4 = await login(demo, { email: 'temp.staff@demo.tctacos.invalid', password: 'temp-staff-password' });
  await disableAccountAs(demo, await principal(demo, E.admin), temp.userId);
  await rejectsApi(validateSession(demo, r4.token), 'UNAUTHORIZED', 'session_ended');
  await rejectsApi(login(demo, { email: 'temp.staff@demo.tctacos.invalid', password: 'temp-staff-password' }), 'UNAUTHORIZED', 'invalid_credentials');
});

test('cookies: HttpOnly, Secure, SameSite=Lax, __Host- prefix; strict token parsing', () => {
  const c = sessionCookie('t'.repeat(43), 3600);
  assert.match(c, /^__Host-tct_session=t{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600$/);
  assert.equal(readSessionToken(`a=1; __Host-tct_session=${'x'.repeat(43)}; b=2`), 'x'.repeat(43));
  assert.equal(readSessionToken(`__Host-tct_session=short`), null);
  assert.equal(readSessionToken(`tct_session=${'x'.repeat(43)}`), null);
});

test('password change: needs the current password, ends other sessions, clears the temporary flag', async () => {
  const created = await createAccountAs(demo, await principal(demo, E.admin), { role: 'customer', email: 'newcust@demo.tctacos.invalid', fullName: 'New (Demo Customer)' });
  assert.ok(created.temporaryPassword);
  const s1 = await login(demo, { email: 'newcust@demo.tctacos.invalid', password: created.temporaryPassword! });
  assert.equal(s1.user.mustChangePassword, true);
  const s2 = await login(demo, { email: 'newcust@demo.tctacos.invalid', password: created.temporaryPassword! });
  const p2 = (await validateSession(demo, s2.token)).principal;
  await rejectsApi(changePassword(demo, p2, { currentPassword: 'wrong', newPassword: 'a-brand-new-password' }), 'VALIDATION_ERROR');
  await rejectsApi(changePassword(demo, p2, { currentPassword: created.temporaryPassword!, newPassword: 'short' }), 'VALIDATION_ERROR');
  await changePassword(demo, p2, { currentPassword: created.temporaryPassword!, newPassword: 'a-brand-new-password' });
  await rejectsApi(validateSession(demo, s1.token), 'UNAUTHORIZED', 'session_ended');
  assert.equal((await validateSession(demo, s2.token)).principal.mustChangePassword, false);
  await rejectsApi(login(demo, { email: 'newcust@demo.tctacos.invalid', password: created.temporaryPassword! }), 'UNAUTHORIZED');
});

test('migrations are additive: retired manager role kept but unusable; app_user grants are explicit', async () => {
  const roles = (await live.query<{ code: string }>(`select code from app.roles order by code`)).map((r) => r.code);
  assert.deepEqual(roles, ['admin', 'agency', 'customer', 'manager', 'owner', 'staff']);
  await rejectsPg(live.query(`insert into app.users (email, full_name, role_code) values ('m@example.com', 'M', 'manager')`), '23514');
  const privs = await live.query<{ table_name: string }>(
    `select distinct table_name from information_schema.role_table_grants where grantee = 'app_user' and table_schema = 'app'`);
  const granted = new Set(privs.map((p) => p.table_name));
  for (const t of ['user_credentials', 'sessions', 'auth_events', 'schema_migrations']) assert.ok(!granted.has(t), `${t} not granted`);
  const writes = await live.query<{ table_name: string }>(
    `select table_name from information_schema.role_table_grants where grantee = 'app_user' and table_schema = 'app'
      and table_name in ('roles', 'audit_records', 'environment') and privilege_type <> 'SELECT'`);
  assert.equal(writes.length, 0, 'reference, audit and environment tables are read-only for app_user');
  const definers = await live.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.prosecdef and p.proname not in ('audit_row_change')`);
  assert.deepEqual(definers.map((d) => (d as { proname: string }).proname).filter((n) => !/audit/.test(n)), [], 'no new security-definer functions');
});

// ---------------------------------------------------------------- code-level authorization
test('permissions: role matrix', () => {
  const expect: Record<string, Role[]> = {
    'users.manage': ['owner', 'admin'], 'users.manage_admins': ['owner'], 'integrations.manage': ['owner'],
    'audit.read': ['owner', 'admin'], 'schedule.read': ['owner', 'admin', 'staff'], 'demo.reset': ['owner', 'admin'],
  };
  for (const [perm, roles] of Object.entries(expect)) {
    for (const role of ['owner', 'admin', 'staff', 'customer'] as Role[]) {
      assert.equal(can({ role }, perm as keyof typeof PERMISSIONS), roles.includes(role), `${role} ${perm}`);
    }
  }
  assert.deepEqual(manageableRoles({ role: 'admin' }), ['staff', 'customer']);
  assert.deepEqual(manageableRoles({ role: 'staff' }), []);
});

test('account administration: admins manage staff/customers only; staff and customers cannot', async () => {
  const admin = await principal(demo, E.admin);
  await rejectsApi(createAccountAs(demo, admin, { role: 'admin', email: 'x1@demo.tctacos.invalid', fullName: 'X' }), 'FORBIDDEN', 'not_permitted');
  await rejectsApi(createAccountAs(demo, admin, { role: 'owner', email: 'x2@demo.tctacos.invalid', fullName: 'X' }), 'FORBIDDEN', 'not_permitted');
  await rejectsApi(createAccountAs(demo, await principal(demo, E.marco), { role: 'customer', email: 'x3@demo.tctacos.invalid', fullName: 'X' }), 'FORBIDDEN', 'not_permitted');
  await rejectsApi(createAccountAs(demo, await principal(demo, E.ana), { role: 'customer', email: 'x4@demo.tctacos.invalid', fullName: 'X' }), 'FORBIDDEN', 'not_permitted');
  const owner = await principal(demo, E.owner);
  const a2 = await createAccountAs(demo, owner, { role: 'admin', email: 'admin2@demo.tctacos.invalid', fullName: 'Second Admin (Demo)' });
  assert.ok(a2.userId);
  // An administrator cannot disable another administrator or the owner (RLS hides those rows).
  await rejectsApi(disableAccountAs(demo, admin, a2.userId), 'NOT_FOUND');
  await rejectsApi(disableAccountAs(demo, admin, owner.userId), 'NOT_FOUND');
  await rejectsApi(disableAccountAs(demo, admin, admin.userId), 'BAD_REQUEST', 'self_disable');
});

// ---------------------------------------------------------------- Row Level Security
test('RLS customer: sees only their own records', async () => {
  const ana = await principal(demo, E.ana);
  const ben = await principal(demo, E.ben);
  await as(demo, ana, async (tx) => {
    const customers = await tx.query<{ id: string }>(`select id from app.customers`);
    assert.deepEqual(customers.map((c) => c.id), [ana.customerId]);
    const bookings = await tx.query<{ customer_id: string }>(`select customer_id from app.bookings`);
    assert.equal(bookings.length, 1);
    assert.ok(bookings.every((b) => b.customer_id === ana.customerId));
    assert.equal((await tx.query(`select 1 from app.payments`)).length, 1);
    assert.equal((await tx.query(`select 1 from app.quotes`)).length, 1);
    assert.equal((await tx.query(`select 1 from app.quote_lines`)).length, 2);
    assert.equal((await tx.query(`select 1 from app.contracts`)).length, 1);
    const msgs = await tx.query<{ direction: string }>(`select direction from app.messages`);
    assert.equal(msgs.length, 2);
    assert.ok(msgs.every((m) => m.direction !== 'internal'), 'internal notes are hidden');
    const users = await tx.query<{ id: string }>(`select id from app.users`);
    assert.deepEqual(users.map((u) => u.id), [ana.userId]);
    for (const t of ['staff_members', 'resource_allocations', 'audit_records', 'integration_settings', 'automation_events', 'pricing_rules', 'trucks', 'staff_assignments']) {
      assert.equal((await tx.query(`select 1 from app.${t}`)).length, 0, `${t} hidden from customers`);
    }
    // Catalog and settings are readable.
    assert.equal((await tx.query(`select 1 from app.packages`)).length, 3);
    assert.equal((await tx.query(`select 1 from app.business_settings`)).length, 1);
  });
  // Cross-account: Ana cannot read, change or create Ben's data.
  await as(demo, ana, async (tx) => {
    assert.equal((await tx.query(`select 1 from app.customers where id = $1`, [ben.customerId])).length, 0);
    assert.equal((await tx.query(`select 1 from app.bookings where customer_id = $1`, [ben.customerId])).length, 0);
    assert.equal((await tx.query(`update app.customers set notes = 'hacked' where id = $1 returning id`, [ben.customerId])).length, 0);
    assert.equal((await tx.query(`update app.bookings set guest_count = 1 returning id`)).length, 0, 'customers cannot change bookings');
    assert.equal((await tx.query(`delete from app.payments returning id`)).length, 0);
  });
  await rejectsPg(as(demo, ana, (tx) => tx.query(`insert into app.customer_requests (customer_id, source) values ($1, 'website')`, [ben.customerId])), '42501');
  await as(demo, ana, (tx) => tx.query(`insert into app.customer_requests (customer_id, source) values ($1, 'website')`, [ana.customerId]));
  await rejectsPg(as(demo, ana, (tx) => tx.query(`insert into app.payments (booking_id, kind, amount_cents, provider) select id, 'deposit', 1, 'simulated' from app.bookings limit 1`)), '42501');
  await rejectsPg(as(demo, ana, (tx) => tx.query(`update app.users set role_code = 'owner' where id = $1`, [ana.userId]).then((r) => { if (r.length === 0) throw Object.assign(new Error('no rows'), { code: '42501' }); return r; })), '42501');
  // Secrets are unreachable even by name.
  for (const t of ['user_credentials', 'sessions', 'auth_events', 'schema_migrations']) {
    await rejectsPg(as(demo, ana, (tx) => tx.query(`select * from app.${t}`)), '42501');
  }
  // Ben's view is the mirror image.
  await as(demo, ben, async (tx) => {
    assert.deepEqual((await tx.query<{ id: string }>(`select id from app.customers`)).map((c) => c.id), [ben.customerId]);
    assert.equal((await tx.query(`select 1 from app.bookings`)).length, 1);
  });
});

test('RLS staff: only their assignments, operational fields only, no money or contacts tables', async () => {
  const marco = await principal(demo, E.marco);
  const lucia = await principal(demo, E.lucia);
  await as(demo, marco, async (tx) => {
    const a = await tx.query<Record<string, unknown>>(`select * from app.staff_assignments`);
    assert.equal(a.length, 1);
    assert.ok(String(a[0].customer_name).startsWith('Ana Rivera'));
    for (const k of Object.keys(a[0])) assert.doesNotMatch(k, /cents|email|payment|notes/, `no ${k} in staff view`);
    for (const t of ['bookings', 'customers', 'payments', 'quotes', 'messages', 'contracts', 'customer_requests', 'audit_records']) {
      assert.equal((await tx.query(`select 1 from app.${t}`)).length, 0, `${t} hidden from staff`);
    }
    assert.equal((await tx.query(`select 1 from app.trucks`)).length, 3);
    assert.equal((await tx.query(`select 1 from app.resource_allocations`)).length, 1, 'own allocation only');
    assert.equal((await tx.query(`select 1 from app.staff_members`)).length, 1, 'own staff record only');
    assert.equal((await tx.query(`update app.trucks set name = 'x' returning id`)).length, 0, 'staff cannot edit trucks');
  });
  await as(demo, lucia, async (tx) => {
    const a = await tx.query<{ customer_name: string }>(`select customer_name from app.staff_assignments`);
    assert.equal(a.length, 1);
    assert.ok(a[0].customer_name.startsWith('Carla'));
  });
});

test('RLS administrators: all operational data; owner-only integrations; owner rows hidden from admins', async () => {
  const admin = await principal(demo, E.admin);
  const owner = await principal(demo, E.owner);
  await as(demo, admin, async (tx) => {
    assert.equal((await tx.query(`select 1 from app.bookings`)).length, 3);
    assert.equal((await tx.query(`select 1 from app.payments`)).length, 3);
    assert.equal((await tx.query(`select 1 from app.staff_assignments`)).length, 2);
    assert.ok((await tx.query(`select 1 from app.audit_records`)).length > 0);
    assert.equal((await tx.query(`select 1 from app.users where role_code = 'owner'`)).length, 0);
    assert.equal((await tx.query(`update app.integration_settings set notes = 'x' returning provider`)).length, 0, 'admin cannot change integrations');
    assert.equal((await tx.query(`select 1 from app.integration_settings`)).length, 11, 'admin can see integration status');
  });
  await rejectsPg(as(demo, admin, (tx) => tx.query(`insert into app.users (email, full_name, role_code) values ('evil@demo.tctacos.invalid', 'Evil', 'owner')`)), '42501');
  await as(demo, owner, async (tx) => {
    assert.equal((await tx.query(`select 1 from app.users where role_code = 'owner'`)).length, 1);
    assert.equal((await tx.query(`update app.integration_settings set notes = 'checked' where provider = 'email' returning provider`)).length, 1);
  });
});

test('audit: actions under a principal record who did them', async () => {
  const admin = await principal(demo, E.admin);
  const [b] = await demo.query<{ id: string }>(`select id from app.bookings where status = 'pending_review'`);
  await withPrincipal(demo, admin, (tx) => tx.query(`update app.bookings set guest_count = 41 where id = $1`, [b.id]), 'req-audit-08');
  const [a] = await demo.query<{ actor_type: string; actor_id: string; request_id: string }>(
    `select actor_type, actor_id, request_id from app.audit_records where table_name = 'bookings' and record_id = $1 order by id desc limit 1`, [b.id]);
  assert.deepEqual(a, { actor_type: 'user', actor_id: admin.userId, request_id: 'req-audit-08' });
});

// ---------------------------------------------------------------- environment isolation
test('environment: stamps are permanent and the server refuses mismatches', async () => {
  assert.equal(await databaseEnvironment(demo), 'demo');
  assert.equal(await databaseEnvironment(live), 'live');
  await assert.rejects(initDatabaseEnvironment(demo, 'live'), /already stamped 'demo'/);
  await rejectsPg(demo.query(`update app.environment set name = 'live'`), 'P0001');
  await rejectsPg(live.query(`delete from app.environment`), 'P0001');

  const saved = process.env.APP_ENV;
  try {
    delete process.env.APP_ENV;
    useDatabase(demo);
    await rejectsApi(getAppDb(), 'SERVICE_UNAVAILABLE', 'environment_not_configured');
    process.env.APP_ENV = 'live';
    await rejectsApi(getAppDb(), 'SERVICE_UNAVAILABLE', 'environment_mismatch');
    process.env.APP_ENV = 'demo';
    assert.equal(await getAppDb(), demo);
    useDatabase(live);
    await rejectsApi(getAppDb(), 'SERVICE_UNAVAILABLE', 'environment_mismatch');
    const blank = await createPgliteDb();
    await migrate(blank);
    useDatabase(blank);
    process.env.APP_ENV = 'live';
    await rejectsApi(getAppDb(), 'SERVICE_UNAVAILABLE', 'environment_mismatch');
    await rejectsPg(blank.query(`insert into app.payments (hold_id, kind, amount_cents, provider) values (gen_random_uuid(), 'deposit', 1, 'manual')`), '23514');
    await blank.close();
  } finally {
    useDatabase(null);
    if (saved === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = saved;
  }
});

test('environment: live refuses simulated payments and integrations; demo refuses real ones', async () => {
  const [c] = await live.query<{ id: string }>(`insert into app.customers (full_name, email) values ('Isolation Test', 'iso@example.com') returning id`);
  const [b] = await live.query<{ id: string }>(
    `insert into app.bookings (customer_id, event_date, event_starts_at, event_ends_at) values ($1, '2027-06-15', '2027-06-15T17:00:00-07:00', '2027-06-15T20:00:00-07:00') returning id`, [c.id]);
  await rejectsPg(live.query(`insert into app.payments (booking_id, kind, status, amount_cents, provider, paid_at) values ($1, 'deposit', 'succeeded', 20000, 'simulated', now())`, [b.id]), '23514');
  await live.query(`insert into app.payments (booking_id, kind, amount_cents, provider) values ($1, 'deposit', 20000, 'manual')`, [b.id]);
  await rejectsPg(live.query(`update app.integration_settings set mode = 'simulated' where provider = 'payments'`), '23514');
  await rejectsPg(demo.query(`update app.integration_settings set mode = 'live' where provider = 'payments'`), '23514');
  await demo.query(`update app.integration_settings set mode = 'simulated' where provider = 'payments'`);
  await rejectsPg(demo.query(`insert into app.payments (booking_id, kind, amount_cents, provider) select id, 'deposit', 100, 'stripe' from app.bookings limit 1`), '23514');
  for (const t of ['payments', 'bookings', 'customers']) await live.query(`delete from app.${t}`);
});

test('environment: demo seed and reset are impossible in live', async () => {
  await assert.rejects(provisionDemo(live), /not stamped as the demo/);
  await assert.rejects(resetDemo(live), /not stamped as the demo/);
  await rejectsPg(live.query(demoSeedSql()), '42501');
  const [fn] = await live.query<{ n: number }>(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like '%reset%'`);
  assert.equal(fn.n, 0, 'no reset routine exists in the database');
  const [n] = await live.query<{ c: number; b: number; p: number; u: number; m: number }>(`select
    (select count(*)::int from app.customers) c, (select count(*)::int from app.bookings) b,
    (select count(*)::int from app.payments) p, (select count(*)::int from app.users) u, (select count(*)::int from app.messages) m`);
  assert.deepEqual(n, { c: 0, b: 0, p: 0, u: 0, m: 0 }, 'live holds no fictional records');
  const [s] = await live.query<{ truck_count: number; deposit_cents: number }>(`select truck_count, deposit_cents from app.business_settings`);
  assert.deepEqual(s, { truck_count: 3, deposit_cents: 20000 });
  const integrations = await live.query<{ mode: string }>(`select mode from app.integration_settings`);
  assert.ok(integrations.every((i) => i.mode === 'disabled'), 'live providers are disconnected');
});

test('demo data: insert-only first load has no DELETE/UPDATE and never overwrites', async () => {
  const hash = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const hashes = Object.fromEntries(['owner', 'admin', 'marco', 'lucia', 'ana', 'ben', 'agency'].map((k) => [k, hash]));
  const sql = demoSeedSql(hashes, { firstLoad: true });
  assert.doesNotMatch(sql, /\b(delete|update|drop|truncate|alter|revoke)\b/i);
  assert.throws(() => demoSeedSql(undefined, { firstLoad: true }), /needs account hashes/);
  await rejectsPg(demo.query(sql), '55000');   // demo already holds data
  await rejectsPg(live.query(sql), '42501');   // never in live
});

test('demo data: labelled, simulated, and reset restores it while keeping accounts', async () => {
  const customers = await demo.query<{ full_name: string; email: string; phone: string }>(
    `select full_name, email, phone from app.customers where email like '%@demo.tctacos.invalid' and full_name like '%(Demo%'`);
  assert.ok(customers.length >= 3);
  const all = await demo.query<{ full_name: string; email: string | null }>(`select full_name, email from app.customers`);
  for (const c of all) {
    assert.match(c.full_name, /\(Demo/, `demo label on ${c.full_name}`);
    assert.match(String(c.email), /\.invalid$/);
  }
  const pays = await demo.query<{ provider: string }>(`select provider from app.payments`);
  assert.ok(pays.length >= 3 && pays.every((p) => p.provider === 'simulated'));
  const venues = await demo.query<{ venue_name: string }>(`select venue_name from app.bookings`);
  assert.ok(venues.every((v) => v.venue_name.startsWith('Demo Venue')));

  // Scribble on the demo, then reset.
  await demo.query(`update app.bookings set guest_count = 999`);
  await demo.query(`delete from app.messages`);
  const counts = await resetDemo(demo, { requestId: 'test-reset' });
  assert.equal(counts.bookings, 3);
  assert.equal(counts.messages, 4);
  assert.equal((await demo.query(`select 1 from app.bookings where guest_count = 999`)).length, 0);
  // Audit records are never erased, not even by a demo reset.
  const [audit] = await demo.query<{ n: number }>(`select count(*)::int n from app.audit_records where request_id = 'test-reset' and action = 'delete'`);
  assert.ok(audit.n > 0, 'the reset itself is audited');
  await rejectsPg(demo.query(`delete from app.audit_records`), 'P0001');
  // Accounts and passwords survive a reset.
  const s = await login(demo, { email: E.ana, password: pw(E.ana) });
  const p = (await validateSession(demo, s.token)).principal;
  await as(demo, p, async (tx) => assert.equal((await tx.query(`select 1 from app.bookings`)).length, 1));
});

// ---------------------------------------------------------------- HTTP endpoints
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import loginEndpoint from '../api/auth/login.ts';
import logoutEndpoint from '../api/auth/logout.ts';
import sessionEndpoint from '../api/auth/session.ts';
import usersEndpoint from '../api/admin/users.ts';
import integrationsEndpoint from '../api/admin/integrations.ts';
import demoResetEndpoint from '../api/demo/reset.ts';

const ORIGIN = 'https://app.example.test';
async function withServer<T>(env: 'demo' | 'live', db: Db, fn: (call: (path: string, init?: RequestInit & { cookie?: string; origin?: string | null }) => Promise<Response>) => Promise<T>): Promise<T> {
  const routes: Record<string, (req: never, res: never) => Promise<void>> = {
    '/api/auth/login': loginEndpoint, '/api/auth/logout': logoutEndpoint, '/api/auth/session': sessionEndpoint,
    '/api/admin/users': usersEndpoint, '/api/admin/integrations': integrationsEndpoint, '/api/demo/reset': demoResetEndpoint,
  };
  const server: Server = createServer((req, res) => {
    const h = routes[new URL(req.url ?? '/', 'http://x').pathname];
    if (!h) { res.statusCode = 404; res.end(); return; }
    void h(req as never, res as never);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const saved = { env: process.env.APP_ENV, origins: process.env.APP_ORIGINS };
  process.env.APP_ENV = env;
  process.env.APP_ORIGINS = ORIGIN;
  useDatabase(db);
  try {
    return await fn((path, init = {}) => {
      const headers = new Headers(init.headers);
      if (init.body) headers.set('content-type', 'application/json');
      if (init.cookie) headers.set('cookie', init.cookie);
      if (init.origin !== null && init.method && init.method !== 'GET') headers.set('origin', init.origin ?? ORIGIN);
      return fetch(base + path, { ...init, headers });
    });
  } finally {
    server.close();
    useDatabase(null);
    for (const [k, v] of [['APP_ENV', saved.env], ['APP_ORIGINS', saved.origins]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}
const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0];
type Err = { error: { code: string; reason?: string; message: string } };

test('http: sign in, session, role gates, origin check and sign out (demo)', async () => {
  await withServer('demo', demo, async (call) => {
    const anon = await call('/api/auth/session');
    assert.equal(anon.status, 401);
    assert.equal(anon.headers.get('x-app-environment'), 'demo');
    assert.equal(((await anon.json()) as Err).error.reason, 'not_signed_in');

    const blocked = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.admin, password: pw(E.admin) }), origin: 'https://evil.example' });
    assert.equal(blocked.status, 403);
    assert.equal(((await blocked.json()) as Err).error.reason, 'origin_not_allowed');
    const noOrigin = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.admin, password: pw(E.admin) }), origin: null });
    assert.equal(noOrigin.status, 403);

    const bad = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.admin, password: 'nope-nope-nope' }) });
    assert.equal(bad.status, 401);
    const badBody = await bad.json() as Err;
    assert.equal(badBody.error.reason, 'invalid_credentials');
    assert.equal(bad.headers.get('set-cookie'), null);

    const ok = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.admin, password: pw(E.admin) }) });
    assert.equal(ok.status, 200);
    const setCookie = ok.headers.get('set-cookie') ?? '';
    assert.match(setCookie, /^__Host-tct_session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
    const okBody = await ok.json() as { user: { role: string }; environment: string };
    assert.equal(okBody.user.role, 'admin');
    assert.equal(okBody.environment, 'demo');
    assert.doesNotMatch(JSON.stringify(okBody), /token|hash/i);
    const admin = cookieOf(ok);

    const me = await call('/api/auth/session', { cookie: admin });
    assert.equal(((await me.json()) as { demo: boolean }).demo, true);
    const users = await call('/api/admin/users', { cookie: admin });
    assert.equal(users.status, 200);
    const list = (await users.json() as { users: { role: string }[] }).users;
    assert.ok(list.length > 0 && list.every((u) => u.role !== 'owner'), 'admins never see the owner account');
    const integrations = await call('/api/admin/integrations', { cookie: admin });
    assert.equal(integrations.status, 200);

    const cust = cookieOf(await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.ana, password: pw(E.ana) }) }));
    const staff = cookieOf(await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.marco, password: pw(E.marco) }) }));
    for (const c of [cust, staff]) {
      for (const [path, method] of [['/api/admin/users', 'GET'], ['/api/admin/integrations', 'GET'], ['/api/demo/reset', 'POST']] as const) {
        const r = await call(path, { method, cookie: c, body: method === 'POST' ? '{}' : undefined });
        assert.equal(r.status, 403, `${path} must be forbidden`);
        assert.equal(((await r.json()) as Err).error.reason, 'not_permitted');
      }
    }
    const reset = await call('/api/demo/reset', { method: 'POST', cookie: admin, body: '{}' });
    assert.equal(reset.status, 200);
    assert.equal(((await reset.json()) as { counts: { bookings: number } }).counts.bookings, 3);

    const out = await call('/api/auth/logout', { method: 'POST', cookie: admin, body: '{}' });
    assert.equal(out.status, 200);
    assert.match(out.headers.get('set-cookie') ?? '', /Max-Age=0/);
    const after = await call('/api/auth/session', { cookie: admin });
    assert.equal(after.status, 401);
    assert.equal(((await after.json()) as Err).error.reason, 'session_ended');
  });
});

test('http: a temporary password must be changed before anything else', async () => {
  await withServer('demo', demo, async (call) => {
    const created = await provisionAccount(demo, { role: 'admin', email: 'fresh.admin@demo.tctacos.invalid', fullName: 'Fresh (Demo Administrator)' });
    const c = cookieOf(await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'fresh.admin@demo.tctacos.invalid', password: created.temporaryPassword }) }));
    const blocked = await call('/api/admin/users', { cookie: c });
    assert.equal(blocked.status, 403);
    assert.equal(((await blocked.json()) as Err).error.reason, 'password_change_required');
    const me = await call('/api/auth/session', { cookie: c });
    assert.equal(me.status, 200);
    assert.equal(((await me.json()) as { user: { mustChangePassword: boolean } }).user.mustChangePassword, true);
  });
});

test('http: live answers 404 for demo reset and never accepts demo-database sessions', async () => {
  const owner = await provisionAccount(live, { role: 'owner', email: 'owner.test@example.com', fullName: 'Live Test Owner', password: 'live-owner-password-1' });
  await live.query(`update app.users set must_change_password = false where id = $1`, [owner.userId]);
  // A session cookie from the demo database is meaningless to live.
  const demoToken = (await login(demo, { email: E.owner, password: pw(E.owner) })).token;
  await withServer('live', live, async (call) => {
    const foreign = await call('/api/auth/session', { cookie: `__Host-tct_session=${demoToken}` });
    assert.equal(foreign.status, 401);
    assert.equal(foreign.headers.get('x-app-environment'), 'live');
    const demoLogin = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: E.owner, password: pw(E.owner) }) });
    assert.equal(demoLogin.status, 401, 'demo accounts do not exist in live');
    const c = cookieOf(await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'owner.test@example.com', password: 'live-owner-password-1' }) }));
    const reset = await call('/api/demo/reset', { method: 'POST', cookie: c, body: '{}' });
    assert.equal(reset.status, 404);
    const integrations = await call('/api/admin/integrations', { cookie: c });
    const body = await integrations.json() as { integrations: { status: string }[] };
    assert.ok(body.integrations.length > 0);
    assert.ok(body.integrations.every((i) => i.status === 'disconnected'), 'live shows providers as disconnected');
  });
  // An APP_ENV that does not match the database refuses to serve anything.
  await withServer('demo', live, async (call) => {
    const r = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'owner.test@example.com', password: 'live-owner-password-1' }) });
    assert.equal(r.status, 503);
    assert.equal(((await r.json()) as Err).error.reason, 'environment_mismatch');
  });
  await live.query(`delete from app.users where id = $1`, [owner.userId]);
});
