/**
 * The booking platform end to end, through the HTTP endpoints: request ->
 * quote -> agreement -> deposit -> booking -> commission -> messages, plus
 * conflicts, repeated events, refunds, access rules and provider formats.
 * No test ever calls a real provider.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createHmac, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, verify } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createPgliteDb, type Db } from '../server/db/client.ts';
import { migrate } from '../server/db/migrate.ts';
import { seedCatalog } from '../server/db/catalog.ts';
import { initDatabaseEnvironment, useDatabase } from '../server/env.ts';
import { provisionAccount } from '../server/auth/service.ts';
import type { Principal } from '../server/auth/authz.ts';
import { provisionDemo, resetDemo, type DemoCredential } from '../server/demo/seed.ts';
import { addDays, dayBounds, localInstant, today, weekday } from '../server/domain/time.ts';
import { findDate } from '../server/domain/assistant.ts';
import { priceEvent, type Catalog, type Rule } from '../server/domain/pricing.ts';
import { settle, startCheckout } from '../server/domain/payments.ts';
import { reconcileCommission } from '../server/domain/commission.ts';
import { dispatch, processEvents, upkeep } from '../server/messaging/jobs.ts';
import { setHttp } from '../server/integrations/registry.ts';
import { encryptPayload, isPushEndpoint, vapidHeader } from '../server/integrations/push.ts';
import { verifyStripeSignature } from '../server/integrations/payments.ts';
import router from '../server/api/router.ts';

type Json = Record<string, any>;
const ORIGIN = 'http://localhost:3457';
const SECRET = 'test-automation-secret-0123456789abcdef';
const ENV: Record<string, string> = {
  APP_ENV: 'demo', APP_ORIGINS: ORIGIN, AUTOMATION_SECRET: SECRET, STRIPE_SECRET_KEY: 'stripe-key-for-tests', STRIPE_WEBHOOK_SECRET: 'webhook-secret-for-tests',
  PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_WEBHOOK_ID: 'wh', EMAIL_API_KEY: 'mail-key', EMAIL_FROM: 'TC Tacos <test@example.com>',
};
const saved: Record<string, string | undefined> = {};
let demo: Db, live: Db, server: Server, base: string, creds: DemoCredential[];
const cookies: Record<string, string> = {};

async function api(path: string, o: { method?: string; body?: unknown; as?: string; origin?: string | null; headers?: Record<string, string>; raw?: string } = {}): Promise<{ status: number; body: Json; cookie: string }> {
  const method = o.method ?? (o.body !== undefined || o.raw !== undefined ? 'POST' : 'GET');
  const headers: Record<string, string> = { ...o.headers };
  if (method !== 'GET' && o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (o.body !== undefined || o.raw !== undefined) headers['content-type'] = 'application/json';
  if (o.as) headers.cookie = cookies[o.as] ?? o.as;
  const r = await fetch(base + path, { method, headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)) });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : {}, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
async function ok(path: string, o: Parameters<typeof api>[1] = {}): Promise<Json> {
  const r = await api(path, o);
  assert.ok(r.status < 300, `${path}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
async function refused(path: string, status: number, reason: string | undefined, o: Parameters<typeof api>[1] = {}): Promise<Json> {
  const r = await api(path, o);
  assert.equal(r.status, status, `${path}: ${JSON.stringify(r.body)}`);
  if (reason) assert.equal(r.body.error.reason, reason);
  return r.body;
}
const one = async <T = Json>(db: Db, sql: string, p: unknown[] = []): Promise<T> => (await db.query<T & Record<string, unknown>>(sql, p))[0] as T;

before(async () => {
  for (const [k, v] of Object.entries(ENV)) { saved[k] = process.env[k]; process.env[k] = v; }
  demo = await createPgliteDb(); live = await createPgliteDb();
  for (const [db, env] of [[demo, 'demo'], [live, 'live']] as const) { await migrate(db); await initDatabaseEnvironment(db, env); await seedCatalog(db); }
  creds = (await provisionDemo(demo)).credentials;
  await demo.query('update app.booking_policy set instant_booking = false where id');   // manual-quote tests; the instant-booking tests switch it on
  server = createServer((req, res) => { void router(req as never, res as never); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  useDatabase(demo);
  setHttp(async (url) => { throw new Error(`A test tried to call ${String(url)}`); });
  for (const [who, email] of Object.entries({ owner: 'owner@', admin: 'admin@', staff: 'staff.marco@', ana: 'ana.rivera@', ben: 'ben.carter@', agency: 'agency@' })) {
    const c = creds.find((x) => x.email.startsWith(email))!;
    cookies[who] = (await api('/api/auth/login', { body: { email: c.email, password: c.password } })).cookie;
    assert.ok(cookies[who], `${who} signs in`);
  }
});
after(async () => {
  setHttp(null); useDatabase(null); server.close();
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  await demo.close(); await live.close();
});

let n = 0;
const key = () => `test-key-${String(++n).padStart(12, '0')}`;
/** A free weekday far from the seeded demo events. */
const freeDate = (offset: number) => { let d = addDays(today(), offset); while (weekday(d) === 6) d = addDays(d, 1); return d; };
const request = (date: string, over: Json = {}): Json => ({
  submissionKey: key(), contact: { name: 'Test Person (Demo)', email: `person${n}@demo.tctacos.invalid`, phone: '509-555-0199', language: 'en', textsOk: true },
  event: { type: 'birthday', date, startTime: '17:00', durationMinutes: 180, guests: 60, city: 'Kennewick', address: '1 Test Way' },
  packageId: 'backyard-fiesta', menuItems: [], message: 'Hello', dietary: '', ...over,
});
async function signIn(link: string): Promise<string> {
  const r = await api('/api/portal/link', { body: { token: link.split('#t=')[1] } });
  assert.equal(r.status, 200);
  return r.cookie;
}
/** Request -> sent quote. Returns everything the later steps need. */
async function quoted(date: string, over: Json = {}) {
  const slug = (await one<{ slug: string }>(demo, 'select slug from app.packages order by sort_order limit 1')).slug;
  const sent = await ok('/api/requests', { body: request(date, { packageId: slug, ...over }) });
  const customer = await signIn(sent.demoLink);
  const row = await one<{ id: string }>(demo, 'select id from app.customer_requests where request_no = $1', [sent.requestNo]);
  const detail = await ok(`/api/manager/requests?id=${row.id}`, { as: 'admin' });
  const s = detail.suggestion, r = detail.request;
  const q = await ok('/api/manager/quotes', { as: 'admin', body: {
    requestId: row.id, lines: s.lines, depositCents: s.depositCents, balanceDueOn: s.balanceDueOn, message: 'Looking forward to it!', notes: null,
    event: { type: r.eventType, date: r.eventDate, startTime: r.startTime.slice(0, 5), durationMinutes: r.durationMinutes, guests: r.guests, venueName: null, address: r.address, city: r.city } } });
  return { customer, requestNo: sent.requestNo as number, requestId: row.id, quoteId: q.quoteId as string };
}
async function accepted(date: string, over: Json = {}) {
  const x = await quoted(date, over);
  await ok('/api/manager/quotes', { method: 'PATCH', as: 'admin', body: { id: x.quoteId, action: 'send' } });
  const { bookingId } = await ok('/api/portal/quote', { as: x.customer, body: { id: x.quoteId, action: 'accept' } });
  return { ...x, bookingId: bookingId as string };
}
async function sign(x: { customer: string; bookingId: string }) {
  const p = await ok('/api/portal', { as: x.customer });
  const c = p.contracts.find((k: Json) => k.bookingId === x.bookingId);
  await ok('/api/portal/agreement', { as: x.customer, body: { id: c.id, name: 'Test Person', agree: true, sha256: c.sha256 } });
}
async function paid(date: string) {
  const x = await accepted(date);
  await sign(x);
  const { paymentId } = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId: x.bookingId, kind: 'deposit', language: 'en' } });
  await ok('/api/demo/checkout', { as: x.customer, body: { paymentId, outcome: 'succeeded' } });
  return { ...x, paymentId: paymentId as string };
}

test('the whole journey: request, quote, agreement, deposit, booking, commission, messages', async () => {
  const date = freeDate(90);
  const before = await ok('/api/agency/earnings', { as: 'agency' });
  const day = async () => (await ok(`/api/availability?from=${date}&to=${date}`)).days[0].state;
  assert.equal(await day(), 'open');

  const x = await quoted(date);
  const inbox = await ok('/api/manager/requests', { as: 'admin' });
  assert.ok(inbox.requests.some((r: Json) => r.id === x.requestId), 'Tony sees the request');
  const alerts = await ok('/api/manager/notifications', { as: 'owner' });
  assert.ok(alerts.notifications.some((a: Json) => a.link === `/manager#/requests/${x.requestId}`), 'and is notified');
  let portal = await ok('/api/portal', { as: x.customer });
  assert.equal(portal.requests.length, 1);
  assert.equal(portal.quotes.length, 0, 'drafts stay private');
  await refused('/api/portal/quote', 404, undefined, { as: x.customer, body: { id: x.quoteId, action: 'accept' } });

  await ok('/api/manager/quotes', { method: 'PATCH', as: 'admin', body: { id: x.quoteId, action: 'send' } });
  portal = await ok('/api/portal', { as: x.customer });
  assert.equal(portal.quotes[0].totalCents, 100000);
  assert.equal(portal.quotes[0].notes, undefined, 'internal notes are never sent');

  const { bookingId } = await ok('/api/portal/quote', { as: x.customer, body: { id: x.quoteId, action: 'accept' } });
  assert.equal((await ok('/api/portal/quote', { as: x.customer, body: { id: x.quoteId, action: 'accept' } })).bookingId, bookingId, 'pressing twice is harmless');
  portal = await ok('/api/portal', { as: x.customer });
  assert.equal(portal.bookings[0].depositBlocker, 'agreement_required');
  await refused('/api/portal/checkout', 409, 'agreement_required', { as: x.customer, body: { bookingId, kind: 'deposit', language: 'en' } });
  const contract = portal.contracts[0];
  assert.match(contract.body, /DEMO TEXT[\s\S]*\$1,000/);
  assert.doesNotMatch(contract.body, /\{\w+\}/, 'every blank is filled');
  await refused('/api/portal/agreement', 409, 'agreement_changed', { as: x.customer, body: { id: contract.id, name: 'Test Person', agree: true, sha256: '0'.repeat(64) } });
  await sign({ customer: x.customer, bookingId });

  const co = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId, kind: 'deposit', language: 'en' } });
  assert.equal(co.url, `/portal#/pay/${co.paymentId}`);
  assert.equal((await ok('/api/portal/checkout', { as: x.customer, body: { bookingId, kind: 'deposit', language: 'en' } })).paymentId, co.paymentId, 'the open payment page is reused');
  await refused('/api/demo/checkout', 404, undefined, { as: 'ana', body: { paymentId: co.paymentId, outcome: 'succeeded' } });
  assert.equal((await ok('/api/demo/checkout', { as: x.customer, body: { paymentId: co.paymentId, outcome: 'succeeded' } })).result, 'applied');
  assert.equal((await ok('/api/demo/checkout', { as: x.customer, body: { paymentId: co.paymentId, outcome: 'succeeded' } })).result, 'duplicate');

  portal = await ok('/api/portal', { as: x.customer });
  assert.equal(portal.bookings[0].status, 'confirmed');
  assert.equal(portal.bookings[0].paidCents, 20000);
  assert.equal(portal.bookings[0].balanceCents, 80000);
  const cal = await ok(`/api/manager/calendar?from=${date}&to=${date}`, { as: 'admin' });
  assert.equal(cal.events.length, 1);
  assert.ok(cal.events[0].truck, 'a truck is assigned');
  assert.equal(cal.days[0].used, 1);
  const pays = await ok('/api/manager/payments', { as: 'admin' });
  assert.ok(pays.payments.some((p: Json) => p.id === co.paymentId && p.status === 'succeeded'));
  assert.ok(pays.owed.some((b: Json) => b.id === bookingId), 'the balance is still owed');

  const ledger = await demo.query(`select * from app.commission_entries where booking_id = $1`, [bookingId]);
  assert.equal(ledger.length, 1);
  assert.deepEqual([ledger[0].amount_cents, ledger[0].status], [5000, 'simulated']);
  const after = await ok('/api/agency/earnings', { as: 'agency' });
  assert.equal(after.totals.netCents, before.totals.netCents + 5000);
  assert.doesNotMatch(JSON.stringify(after), /Test Person|@demo|509-/, 'the agency never sees customer details');
  assert.deepEqual((await ok('/api/manager/commissions', { as: 'owner' })).totals, after.totals, 'both sides see the same numbers');

  const outbox = (await ok('/api/manager/notifications?outbox=1', { as: 'admin' })).outbox as Json[];
  const mine = outbox.filter((m) => m.name === 'Test Person (Demo)');
  for (const t of ['customer.request_received', 'customer.quote_sent', 'customer.booking_confirmed']) {
    const m = mine.find((k) => k.template === t && k.channel === 'email');
    assert.equal(m?.status, 'simulated', `${t} is in the test outbox`);
    assert.doesNotMatch(m!.body, /\{(?!portal_link)\w+\}/);
  }
  const reminders = mine.filter((m) => m.template === 'customer.event_reminder' && m.channel === 'email');
  assert.deepEqual(reminders.map((m) => m.scheduledFor).sort(), [localInstant(addDays(date, -7), '09:00'), localInstant(addDays(date, -1), '09:00')]);
  assert.ok(reminders.every((m) => m.status === 'pending'));
  assert.equal((await one<{ status: string }>(demo, 'select status from app.calendar_syncs where booking_id = $1', [bookingId])).status, 'simulated');
  assert.equal((await one<{ c: number }>(demo, `select count(*)::int as c from app.automation_events where status <> 'delivered' and status <> 'skipped'`)).c, 0);
});

test('instant booking: priced, held, signed, paid and confirmed with no manual quote; one commission; messages and reminders', async () => {
  await demo.query('update app.booking_policy set instant_booking = true where id');
  try {
    const date = freeDate(60), body = request(date, { packageId: 'backyard-fiesta' });
    assert.equal((await ok(`/api/availability?from=${date}&to=${date}`)).rules.instantBooking, true);
    const est = await ok('/api/estimate', { body: { packageId: 'backyard-fiesta', guests: 60, date, city: 'Kennewick', durationMinutes: 180 } });
    assert.equal(est.instant, true, 'the planner can promise a final price');
    const beforeUsed = (await ok(`/api/manager/calendar?from=${date}&to=${date}`, { as: 'admin' })).days[0].used;
    const sent = await api('/api/requests', { body });
    assert.equal(sent.status, 201);
    assert.equal(sent.body.instant, true);
    assert.ok(sent.body.next, 'a new customer goes straight on to sign and pay');
    assert.equal((await api('/api/requests', { body })).body.instant, true, 'sending twice is harmless');
    const customer = await signIn(sent.body.next);
    let portal = await ok('/api/portal', { as: customer });
    assert.equal(portal.bookings.length, 1, 'one booking, even after a double send');
    const b = portal.bookings[0];
    assert.deepEqual([b.status, b.totalCents, b.depositCents], ['pending_review', est.estimate.totalCents, 20000]);
    assert.equal(b.totalCents - b.depositCents, est.estimate.totalCents - 20000, 'total, deposit and balance shown before checkout');
    const row = await one<Json>(demo, 'select * from app.bookings where id = $1', [b.id]);
    assert.equal(row.booked_instantly, true);
    assert.equal((await demo.query(`select 1 from app.reservation_holds where booking_id = $1 and status = 'active'`, [b.id])).length, 1, 'a truck is held during checkout');
    const q = await one<Json>(demo, 'select * from app.quotes where id = $1', [row.quote_id]);
    assert.equal(q.status, 'accepted');
    assert.equal(Number((await one<Json>(demo, 'select sum(line_total_cents)::int as s from app.quote_lines where quote_id = $1', [q.id])).s), q.subtotal_cents);
    assert.equal((await ok('/api/manager/calendar?from=' + date + '&to=' + date, { as: 'admin' })).days[0].used, beforeUsed + 1, 'the held truck counts against capacity at once');
    // Failed payment first: nothing confirmed, can retry.
    await refused('/api/portal/checkout', 409, 'agreement_required', { as: customer, body: { bookingId: b.id, kind: 'deposit', language: 'en' } });
    await sign({ customer, bookingId: b.id });
    const fail = await ok('/api/portal/checkout', { as: customer, body: { bookingId: b.id, kind: 'deposit', language: 'en' } });
    await ok('/api/demo/checkout', { as: customer, body: { paymentId: fail.paymentId, outcome: 'failed' } });
    assert.equal((await one<Json>(demo, 'select status from app.bookings where id = $1', [b.id])).status, 'pending_review', 'a declined card confirms nothing');
    const pay = await ok('/api/portal/checkout', { as: customer, body: { bookingId: b.id, kind: 'deposit', language: 'en' } });
    assert.notEqual(pay.paymentId, fail.paymentId);
    assert.equal((await ok('/api/demo/checkout', { as: customer, body: { paymentId: pay.paymentId, outcome: 'succeeded' } })).result, 'applied');
    assert.equal((await ok('/api/demo/checkout', { as: customer, body: { paymentId: pay.paymentId, outcome: 'succeeded' } })).result, 'duplicate', 'a duplicate payment notice counts once');
    portal = await ok('/api/portal', { as: customer });
    assert.deepEqual([portal.bookings[0].status, portal.bookings[0].paidCents], ['confirmed', 20000]);
    const cal = await ok(`/api/manager/calendar?from=${date}&to=${date}`, { as: 'admin' });
    assert.ok(cal.events.some((e: Json) => e.id === b.id && e.truck), 'on the Manager calendar with a truck');
    assert.ok((await ok('/api/manager/payments', { as: 'admin' })).payments.some((p: Json) => p.id === pay.paymentId && p.status === 'succeeded'));
    const ledger = await demo.query<{ amount_cents: number }>('select amount_cents from app.commission_entries where booking_id = $1', [b.id]);
    assert.deepEqual(ledger.map((e) => e.amount_cents), [5000], 'exactly one $50 commission');
    const outbox = ((await ok('/api/manager/notifications?outbox=1', { as: 'admin' })).outbox as Json[]).filter((m) => m.name === 'Test Person (Demo)' && m.channel === 'email');
    const mine = outbox.filter((m) => m.bookingNo === undefined || true);
    assert.ok(mine.some((m) => m.template === 'customer.instant_booking'), 'the instant-booking email');
    assert.ok(mine.some((m) => m.template === 'customer.booking_confirmed'), 'the existing confirmation');
    assert.ok(mine.some((m) => m.template === 'customer.event_reminder'), 'and the existing reminders');
    // Refund: the commission reverses once.
    assert.equal((await api('/api/manager/payments', { as: 'owner', body: { action: 'refund', key: key(), paymentId: pay.paymentId, amountCents: 20000, reason: 'Test' } })).status, 201);
    assert.deepEqual((await demo.query<{ kind: string }>('select kind from app.commission_entries where booking_id = $1 order by entry_no', [b.id])).map((e) => e.kind), ['earned', 'reversal']);
  } finally { await demo.query('update app.booking_policy set instant_booking = false where id'); }
});

test('instant booking: holds expire and free the truck; the last truck goes to one of two simultaneous customers; special events stay manual', async () => {
  await demo.query('update app.booking_policy set instant_booking = true where id');
  const [{ max_events_per_day: max }] = await demo.query<{ max_events_per_day: number }>('select max_events_per_day from app.business_settings where id');
  try {
    const date = freeDate(70);
    // Abandoned checkout: the hold expires, the truck is free again and the team is told once.
    const a = await ok('/api/requests', { body: request(date) });
    assert.equal(a.instant, true);
    const held = await one<Json>(demo, `select b.id, b.booking_no from app.bookings b join app.customer_requests r on r.id = b.request_id where r.request_no = $1`, [a.requestNo]);
    await demo.query(`update app.reservation_holds set created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' where booking_id = $1`, [held.id]);
    await upkeep(demo);
    assert.equal((await demo.query(`select 1 from app.reservation_holds where booking_id = $1 and status = 'active'`, [held.id])).length, 0);
    assert.match(String((await one<Json>(demo, 'select attention from app.bookings where id = $1', [held.id])).attention), /not paid in time/);
    assert.equal((await ok(`/api/manager/calendar?from=${date}&to=${date}`, { as: 'admin' })).days[0].used, 0, 'an expired hold takes no capacity');
    // One truck left, two customers at the same moment: one reservation, one "choose another date".
    await demo.query('update app.business_settings set max_events_per_day = 1 where id');
    const both = await Promise.all([api('/api/requests', { body: request(date) }), api('/api/requests', { body: request(date) })]);
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 422]);
    const lost = both.find((r) => r.status === 422)!;
    assert.ok(lost.body.error.details.some((d: Json) => d.field === 'event.date'), 'the second customer is asked for another date');
    assert.equal((await demo.query(`select 1 from app.reservation_holds where event_date = $1 and status = 'active'`, [date])).length, 1);
    await demo.query('update app.business_settings set max_events_per_day = $1 where id', [max]);
    // Special events keep the manual quote: no package, outside the area, or instant booking switched off.
    const special = await ok('/api/requests', { body: request(freeDate(75), { packageId: null }) });
    assert.equal(special.instant, false);
    const far = request(freeDate(75)); far.event.city = 'Spokane';
    assert.equal((await ok('/api/requests', { body: far })).instant, false);
    assert.equal((await ok('/api/estimate', { body: { packageId: null, guests: 60, date: freeDate(75), city: 'Kennewick' } })).instant, false);
    const manual = await one<Json>(demo, 'select status from app.customer_requests where request_no = $1', [special.requestNo]);
    assert.equal(manual.status, 'received', 'Tony quotes it as before');
    // A returning email is booked too, but continues through the emailed link only.
    const known = request(freeDate(76)); known.contact = { ...known.contact, email: 'ben.carter@demo.tctacos.invalid' };
    const k = await ok('/api/requests', { body: known });
    assert.deepEqual([k.instant, k.next], [true, undefined]);
    await demo.query('update app.booking_policy set instant_booking = false where id');
    assert.equal((await ok('/api/requests', { body: request(freeDate(77)) })).instant, false, 'off means every request goes to Tony');
    assert.equal((await ok(`/api/availability?from=${today()}&to=${today()}`)).rules.instantBooking, false);
  } finally {
    await demo.query('update app.business_settings set max_events_per_day = $1 where id', [max]);
    await demo.query('update app.booking_policy set instant_booking = false where id');
  }
});

test('instant booking: live stays off without approved per-guest prices, even when switched on', async () => {
  await inLive(async () => {
    await live.query('update app.booking_policy set instant_booking = true, requests_enabled = true where id');
    try {
      const est = await ok('/api/estimate', { body: { packageId: 'backyard-fiesta', guests: 60, date: freeDate(80), city: 'Kennewick' } });
      assert.equal(est.instant, false, 'no guest pricing rule: the price is not final, so Tony quotes');
    } finally { await live.query('update app.booking_policy set instant_booking = false, requests_enabled = false where id'); }
  });
});

test('requests: validated, limited to open dates, never sent twice', async () => {
  const good = request(freeDate(95));
  const a = await api('/api/requests', { body: good }), b = await api('/api/requests', { body: good });
  assert.deepEqual([a.status, b.status], [201, 200]);
  assert.equal(a.body.requestNo, b.body.requestNo);
  const bad = async (over: Json, field: string) => {
    const r = await refused('/api/requests', 422, undefined, { body: over });
    assert.ok(r.error.details.some((d: Json) => d.field === field), JSON.stringify(r.error.details));
  };
  await bad({ ...request(addDays(today(), 1)) }, 'event.date');
  await bad({ ...request(addDays(today(), 400)) }, 'event.date');
  await bad({ ...request(addDays(today(), -1)) }, 'event.date');
  const few = request(freeDate(95)); few.event.guests = 5; await bad(few, 'event.guests');
  const bot = request(freeDate(95)); bot.website = 'x'; await bad(bot, 'website');
  const odd = request(freeDate(95)); odd.contact.phone = '12'; await bad(odd, 'contact.phone');
  await refused('/api/requests', 403, 'origin_not_allowed', { body: request(freeDate(95)), origin: 'https://evil.example' });
  // A known email never changes the saved contact details, and the answer does not reveal it.
  const known = request(freeDate(95)); known.contact = { ...known.contact, name: 'Somebody Else', email: 'ana.rivera@demo.tctacos.invalid' };
  const knownAnswer = await ok('/api/requests', { body: known });
  assert.deepEqual(Object.keys(knownAnswer).filter((k) => k !== 'next' && k !== 'bookingNo').sort(), ['demoLink', 'instant', 'requestNo']);
  if (knownAnswer.instant) assert.equal(knownAnswer.next, undefined, 'a returning email never continues straight into that customer\'s events');
  assert.equal((await one<{ full_name: string }>(demo, `select full_name from app.customers where email = 'ana.rivera@demo.tctacos.invalid'`)).full_name, 'Ana Rivera (Demo Customer)');
});

test('availability: closures, paused bookings and full days reach the public calendar at once', async () => {
  const d = freeDate(120), state = async () => (await ok(`/api/availability?from=${d}&to=${d}`)).days[0].state;
  const block = await ok('/api/manager/resources', { as: 'admin', body: { scope: 'business', kind: 'closed', from: d, to: d, reason: 'Family day' } });
  assert.equal(await state(), 'closed');
  assert.doesNotMatch(JSON.stringify(await ok(`/api/availability?from=${d}&to=${d}`)), /Family day/, 'reasons stay private');
  await ok(`/api/manager/resources?id=${block.id}`, { method: 'DELETE', as: 'admin' });
  assert.equal(await state(), 'open');
  const trucks = (await ok('/api/manager/resources', { as: 'admin' })).trucks as Json[];
  const ids: string[] = [];
  for (const t of trucks.slice(0, 2)) ids.push((await ok('/api/manager/resources', { as: 'admin', body: { scope: 'truck', targetId: t.id, kind: 'maintenance', from: d, to: d } })).id);
  assert.equal(await state(), 'open', 'one truck left, capacity one');
  ids.push((await ok('/api/manager/resources', { as: 'admin', body: { scope: 'truck', targetId: trucks[2].id, kind: 'maintenance', from: d, to: d } })).id);
  assert.equal(await state(), 'closed');
  for (const i of ids) await ok(`/api/manager/resources?id=${i}`, { method: 'DELETE', as: 'admin' });

  await demo.query(`update app.business_settings set operating_status = 'paused' where id`);
  assert.equal(await state(), 'closed');
  await refused('/api/requests', 422, undefined, { body: request(d) });
  await demo.query(`update app.business_settings set operating_status = 'accepting' where id`);
  await ok('/api/manager/policy', { method: 'PATCH', as: 'admin', body: { requestsEnabled: false } });
  await refused('/api/requests', 503, 'requests_disabled', { body: request(d) });
  await ok('/api/manager/policy', { method: 'PATCH', as: 'admin', body: { requestsEnabled: true } });
});

test('conflicts: the fourth event on a day is refused, and two checkouts cannot share a truck', async () => {
  const date = freeDate(130);
  const four = [await quoted(date), await quoted(date), await quoted(date), await quoted(date)];
  for (const x of four) await ok('/api/manager/quotes', { method: 'PATCH', as: 'admin', body: { id: x.quoteId, action: 'send' } });
  const results = await Promise.all(four.map((x) => api('/api/portal/quote', { as: x.customer, body: { id: x.quoteId, action: 'accept' } })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 409]);
  assert.equal(results.find((r) => r.status === 409)!.body.error.reason, 'date_full');
  assert.equal((await ok(`/api/availability?from=${date}&to=${date}`)).days[0].state, 'full');
  const holds = await demo.query<{ truck_id: string }>(`select truck_id from app.reservation_holds where event_date = $1 and status = 'active'`, [date]);
  assert.equal(new Set(holds.map((h) => h.truck_id)).size, 3, 'three different trucks');
  // Unpaid holds expire and give the date back.
  await demo.query(`update app.reservation_holds set created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' where event_date = $1`, [date]);
  assert.equal((await upkeep(demo)).holdsExpired, 3);
  assert.equal((await ok(`/api/availability?from=${date}&to=${date}`)).days[0].state, 'open');
});

test('a late deposit is never lost: no truck left means Tony is asked', async () => {
  const date = freeDate(140), x = await accepted(date);
  await sign(x);
  const { paymentId } = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId: x.bookingId, kind: 'deposit', language: 'en' } });
  await demo.query(`update app.reservation_holds set created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' where booking_id = $1`, [x.bookingId]);
  const closed = await ok('/api/manager/resources', { as: 'admin', body: { scope: 'business', kind: 'closed', from: date, to: date } });
  await ok('/api/demo/checkout', { as: x.customer, body: { paymentId, outcome: 'succeeded' } });
  const b = await one(demo, 'select status, attention from app.bookings where id = $1', [x.bookingId]);
  assert.equal(b.status, 'pending_review');
  assert.match(b.attention, /deposit is paid/);
  assert.equal((await demo.query('select 1 from app.commission_entries where booking_id = $1', [x.bookingId])).length, 0, 'no commission until it is confirmed');
  await ok(`/api/manager/resources?id=${closed.id}`, { method: 'DELETE', as: 'admin' });
  await ok('/api/manager/bookings', { method: 'PATCH', as: 'admin', body: { id: x.bookingId, action: 'confirm' } });
  assert.equal((await demo.query('select 1 from app.commission_entries where booking_id = $1', [x.bookingId])).length, 1);
});

test('failed and declined payments leave the booking unpaid and can be retried', async () => {
  const x = await accepted(freeDate(145));
  await sign(x);
  const first = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId: x.bookingId, kind: 'deposit', language: 'es' } });
  await ok('/api/demo/checkout', { as: x.customer, body: { paymentId: first.paymentId, outcome: 'failed' } });
  let b = (await ok('/api/portal', { as: x.customer })).bookings[0];
  assert.deepEqual([b.status, b.paidCents, b.depositBlocker], ['pending_review', 0, null]);
  const second = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId: x.bookingId, kind: 'deposit', language: 'es' } });
  assert.notEqual(second.paymentId, first.paymentId);
  await ok('/api/demo/checkout', { as: x.customer, body: { paymentId: second.paymentId, outcome: 'succeeded' } });
  b = (await ok('/api/portal', { as: x.customer })).bookings[0];
  assert.equal(b.status, 'confirmed');
});

test('refunds: partial keeps the commission, full reverses it once; repeated clicks are harmless', async () => {
  const x = await paid(freeDate(150)), k1 = key(), k2 = key();
  const refund = (amountCents: number, k: string) => api('/api/manager/payments', { as: 'owner', body: { action: 'refund', key: k, paymentId: x.paymentId, amountCents, reason: 'Test' } });
  assert.equal((await refund(25000, key())).body.error.reason, 'over_refund');
  const a = await refund(5000, k1), again = await refund(5000, k1);
  assert.equal(a.status, 201); assert.equal(a.body.refundId, again.body.refundId);
  const entries = () => demo.query<{ kind: string; amount_cents: number }>('select kind, amount_cents from app.commission_entries where booking_id = $1 order by entry_no', [x.bookingId]);
  assert.equal((await entries()).length, 1);
  assert.equal((await refund(15000, k2)).status, 201);
  assert.deepEqual(await entries(), [{ kind: 'earned', amount_cents: 5000 }, { kind: 'reversal', amount_cents: -5000 }]);
  assert.equal((await refund(1, key())).body.error.reason, 'over_refund');
  // The provider's own refund notification arrives later: already counted.
  assert.equal(await settle(demo, 'simulated', { id: 'evt-refund-1', type: 'charge.refunded', outcome: 'refunded', paymentId: x.paymentId, reference: null, amountCents: 20000 }, 't'), 'ignored');
  const b = await ok(`/api/manager/bookings?id=${x.bookingId}`, { as: 'admin' });
  assert.equal(b.paidCents, 0);
  assert.equal((await reconcileCommission(demo, true, 't')).repaired, 0, 'the ledger already agrees');
});

test('payment events: wrong amount, unknown payment and replays never confirm a booking', async () => {
  const x = await accepted(freeDate(155));
  await sign(x);
  const { paymentId } = await ok('/api/portal/checkout', { as: x.customer, body: { bookingId: x.bookingId, kind: 'deposit', language: 'en' } });
  const e = { type: 't', outcome: 'succeeded' as const, reference: 'sim_x' };
  assert.equal(await settle(demo, 'simulated', { ...e, id: 'evt-a', paymentId, amountCents: 100 }, 't'), 'ignored');
  assert.equal(await settle(demo, 'simulated', { ...e, id: 'evt-b', paymentId: '00000000-0000-4000-8000-000000000000', amountCents: 20000 }, 't'), 'unmatched');
  assert.equal(await settle(demo, 'stripe', { ...e, id: 'evt-c', paymentId, amountCents: 20000 }, 't'), 'unmatched', 'another provider cannot settle it');
  assert.equal((await one(demo, 'select status from app.bookings where id = $1', [x.bookingId])).status, 'pending_review');
  const both = await Promise.all([settle(demo, 'simulated', { ...e, id: 'evt-d', paymentId, amountCents: 20000 }, 't'), settle(demo, 'simulated', { ...e, id: 'evt-e', paymentId, amountCents: 20000 }, 't')]);
  assert.deepEqual(both.sort(), ['applied', 'ignored']);
  assert.equal((await demo.query(`select 1 from app.commission_entries where booking_id = $1`, [x.bookingId])).length, 1);
});

test('bookings: move, assign crew, cancel; reminders follow', async () => {
  const x = await paid(freeDate(160)), to = freeDate(170);
  const change = (body: Json) => api('/api/manager/bookings', { method: 'PATCH', as: 'admin', body: { id: x.bookingId, ...body } });
  assert.equal((await change({ action: 'reschedule', date: to, startTime: '12:00', durationMinutes: 240 })).status, 200);
  const open = await ok(`/api/availability?from=${freeDate(160)}&to=${freeDate(160)}`);
  assert.equal(open.days[0].state, 'open');
  const staff = (await ok('/api/manager/resources', { as: 'admin' })).staff.find((s: Json) => s.fullName.startsWith('Marco'));
  assert.equal((await change({ action: 'assign', staffIds: [staff.id] })).status, 200);
  const shifts = (await ok('/api/staff/schedule', { as: 'staff' })).shifts as Json[];
  const shift = shifts.find((s) => s.eventDate === to)!;
  assert.ok(shift, 'the crew member sees the shift');
  assert.equal(shift.totalCents, undefined, 'without money');
  const off = await ok('/api/manager/resources', { as: 'admin', body: { scope: 'staff', targetId: staff.id, kind: 'time_off', from: to, to } });
  assert.equal(off.affected.length, 1, 'the clash is shown');
  const pending = () => demo.query<{ status: string }>(`select status from app.notifications where booking_id = $1 and template = 'customer.event_reminder' and channel = 'email' and status = 'pending'`, [x.bookingId]);
  assert.equal((await pending()).length, 2, 'only the new date');
  assert.equal((await change({ action: 'cancel', reason: 'Customer asked' })).status, 200);
  assert.equal((await pending()).length, 0);
  assert.equal((await one(demo, 'select status from app.calendar_syncs where booking_id = $1', [x.bookingId])).status, 'removed');
  assert.equal((await ok(`/api/availability?from=${to}&to=${to}`)).days[0].state, 'open');
  assert.equal((await change({ action: 'confirm' })).status, 409);
});

test('manual payments: no overpayment, the same click counts once, commission once', async () => {
  const x = await accepted(freeDate(165)), k = key();
  const pay = (amountCents: number, kk: string, kind = 'deposit') => api('/api/manager/payments', { as: 'admin', body: { action: 'record', key: kk, bookingId: x.bookingId, kind, amountCents, method: 'cash' } });
  const [a, b] = [await pay(20000, k), await pay(20000, k)];
  assert.equal(a.body.paymentId, b.body.paymentId);
  assert.equal((await one(demo, 'select status from app.bookings where id = $1', [x.bookingId])).status, 'confirmed');
  assert.equal((await pay(90000, key(), 'balance')).body.error.reason, 'over_balance');
  assert.equal((await pay(80000, key(), 'balance')).status, 201);
  assert.equal((await demo.query(`select 1 from app.commission_entries where booking_id = $1`, [x.bookingId])).length, 1);
});

test('commission settlement: owner records a hand payment once; failed and voided make it owed again', async () => {
  const x = await accepted(freeDate(185));
  await ok('/api/manager/payments', { as: 'admin', body: { action: 'record', key: key(), bookingId: x.bookingId, kind: 'deposit', amountCents: 20000, method: 'cash' } });
  const d0 = await ok('/api/manager/commissions', { as: 'owner' });
  const xNo = Number((await one(demo, 'select booking_no from app.bookings where id = $1', [x.bookingId])).booking_no);
  const mine = (d0.settlement as Json[]).find((e) => Number(e.bookingNo) === xNo)!;
  assert.equal(mine.settlement, 'outstanding');
  const entryNo = mine.entryNo as number, today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());  // business date, as the Manager sends it
  const pay = (o: Json, as = 'owner') => api('/api/manager/commissions', { as, body: { entryNos: [entryNo], amountCents: 5000, method: 'paypal', reference: 'DEMO-PP-' + entryNo, paidOn: today, ...o } });
  assert.equal((await pay({}, 'admin')).body.error.reason, 'owner_only');
  assert.equal((await pay({ amountCents: 4000 })).body.error.reason, 'amount_mismatch');
  assert.equal((await pay({ paidOn: '2999-01-01' })).body.error.reason, 'future_date');
  const first = await pay({});
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal((await pay({ reference: 'OTHER-' + entryNo })).body.error.reason, 'not_outstanding', 'no second settlement of the same commission');
  const d1 = await ok('/api/manager/commissions', { as: 'owner' });
  assert.equal((d1.settlement as Json[]).find((e) => e.entryNo === entryNo)!.settlement, 'paid');
  const rec = (d1.payouts as Json[]).find((p) => p.no === first.body.payoutNo)!;
  assert.equal(rec.verification, 'simulated', 'the demo never claims a real or verified transfer');
  assert.ok(rec.recordedBy);
  // The agency sees the same record, without customer details.
  const ag = await ok('/api/agency/earnings', { as: 'agency' });
  assert.ok((ag.payouts as Json[]).some((p) => p.no === first.body.payoutNo));
  assert.doesNotMatch(JSON.stringify(ag), /@demo\.tctacos\.invalid|Demo Customer/);
  // The same reference cannot be recorded twice, even for another commission.
  const y = await accepted(freeDate(190));
  await ok('/api/manager/payments', { as: 'admin', body: { action: 'record', key: key(), bookingId: y.bookingId, kind: 'deposit', amountCents: 20000, method: 'cash' } });
  const yNo = Number((await one(demo, 'select booking_no from app.bookings where id = $1', [y.bookingId])).booking_no);
  const other = ((await ok('/api/manager/commissions', { as: 'owner' })).settlement as Json[]).find((e) => Number(e.bookingNo) === yNo)!.entryNo as number;
  assert.equal((await pay({ entryNos: [other] })).status, 409, 'duplicate reference');
  // It bounced: owed again, then paid with a new reference.
  await refused('/api/manager/commissions', 422, undefined, { method: 'PATCH', as: 'owner', body: { payoutNo: first.body.payoutNo, status: 'failed', reason: '' } });
  await ok('/api/manager/commissions', { method: 'PATCH', as: 'owner', body: { payoutNo: first.body.payoutNo, status: 'failed', reason: 'PayPal returned it' } });
  assert.equal((await api('/api/manager/commissions', { method: 'PATCH', as: 'owner', body: { payoutNo: first.body.payoutNo, status: 'voided', reason: 'again' } })).body.error.reason, 'already_changed');
  const d2 = await ok('/api/manager/commissions', { as: 'owner' });
  assert.equal((d2.settlement as Json[]).find((e) => e.entryNo === entryNo)!.settlement, 'failed');
  const second = await pay({ reference: 'DEMO-PP2-' + entryNo, entryNos: [entryNo, other], amountCents: 10000 });
  assert.equal(second.status, 201, JSON.stringify(second.body));
  // Voided by mistake: both owed again; the database keeps the history.
  await ok('/api/manager/commissions', { method: 'PATCH', as: 'owner', body: { payoutNo: second.body.payoutNo, status: 'voided', reason: 'Entered twice by mistake' } });
  const d3 = await ok('/api/manager/commissions', { as: 'owner' });
  assert.deepEqual([entryNo, other].map((n) => (d3.settlement as Json[]).find((e) => e.entryNo === n)!.settlement), ['failed', 'outstanding']);
  assert.ok((await demo.query(`select 1 from app.audit_records where table_name = 'commission_payouts'`)).length >= 4, 'audit history');
  // The database itself refuses changing a recorded amount and refuses a 'manual' record in the demo.
  await assert.rejects(demo.query(`update app.commission_payouts set amount_cents = 1 where payout_no = $1`, [first.body.payoutNo]), /only be marked failed or voided/);
  await assert.rejects(demo.query(`insert into app.commission_payouts (amount_cents, method, reference, paid_on, verification, recorded_by) select 5000, 'cash', 'x', current_date, 'manual', id from app.users limit 1`), /verification does not match/);
});

test('access: every private endpoint refuses the wrong person', async () => {
  const managerPaths = ['home', 'calendar?from=2027-01-01&to=2027-01-02', 'requests', 'bookings', 'payments', 'messages', 'resources', 'policy', 'records?type=truck', 'notifications', 'integrations', 'push', 'reports', 'commissions'];
  for (const p of managerPaths) {
    assert.equal((await api(`/api/manager/${p}`)).status, 401, `${p} signed out`);
    for (const who of ['staff', 'ana', 'agency']) assert.equal((await api(`/api/manager/${p}`, { as: who })).status, 403, `${p} as ${who}`);
    await ok(`/api/manager/${p}`, { as: 'owner' });
    await ok(`/api/manager/${p}`, { as: 'admin' });
  }
  for (const who of ['owner', 'admin', 'staff', 'ana']) assert.equal((await api('/api/agency/earnings', { as: who })).status, 403);
  for (const who of ['owner', 'staff', 'agency']) assert.equal((await api('/api/portal', { as: who })).status, 403);
  // Ana cannot act on Ben's records.
  const benQuote = await one<{ id: string }>(demo, `select q.id from app.quotes q join app.customers c on c.id = q.customer_id where c.email like 'ben%'`);
  const benBooking = await one<{ id: string }>(demo, `select b.id from app.bookings b join app.customers c on c.id = b.customer_id where c.email like 'ben%'`);
  const benContract = await one<{ id: string; sha: string }>(demo, `select id, document_sha256 as sha from app.contracts where booking_id = $1`, [benBooking.id]);
  await refused('/api/portal/quote', 404, undefined, { as: 'ana', body: { id: benQuote.id, action: 'decline' } });
  await refused('/api/portal/checkout', 404, undefined, { as: 'ana', body: { bookingId: benBooking.id, kind: 'deposit', language: 'en' } });
  await refused('/api/portal/agreement', 404, undefined, { as: 'ana', body: { id: benContract.id, name: 'Ana Rivera', agree: true, sha256: benContract.sha } });
  assert.doesNotMatch(JSON.stringify(await ok('/api/portal', { as: 'ana' })), /Ben Carter|patio entrance/, 'no other customer, no internal notes');
  // Owner-only switches.
  await refused('/api/manager/integrations', 409, 'owner_only', { method: 'PATCH', as: 'admin', body: { provider: 'email', mode: 'disabled' } });
  await refused('/api/manager/commissions', 409, 'owner_only', { method: 'PATCH', as: 'admin', body: { isActive: false } });
});

test('database rules: the app role cannot write the ledger, links or payment events, whoever asks', async () => {
  const as = (role: string, sql: string) => demo.transaction(async (tx) => {
    await tx.query(`select set_config('app.role', $1, true), set_config('app.user_id', '', true), set_config('app.customer_id', '', true), set_config('app.staff_id', '', true)`, [role]);
    await tx.query('set local role app_user');
    return tx.query(sql);
  });
  for (const role of ['owner', 'admin', 'agency', 'customer']) {
    for (const sql of [`insert into app.commission_entries (booking_id, kind, amount_cents, status, reason) select id, 'earned', 1, 'simulated', 'x' from app.bookings limit 1`,
      `update app.commission_entries set amount_cents = 0`, `delete from app.commission_entries`, `update app.commission_terms set amount_cents = 1`,
      `select * from app.portal_links`, `insert into app.payment_events (provider, provider_event_id, event_type, outcome) values ('stripe', 'x', 'x', 'applied')`]) {
      await assert.rejects(as(role, sql), (e: { code?: string }) => e.code === '42501', `${role}: ${sql}`);
    }
  }
  for (const t of ['customers', 'bookings', 'payments', 'messages', 'customer_requests', 'quotes', 'contracts', 'notifications', 'booking_policy', 'integration_settings', 'commission_entries']) {
    assert.equal((await as('agency', `select 1 from app.${t}`)).length, 0, `agency reads nothing from ${t}`);
  }
  assert.ok((await as('agency', 'select 1 from app.commission_statement')).length > 0);
  assert.equal((await as('customer', 'select 1 from app.commission_statement')).length, 0);
  await assert.rejects(demo.query(`update app.commission_entries set amount_cents = 1`), /append-only/);
  await assert.rejects(demo.query(`update app.contracts set body = 'changed' where status = 'signed'`), /signed agreement/);
});

test('private links: work for days, can be withdrawn, never reveal who exists', async () => {
  const c = await one<{ id: string }>(demo, `select id from app.customers where email like 'carla%'`);
  const { link } = await ok('/api/manager/customer-link', { as: 'admin', body: { customerId: c.id } });
  const token = link.split('#t=')[1];
  assert.equal((await demo.query('select 1 from app.portal_links where token_hash = $1', [token])).length, 0, 'only a hash is stored');
  const cookie = await signIn(link);
  assert.equal((await ok('/api/portal', { as: cookie })).customer.fullName, 'Carla Gómez (Demo Customer)');
  await demo.query(`update app.portal_links set revoked_at = now() where customer_id = $1`, [c.id]);
  assert.equal((await api('/api/portal/link', { body: { token } })).status, 401);
  assert.deepEqual(await ok('/api/portal/request-link', { body: { email: 'nobody@example.invalid' } }), await ok('/api/portal/request-link', { body: { email: 'carla.gomez@demo.tctacos.invalid' } }));
});

test('messages and preferences: both directions, opt-outs respected', async () => {
  await ok('/api/portal/messages', { as: 'ben', body: { body: 'Can we move the truck?' } });
  const ben = await one<{ id: string }>(demo, `select id from app.customers where email like 'ben%'`);
  assert.ok((await ok('/api/manager/messages', { as: 'admin' })).conversations.find((c: Json) => c.customerId === ben.id).unread >= 1);
  await ok('/api/portal/preferences', { method: 'PATCH', as: 'ben', body: { language: 'es', preferences: [{ topic: 'messages', channel: 'email', enabled: false }] } });
  await ok('/api/manager/messages', { as: 'admin', body: { customerId: ben.id, body: 'Yes, no problem.' } });
  await ok('/api/manager/messages', { as: 'admin', body: { customerId: ben.id, body: 'Secret note', internal: true } });
  const p = await ok('/api/portal', { as: 'ben' });
  assert.equal(p.messages.at(-1).body, 'Yes, no problem.');
  assert.equal(p.customer.language, 'es');
  assert.equal((await demo.query(`select 1 from app.notifications where customer_id = $1 and template = 'customer.message'`, [ben.id])).length, 0);
  await ok('/api/manager/notifications', { method: 'PATCH', as: 'owner', body: { preferences: [{ topic: 'messages', channel: 'email', enabled: true }] } });
  await ok('/api/portal/messages', { as: 'ben', body: { body: 'Thanks!' } });
  assert.ok((await demo.query(`select 1 from app.notifications n join app.users u on u.id = n.user_id where u.role_code = 'owner' and n.template = 'team.message_received' and n.channel = 'email'`)).length > 0);
  await ok('/api/manager/notifications', { method: 'PATCH', as: 'owner', body: { readAll: true } });
  assert.equal((await ok('/api/manager/home', { as: 'owner' })).counts.notifications, 0);
});

test('settings: rules, promotions, agreement versions and wording change what happens next', async () => {
  const est = async (o: Json) => (await ok('/api/estimate', { body: o })).estimate;
  const slug = (await one<{ slug: string }>(demo, 'select slug from app.packages order by sort_order limit 1')).slug;
  const plain = await est({ packageId: slug, guests: 50 });
  assert.equal(plain.totalCents, 100000);
  const rec = await ok('/api/manager/records', { as: 'admin', body: { type: 'pricing_rule', values: { name: 'Test fee', labelEn: 'Test fee', labelEs: 'Cargo', ruleType: 'fee', amountCents: 2500, isActive: true } } });
  assert.equal((await est({ packageId: slug, guests: 50 })).totalCents, 102500);
  await ok('/api/manager/records', { method: 'PATCH', as: 'admin', body: { type: 'pricing_rule', id: rec.record.id, values: { isActive: false } } });
  assert.equal((await est({ packageId: slug, guests: 50 })).totalCents, 100000);
  await refused('/api/manager/records', 422, undefined, { as: 'admin', body: { type: 'pricing_rule', values: { name: 'x', labelEn: 'x', labelEs: 'x', ruleType: 'fee', amountCents: 1, percentBps: 1 } } });
  assert.equal((await est({ packageId: slug, guests: 50, promoCode: 'demo10' })).discountCents, 10000);
  assert.equal((await est({ packageId: slug, guests: 50, promoCode: 'nope' })).promoApplied, false);
  await refused('/api/manager/records', 422, undefined, { as: 'admin', body: { type: 'users', values: {} } });

  const [current] = (await ok('/api/manager/records?type=contract_template', { as: 'admin' })).records;
  await refused('/api/manager/records', 409, 'template_approved', { method: 'PATCH', as: 'admin', body: { type: 'contract_template', id: current.id, values: { titleEn: 'x' } } });
  const next = await ok('/api/manager/records', { as: 'admin', body: { type: 'contract_template', values: { name: 'Demo v2', titleEn: 'Demo v2', titleEs: 'Demo v2', bodyEn: 'DEMO TEXT {total} {customer}', bodyEs: 'TEXTO DEMO {total}' } } });
  await ok('/api/manager/records', { method: 'PATCH', as: 'admin', body: { type: 'contract_template', id: next.record.id, action: 'approve' } });
  const all = (await ok('/api/manager/records?type=contract_template', { as: 'admin' })).records as Json[];
  assert.deepEqual(all.filter((t) => t.status === 'approved').map((t) => [t.id, t.version]), [[next.record.id, 2]]);

  const w = await ok('/api/manager/records', { as: 'admin', body: { type: 'message_template', values: { key: 'customer.request_received', subjectEn: 'Custom {first}', subjectEs: 'Propio {first}', bodyEn: 'Hi {first}', bodyEs: 'Hola {first}' } } });
  const r = request(freeDate(95));
  await ok('/api/requests', { body: r });
  assert.equal((await one(demo, `select subject from app.notifications where to_address = $1 and channel = 'email'`, [r.contact.email])).subject, 'Custom Test');
  await ok(`/api/manager/records?type=message_template&id=${w.record.id}`, { method: 'DELETE', as: 'admin' });
});

test('integrations: the demo can only simulate; nothing looks connected without its settings', async () => {
  const list = (await ok('/api/manager/integrations', { as: 'owner' })).integrations as Json[];
  assert.ok(list.every((i) => i.effective !== 'live'));
  assert.doesNotMatch(JSON.stringify(list), /stripe-key-for-tests|webhook-secret-for-tests|mail-key/, 'names only, never values');
  await refused('/api/manager/integrations', 409, undefined, { method: 'PATCH', as: 'owner', body: { provider: 'email', mode: 'live' } });
  await refused('/api/manager/integrations', 409, 'looks_like_secret', { method: 'PATCH', as: 'owner', body: { provider: 'stripe', config: { accountId: 'sk_test_1234' } } });
  await refused('/api/manager/integrations', 409, 'unknown_setting', { method: 'PATCH', as: 'owner', body: { provider: 'stripe', config: { secret: 'x' } } });
  // Switched off: the booking flow keeps working, the message waits visibly.
  await ok('/api/manager/integrations', { method: 'PATCH', as: 'owner', body: { provider: 'email', mode: 'disabled' } });
  const r = request(freeDate(96));
  await ok('/api/requests', { body: r });
  assert.equal((await one(demo, `select status from app.notifications where to_address = $1`, [r.contact.email])).status, 'blocked');
  await ok('/api/manager/integrations', { method: 'PATCH', as: 'owner', body: { provider: 'email', mode: 'simulated' } });
  await ok('/api/manager/integrations', { method: 'PATCH', as: 'owner', body: { provider: 'payments', mode: 'disabled' } });
  const x = await accepted(freeDate(175));
  assert.match((await one(demo, 'select attention from app.bookings where id = $1', [x.bookingId])).attention, /Online payment is off/);
  await ok('/api/manager/integrations', { method: 'PATCH', as: 'owner', body: { provider: 'payments', mode: 'simulated' } });
  // Connection center: honest statuses; a test is owner-only, never hits a provider without settings, and is stored.
  const d = await ok('/api/manager/integrations', { as: 'owner' });
  const by = Object.fromEntries((d.integrations as Json[]).map((i) => [i.provider, i]));
  assert.equal(by.email.status, 'demo', 'simulated shows as demo, never connected');
  assert.ok((d.integrations as Json[]).every((i) => !['connected', 'live'].includes(i.status as string)));
  assert.ok(d.wallets && typeof (d.wallets as Json).status === 'string');
  await refused('/api/manager/integrations', 409, 'owner_only', { method: 'POST', as: 'admin', body: { provider: 'sms', action: 'test' } });
  const keep = process.env.SMS_API_KEY; delete process.env.SMS_API_KEY;
  const t = await ok('/api/manager/integrations', { method: 'POST', as: 'owner', body: { provider: 'sms', action: 'test' } });
  if (keep !== undefined) process.env.SMS_API_KEY = keep;
  assert.equal((t.result as Json).ok, false); assert.match((t.result as Json).message as string, /Not configured/);
  const after = ((await ok('/api/manager/integrations', { as: 'owner' })).integrations as Json[]).find((i) => i.provider === 'sms')!;
  assert.equal((after.lastTest as Json).ok, false);
  assert.equal((after.config as Json).lastTest, undefined, 'the stored test is not shown as an editable setting');
  // Recovery: work that gave up goes back in the queue only on the owner's word.
  const [ev] = await demo.query<{ id: string }>(`insert into app.automation_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key, status, attempts, last_error) values ('test.stuck', 'test', gen_random_uuid(), '{}'::jsonb, 'test-stuck-' || gen_random_uuid(), 'failed', 6, 'n8n answered 502') returning id`);
  await refused('/api/manager/integrations', 409, 'owner_only', { method: 'POST', as: 'admin', body: { action: 'retry_stuck' } });
  const rr = await ok('/api/manager/integrations', { method: 'POST', as: 'owner', body: { action: 'retry_stuck' } });
  assert.ok((rr.retried as Json).events as number >= 1);
  assert.ok(['pending', 'processing', 'delivered'].includes((await one(demo, 'select status from app.automation_events where id = $1', [ev.id])).status), 'back in the queue (or already delivered)');
  await demo.query('delete from app.automation_events where id = $1', [ev.id]);
});

test('automation endpoint: secret required, jobs repeatable, answers carry no customer data', async () => {
  const run = (job: string, secret = SECRET) => api('/api/automation/run', { body: { job }, origin: null, headers: { authorization: `Bearer ${secret}` } });
  assert.equal((await run('status', 'wrong')).status, 401);
  delete process.env.AUTOMATION_SECRET;
  assert.equal((await run('status')).status, 503);
  process.env.AUTOMATION_SECRET = SECRET;
  for (const job of ['events', 'upkeep', 'reconcile', 'report', 'status', 'events', 'upkeep']) {
    const r = await run(job);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.doesNotMatch(JSON.stringify(r.body), /@|509-|Demo Customer/);
  }
  assert.equal((await run('drop')).status, 422);
  // A pasted line break or extra space around the secret is tolerated; anything else is not.
  assert.equal((await api('/api/automation/run', { body: { job: 'status' }, origin: null, headers: { authorization: `Bearer  ${SECRET}\n` } })).status, 200);
  process.env.AUTOMATION_SECRET = `${SECRET}\n`;
  assert.equal((await run('status')).status, 200);
  process.env.AUTOMATION_SECRET = SECRET;
  assert.equal((await run('status', SECRET.slice(0, -1))).status, 401);
  const told = async (t: string) => (await one<{ c: number }>(demo, `select count(*)::int as c from app.notifications where template = '${t}' and channel = 'in_app'`)).c;
  const weekly = await told('team.weekly_report');
  assert.ok(weekly > 0, 'the team gets the weekly summary');
  await run('report');
  assert.equal(await told('team.weekly_report'), weekly, 'one summary per day');
  for (let i = 0; i < 2; i++) assert.equal((await run('alert')).status, 200);
  assert.equal(await told('team.automation_alert'), weekly, 'one alert per workflow and day');
});

test('events: a crash is retried without duplicate messages; two workers never share an event', async () => {
  const r = request(freeDate(97));
  await ok('/api/requests', { body: r });
  const count = async () => (await one<{ c: number }>(demo, `select count(*)::int as c from app.notifications where to_address = $1`, [r.contact.email])).c;
  const before = await count();
  await demo.query(`update app.automation_events set status = 'processing', lease_until = now() - interval '1 minute', attempts = 1 where event_type = 'request.received'`);
  const [a, b] = await Promise.all([processEvents(demo, 100, 'a'), processEvents(demo, 100, 'b')]);
  assert.ok(a.done + b.done > 0);
  assert.equal(a.failed + b.failed, 0);
  assert.equal(await count(), before);
});

test('reports add up', async () => {
  const r = await ok(`/api/manager/reports?from=${addDays(today(), -30)}&to=${today()}`, { as: 'owner' });
  const net = await one<{ c: number }>(demo, `select sum(case when kind = 'refund' then -amount_cents else amount_cents end)::int as c from app.payments where status in ('succeeded','refunded')`);
  assert.equal(r.receivedCents - r.refundedCents, net.c);
  assert.equal(r.months.length, 9);
});

test('assistant: answers from the database, checks real dates, admits what it does not know', async () => {
  const ask = async (message: string, language = 'en') => ok('/api/assistant', { body: { message, language } });
  assert.match((await ask('How much does it cost?')).answer, /\$1,000.*\$2,000.*\$3,000/);
  assert.match((await ask('¿Cuánto cuesta?', 'es')).answer, /paquetes/i);
  assert.match((await ask('do I need a deposit?')).answer, /\$200/);
  assert.match((await ask('Do you come to Pasco?')).answer, /Pasco/);
  assert.match((await ask('what meats are on the menu')).answer, /Asada/i);
  assert.match((await ask('Can you fly a helicopter?')).answer, /do not have a confirmed answer/);
  const d = freeDate(99), closed = await ok('/api/manager/resources', { as: 'admin', body: { scope: 'business', kind: 'closed', from: d, to: d } });
  assert.match((await ask(`are you free ${d}?`)).answer, /not open/);
  await ok(`/api/manager/resources?id=${closed.id}`, { method: 'DELETE', as: 'admin' });
  assert.equal((await ask(`are you free ${d}?`)).actions[0].href, `/book?date=${d}`);
  for (const q of ['where do you travel', 'how does booking work', 'what is included', 'hola', 'can I change the menu']) assert.doesNotMatch((await ask(q)).answer, /\{[\w:-]+\}|<\w/);
  assert.equal(findDate('June 12', '2027-01-01'), '2027-06-12');
  assert.equal(findDate('el 12 de junio', '2027-07-01'), '2028-06-12');
  assert.equal(findDate('6/12/2027', '2027-01-01'), '2027-06-12');
  assert.equal(findDate('February 30', '2027-01-01'), null);
  assert.equal(findDate('tacos for 50', '2027-01-01'), null);
});

test('assistant: follows current prices, announcements, rules and status; says nothing it was not given', async () => {
  const ask = async (message: string, language = 'en') => (await ok('/api/assistant', { body: { message, language } })).answer as string;
  const [pol] = await demo.query<Json>('select cancellation_policy_en, cancellation_policy_es, min_notice_days, min_guests, max_guests, requests_enabled, deposit_refund_days from app.booking_policy where id');
  const [pkg] = await demo.query<{ slug: string; starting_price_cents: number }>('select slug, starting_price_cents from app.packages where is_active order by sort_order limit 1');
  const made: string[] = [];
  try {
    // Missing rules are not invented.
    await demo.query('update app.booking_policy set cancellation_policy_en = null, cancellation_policy_es = null, min_notice_days = null, min_guests = null, max_guests = null, deposit_refund_days = null where id');
    assert.match(await ask('what is your cancellation policy?'), /do not have a confirmed answer/);
    assert.doesNotMatch(await ask('how much notice do you need?'), /at least/, 'no minimum notice is invented');
    // Set rules are answered as written.
    await demo.query(`update app.booking_policy set cancellation_policy_en = 'Demo policy text A.', cancellation_policy_es = 'Texto demo A.', min_notice_days = 9 where id`);
    assert.match(await ask('what is your cancellation policy?'), /Demo policy text A\./);
    assert.match(await ask('¿cuál es la política de cancelación?', 'es'), /Texto demo A\./);
    assert.match(await ask('how much notice do you need?'), /9 days/);
    // A price change shows at once.
    await demo.query('update app.packages set starting_price_cents = starting_price_cents + 12300 where slug = $1', [pkg.slug]);
    assert.ok((await ask('how much does it cost?')).includes(`$${((pkg.starting_price_cents + 12300) / 100).toLocaleString('en-US')}`));
    // Only published, current announcements.
    const [draft] = await demo.query<{ id: string }>(`insert into app.announcements (type, status, title_en, title_es, message_en, message_es) values ('notice', 'draft', 'Hidden draft', 'Borrador', 'x', 'x') returning id`);
    made.push(draft.id);
    assert.match(await ask('any announcements?'), /no announcements/);
    const [live] = await demo.query<{ id: string }>(`insert into app.announcements (type, status, title_en, title_es, message_en, message_es) values ('notice', 'published', 'Demo notice', 'Aviso demo', 'Test message', 'Mensaje de prueba') returning id`);
    made.push(live.id);
    const said = await ask('any announcements?');
    assert.match(said, /Demo notice: Test message/); assert.doesNotMatch(said, /Hidden draft/);
    // Paused requests: no date is offered.
    await demo.query('update app.booking_policy set requests_enabled = false where id');
    assert.match(await ask(`are you free ${freeDate(120)}?`), /paused/);
    assert.match(await ask('how many trucks do you have?'), /3 trucks.*3 events/);
  } finally {
    await demo.query('update app.booking_policy set cancellation_policy_en = $1, cancellation_policy_es = $2, min_notice_days = $3, min_guests = $4, max_guests = $5, requests_enabled = $6, deposit_refund_days = $7 where id',
      [pol.cancellation_policy_en, pol.cancellation_policy_es, pol.min_notice_days, pol.min_guests, pol.max_guests, pol.requests_enabled, pol.deposit_refund_days]);
    await demo.query('update app.packages set starting_price_cents = $2 where slug = $1', [pkg.slug, pkg.starting_price_cents]);
    if (made.length) await demo.query("update app.announcements set status = 'draft', ends_at = now() where id = any($1::uuid[])", [made]);
  }
});

test('pricing engine: order of charges, limits, unverified things stay open', () => {
  const rule = (o: Partial<Rule>): Rule => ({ id: o.name!, rule_type: 'fee', package_id: null, amount_cents: null, percent_bps: null, min_guests: null, max_guests: null, valid_from: null, valid_to: null, conditions: {}, priority: 1, is_active: true, label_en: o.name!, label_es: null, ...o } as Rule);
  const c: Catalog = { packages: [{ id: 'p', slug: 'small', name_en: 'Small', name_es: 'Chico', starting_price_cents: 100000, is_active: true }] as never, addOns: [], promotions: [], depositCents: 20000, rules: [] };
  const i = { packageSlug: 'small', guestCount: 120, eventDate: '2027-06-12', city: 'Richland', durationMinutes: 180, addOns: ['x'] };
  assert.deepEqual([priceEvent(i, c, '2027-01-01').totalCents, priceEvent(i, c, '2027-01-01').open.includes('guests')], [100000, true]);
  const r = priceEvent(i, { ...c, rules: [rule({ name: 'guests', rule_type: 'guest_count', amount_cents: 500, conditions: { per_guest_over: 100 } }), rule({ name: 'sat', rule_type: 'day_of_week', percent_bps: 1000, conditions: { days: [6] } }),
    rule({ name: 'disc', rule_type: 'discount', amount_cents: 1000 }), rule({ name: 'travel', rule_type: 'travel', amount_cents: 5000, conditions: { cities: ['richland'] } }), rule({ name: 'tax', rule_type: 'tax', percent_bps: 1000 })] }, '2027-01-01');
  assert.deepEqual([r.subtotalCents, r.discountCents, r.feeCents, r.taxCents, r.totalCents], [121000, 1000, 5000, 12500, 137500]);
  const all = priceEvent(i, { ...c, rules: [rule({ name: 'd', rule_type: 'discount', amount_cents: 999999 })] }, '2027-01-01');
  assert.deepEqual([all.totalCents, all.depositCents], [0, 0]);
});

// ---------------------------------------------------------------- live mode, providers
async function liveBooking(total = 100000) {
  const c = await one<{ id: string }>(live, `insert into app.customers (full_name, email, phone) values ('Provider Test', $1, '509-555-0150') returning id`, [`${key()}@example.invalid`]);
  const d = freeDate(200 + n);
  return one<{ id: string }>(live, `insert into app.bookings (customer_id, status, event_type, event_date, event_starts_at, event_ends_at, guest_count, total_cents, deposit_cents)
     values ($1, 'pending_review', 'other', $2, $3, $4, 50, $5, 20000) returning id`, [c.id, d, localInstant(d, '12:00'), localInstant(d, '15:00'), total]);
}
async function inLive<T>(fn: () => Promise<T>): Promise<T> {
  process.env.APP_ENV = 'live'; useDatabase(live);
  try { return await fn(); } finally { process.env.APP_ENV = 'demo'; useDatabase(demo); }
}

test('live starts closed: no requests, no demo payment page, no invented rules, no fake commission', async () => {
  await inLive(async () => {
    await refused('/api/requests', 503, 'requests_disabled', { body: request(freeDate(95)) });
    const a = await ok(`/api/availability?from=${today()}&to=${today()}`);
    assert.deepEqual([a.rules.requestsEnabled, a.rules.minGuests, a.rules.minNoticeDays], [false, null, null]);
    assert.equal((await api('/api/demo/checkout', { as: 'ana', body: { paymentId: '00000000-0000-4000-8000-000000000000', outcome: 'succeeded' } })).status, 401, 'demo sessions mean nothing in live');
  });
  assert.equal((await live.query('select 1 from app.pricing_rules')).length + (await live.query('select 1 from app.promotions')).length + (await live.query('select 1 from app.contract_templates')).length, 0);
  assert.equal((await one(live, 'select is_active from app.commission_terms')).is_active, false);
  const b = await liveBooking();
  await assert.rejects(live.query(`insert into app.payments (booking_id, kind, status, amount_cents, provider) values ($1, 'deposit', 'succeeded', 20000, 'simulated')`, [b.id]), /Simulated payments are not allowed/);
  await assert.rejects(live.query(`insert into app.commission_entries (booking_id, kind, amount_cents, status, reason) values ($1, 'earned', 5000, 'simulated', 'x')`, [b.id]), /does not match the environment/);
});

test('stripe: signed webhooks only; deposit confirms, takes the $50 fee once, refund notification counts once', async () => {
  const b = await liveBooking();
  const owner = await provisionAccount(live, { role: 'owner', email: 'live.owner@example.invalid', fullName: 'Live Test', password: 'live-owner-password-9' });
  await live.query(`update app.commission_terms set is_active = true, agreed_at = now(), agreed_by = $1 where id`, [owner.userId]);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"accountId":"acct_test"}' where provider = 'stripe'`);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"provider":"stripe"}' where provider = 'payments'`);
  const p = await one<{ id: string }>(live, `insert into app.payments (booking_id, kind, status, amount_cents, provider, provider_payment_id, commission_cents) values ($1, 'deposit', 'pending', 20000, 'stripe', 'cs_1', 5000) returning id`, [b.id]);
  const send = (event: Json, o: { t?: number; secret?: string } = {}) => {
    const raw = JSON.stringify(event), t = o.t ?? Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', o.secret ?? ENV.STRIPE_WEBHOOK_SECRET).update(`${t}.${raw}`).digest('hex');
    return api('/api/webhooks/stripe', { raw, origin: null, headers: { 'stripe-signature': `t=${t},v1=${sig}` } });
  };
  const done = { id: 'evt_1', type: 'checkout.session.completed', account: 'acct_test', data: { object: { metadata: { payment_id: p.id }, payment_status: 'paid', payment_intent: 'pi_1', amount_total: 20000 } } };
  await inLive(async () => {
    assert.equal((await send(done, { secret: 'wrong' })).status, 401);
    assert.equal((await send(done, { t: Math.floor(Date.now() / 1000) - 4000 })).status, 401, 'old signatures are replays');
    assert.equal((await send({ ...done, id: 'evt_0', account: 'acct_other' })).body.result, 'ignored');
    assert.equal((await send(done)).body.result, 'applied');
    assert.equal((await send(done)).body.result, 'duplicate');
    assert.equal((await one(live, 'select status from app.bookings where id = $1', [b.id])).status, 'confirmed');
    assert.deepEqual(await live.query('select kind, status, amount_cents from app.commission_entries where booking_id = $1', [b.id]), [{ kind: 'earned', status: 'collected', amount_cents: 5000 }]);
    const refund = { id: 'evt_2', type: 'charge.refunded', account: 'acct_test', data: { object: { payment_intent: 'pi_1', amount_refunded: 20000 } } };
    assert.equal((await send(refund)).body.result, 'applied');
    assert.equal((await send({ ...refund, id: 'evt_3' })).body.result, 'ignored');
  });
  assert.equal((await live.query(`select 1 from app.payments where refund_of = $1`, [p.id])).length, 1);
  assert.equal((await live.query(`select 1 from app.commission_entries where booking_id = $1 and kind = 'reversal'`, [b.id])).length, 1);
  assert.equal(verifyStripeSignature('{}', 'nonsense', 'x'), false);
});

test('stripe protocol: checkout carries one $50 fee, decline and retry, out-of-order and duplicate events, partial refunds, balance without a second fee', async () => {
  const cust = await provisionAccount(live, { role: 'customer', email: `${key()}@example.invalid`, fullName: 'Stripe Protocol Test', password: 'stripe-protocol-pass-9' });
  const p: Principal = { userId: cust.userId, role: 'customer', email: 'x@example.invalid', fullName: 'Stripe Protocol Test', customerId: cust.customerId, staffId: null, sessionId: 'test', mustChangePassword: false };
  const d = freeDate(260 + n);
  const b = await one<{ id: string }>(live, `insert into app.bookings (customer_id, status, event_type, event_date, event_starts_at, event_ends_at, guest_count, total_cents, deposit_cents)
     values ($1, 'pending_review', 'other', $2, $3, $4, 50, 100000, 20000) returning id`, [cust.customerId, d, localInstant(d, '12:00'), localInstant(d, '15:00')]);
  await live.query(`insert into app.contracts (booking_id, status, title, body, sent_at, signed_at, signer_name) values ($1, 'signed', 'Test agreement', 'Test', now(), now(), 'Stripe Protocol Test')`, [b.id]);
  await live.query(`update app.commission_terms set is_active = true, agreed_at = now(), agreed_by = $1 where id`, [cust.userId]);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"accountId":"acct_test"}' where provider = 'stripe'`);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"provider":"stripe"}' where provider = 'payments'`);
  const sent: { path: string; form: URLSearchParams; headers: Record<string, string> }[] = [];
  setHttp(async (url, init) => {
    const u = String(url);
    assert.ok(u.startsWith('https://api.stripe.com/v1/'), `unexpected call ${u}`);
    const form = new URLSearchParams(String(init!.body));
    sent.push({ path: u.slice(26), form, headers: init!.headers as Record<string, string> });
    const n = sent.length;
    return new Response(JSON.stringify(u.endsWith('/refunds') ? { id: `re_${n}` } : { id: `cs_${n}`, url: `https://checkout.stripe.com/c/pay/cs_${n}` }), { status: 200 });
  });
  const send = (event: Json) => {
    const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', ENV.STRIPE_WEBHOOK_SECRET).update(`${t}.${raw}`).digest('hex');
    return api('/api/webhooks/stripe', { raw, origin: null, headers: { 'stripe-signature': `t=${t},v1=${sig}` } });
  };
  const session = (id: string, paymentId: string, extra: Json) => ({ id, account: 'acct_test', data: { object: { metadata: { payment_id: paymentId }, ...extra } } });
  const pay = (id: string) => one<Json>(live, 'select * from app.payments where id = $1', [id]);
  const ledger = () => live.query<{ kind: string; status: string; amount_cents: number }>('select kind, status, amount_cents from app.commission_entries where booking_id = $1 order by created_at, kind', [b.id]);
  try {
    await inLive(async () => {
      // 1. Deposit checkout: direct charge on Tony's account, $50 application fee, retry-safe.
      const first = await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'en' }, 'test');
      const c1 = sent.at(-1)!;
      assert.equal(c1.path, 'checkout/sessions');
      assert.equal(c1.headers['Stripe-Account'], 'acct_test', 'the charge belongs to TC Tacos');
      assert.equal(c1.headers['Idempotency-Key'], `checkout-${first.paymentId}`);
      assert.equal(c1.form.get('line_items[0][price_data][unit_amount]'), '20000');
      assert.equal(c1.form.get('payment_intent_data[application_fee_amount]'), '5000');
      assert.equal(c1.form.get('payment_intent_data[metadata][payment_id]'), first.paymentId);
      assert.equal((await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'en' }, 'test')).url, first.url, 'a second click reuses the open page');
      assert.equal(sent.length, 1);
      // 2. Declined: payment failed, booking unpaid; invalid and tampered signatures are refused.
      const declined = session('evt_d1', first.paymentId, { }); (declined as Json).type = 'checkout.session.async_payment_failed';
      const tampered = JSON.stringify({ ...declined, id: 'evt_t' });
      const t = Math.floor(Date.now() / 1000), goodSig = createHmac('sha256', ENV.STRIPE_WEBHOOK_SECRET).update(`${t}.${JSON.stringify(declined)}`).digest('hex');
      assert.equal((await api('/api/webhooks/stripe', { raw: tampered, origin: null, headers: { 'stripe-signature': `t=${t},v1=${goodSig}` } })).status, 401, 'a signature for another body is refused');
      assert.equal((await api('/api/webhooks/stripe', { raw: tampered, origin: null })).status, 401, 'no signature header');
      assert.equal((await send(declined)).body.result, 'applied');
      assert.equal((await pay(first.paymentId)).status, 'failed');
      assert.equal((await one(live, 'select status from app.bookings where id = $1', [b.id])).status, 'pending_review');
      // 3. Retry opens a new page; its refund arrives before the payment (out of order) and is redelivered later.
      const retry = await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'en' }, 'test');
      assert.notEqual(retry.paymentId, first.paymentId);
      assert.equal(sent.at(-1)!.form.get('payment_intent_data[application_fee_amount]'), '5000');
      const early = { id: 'evt_r1', type: 'charge.refunded', account: 'acct_test', data: { object: { payment_intent: 'pi_9', metadata: { payment_id: retry.paymentId }, amount_refunded: 5000 } } };
      const tooEarly = await send(early);
      assert.equal(tooEarly.status, 409, 'not recorded, so Stripe sends it again');
      const paid = { ...session('evt_p1', retry.paymentId, { payment_status: 'paid', payment_intent: 'pi_9', amount_total: 20000 }), type: 'checkout.session.completed' };
      assert.equal((await send(paid)).body.result, 'applied');
      assert.equal((await send(paid)).body.result, 'duplicate');
      assert.equal((await send({ ...declined, id: 'evt_d2', data: { object: { metadata: { payment_id: retry.paymentId } } } })).body.result, 'ignored', 'a late decline cannot undo a payment');
      const ok1 = await pay(retry.paymentId);
      assert.deepEqual([ok1.status, ok1.provider_payment_id, ok1.commission_cents], ['succeeded', 'pi_9', 5000], 'the payment intent is kept for refunds and reconciliation');
      assert.equal((await one(live, 'select status from app.bookings where id = $1', [b.id])).status, 'confirmed');
      assert.deepEqual(await ledger(), [{ kind: 'earned', status: 'collected', amount_cents: 5000 }]);
      // 4. Redelivered partial refund, then a second partial: Stripe reports the running total.
      assert.equal((await send(early)).body.result, 'applied');
      assert.equal((await send({ ...early, id: 'evt_r2', data: { object: { ...early.data.object, amount_refunded: 12000 } } })).body.result, 'applied');
      assert.deepEqual((await live.query<{ amount_cents: number }>('select amount_cents from app.payments where refund_of = $1 order by created_at', [retry.paymentId])).map((r) => r.amount_cents), [5000, 7000]);
      assert.equal((await ledger()).length, 1, 'a partial refund keeps the commission');
      // 6. Balance checkout: no application fee, because the booking already earned it.
      const bal = await startCheckout(live, p, { bookingId: b.id, kind: 'balance', language: 'es' }, 'test');
      const c3 = sent.at(-1)!;
      assert.equal(c3.form.get('payment_intent_data[application_fee_amount]'), null, 'exactly one $50 fee per booking');
      assert.equal(c3.form.get('line_items[0][price_data][unit_amount]'), String(100000 - 20000 + 12000));
      assert.equal(c3.form.get('locale'), 'es');
      assert.equal((await send({ ...session('evt_b1', bal.paymentId, { payment_status: 'paid', payment_intent: 'pi_10', amount_total: 92000 }), type: 'checkout.session.completed' })).body.result, 'applied');
      assert.deepEqual((await ledger()).map((e) => e.kind), ['earned'], 'the balance adds no commission');
      // 7. Full refunds: the commission reverses once, only when nothing paid is left.
      assert.equal((await send({ ...early, id: 'evt_r3', data: { object: { ...early.data.object, amount_refunded: 20000 } } })).body.result, 'applied');
      assert.equal((await send({ ...early, id: 'evt_r4', data: { object: { ...early.data.object, amount_refunded: 20000 } } })).body.result, 'ignored');
      assert.equal((await pay(retry.paymentId)).status, 'refunded');
      assert.deepEqual((await ledger()).map((e) => e.kind), ['earned'], 'the balance is still paid, so the commission stays');
      const balRefund = { id: 'evt_r5', type: 'charge.refunded', account: 'acct_test', data: { object: { payment_intent: 'pi_10', metadata: { payment_id: bal.paymentId }, amount_refunded: 92000 } } };
      assert.equal((await send(balRefund)).body.result, 'applied');
      assert.deepEqual((await ledger()).map((e) => e.kind), ['earned', 'reversal'], 'everything refunded: reversed once');
      assert.equal((await send({ ...balRefund, id: 'evt_r6' })).body.result, 'ignored');
    });
  } finally { setHttp(async (url) => { throw new Error(`A test tried to call ${String(url)}`); }); }
});


test('ad tags: never in the demo; on the live site only when switched on, and only real-looking IDs', async () => {
  const u = `/api/availability?from=${freeDate(40)}&to=${freeDate(40)}`;
  await demo.query(`update app.integration_settings set mode = 'simulated', config = '{"googleTagId":"AW-123456789"}' where provider = 'ads'`);
  assert.equal((await ok(u)).ads, null);
  await inLive(async () => {
    await live.query(`update app.integration_settings set config = '{"googleTagId":"AW-123456789","metaPixelId":"<script>"}' where provider = 'ads'`);
    assert.equal((await ok(u)).ads, null);
    await live.query(`update app.integration_settings set mode = 'live' where provider = 'ads'`);
    assert.deepEqual((await ok(u)).ads, { google: 'AW-123456789' });
    await live.query(`update app.integration_settings set mode = 'disabled', config = '{}' where provider = 'ads'`);
  });
});

test('paypal: forged webhooks refused; an approved order is captured once; commission is owed once and reversed on refund', async () => {
  const b = await liveBooking();
  await live.query(`update app.commission_terms set is_active = true, agreed_at = now(), agreed_by = (select id from app.users limit 1) where id`);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"environment":"sandbox"}' where provider = 'paypal'`);
  const p = await one<{ id: string }>(live, `insert into app.payments (booking_id, kind, status, amount_cents, provider, provider_payment_id, commission_cents) values ($1, 'deposit', 'pending', 20000, 'paypal', 'ORDER1', 5000) returning id`, [b.id]);
  const calls: string[] = [];
  let genuine = false;
  setHttp(async (url, init) => {
    const u = String(url), headers = init!.headers as Record<string, string>;
    assert.ok(u.startsWith('https://api-m.sandbox.paypal.com/'), 'sandbox unless told otherwise');
    calls.push(u.slice(32));
    const answer = u.endsWith('/oauth2/token') ? { access_token: 't' }
      : u.endsWith('/verify-webhook-signature') ? { verification_status: genuine ? 'SUCCESS' : 'FAILURE' }
        : u.endsWith('/ORDER1/capture') ? { purchase_units: [{ payments: { captures: [{ id: 'CAP1', status: 'COMPLETED', custom_id: p.id, amount: { value: '200.00' } }] } }] } : null;
    if (u.endsWith('/capture')) assert.equal(headers['PayPal-Request-Id'], 'capture-ORDER1', 'a retry cannot charge twice');
    assert.ok(answer, `unexpected call ${u}`);
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  const send = (event: Json) => api('/api/webhooks/paypal', { raw: JSON.stringify(event), origin: null });
  const approved = { id: 'WH-1', event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: 'ORDER1', purchase_units: [{ custom_id: p.id }] } };
  const captured = { id: 'WH-2', event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAP1', status: 'COMPLETED', custom_id: p.id, amount: { value: '200.00' } } };
  const refunded = { id: 'WH-3', event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'REF1', custom_id: p.id, links: [{ rel: 'up', href: 'https://x.invalid/v2/payments/captures/CAP1' }], seller_payable_breakdown: { total_refunded_amount: { value: '200.00' } } } };
  const ledger = () => live.query<{ kind: string; amount_cents: number; status: string }>('select kind, amount_cents, status from app.commission_entries where booking_id = $1 order by created_at, kind', [b.id]);
  try {
    await inLive(async () => {
      assert.equal((await send(approved)).status, 401);
      assert.equal((await one(live, 'select status from app.payments where id = $1', [p.id])).status, 'pending');
      genuine = true;
      assert.equal((await send(approved)).body.result, 'applied');
      assert.equal((await send(approved)).body.result, 'ignored');
      assert.equal((await send(captured)).body.result, 'ignored', 'PayPal also reports the capture itself');
      assert.equal(calls.filter((c) => c.endsWith('/capture')).length, 1);
      assert.equal((await one(live, 'select status from app.bookings where id = $1', [b.id])).status, 'confirmed');
      const earned = await ledger();
      assert.equal(earned.length, 1);
      assert.equal(earned[0].amount_cents, 5000);
      assert.notEqual(earned[0].status, 'collected', 'PayPal pays TC Tacos in full, so the commission is still owed');
      assert.equal((await send(refunded)).body.result, 'applied');
      assert.equal((await send(refunded)).body.result, 'duplicate');
    });
    assert.deepEqual((await ledger()).map((e) => e.kind), ['earned', 'reversal']);
  } finally { setHttp(async (url) => { throw new Error(`A test tried to call ${String(url)}`); }); }
});

test('paypal protocol: order body, declined capture and retry, cancelled page, out-of-order refund', async () => {
  const cust = await provisionAccount(live, { role: 'customer', email: `${key()}@example.invalid`, fullName: 'PayPal Protocol Test', password: 'paypal-protocol-pass-9' });
  const p: Principal = { userId: cust.userId, role: 'customer', email: 'x@example.invalid', fullName: 'PayPal Protocol Test', customerId: cust.customerId, staffId: null, sessionId: 'test', mustChangePassword: false };
  const d = freeDate(300 + n);
  const b = await one<{ id: string }>(live, `insert into app.bookings (customer_id, status, event_type, event_date, event_starts_at, event_ends_at, guest_count, total_cents, deposit_cents)
     values ($1, 'pending_review', 'other', $2, $3, $4, 50, 100000, 20000) returning id`, [cust.customerId, d, localInstant(d, '12:00'), localInstant(d, '15:00')]);
  await live.query(`insert into app.contracts (booking_id, status, title, body, sent_at, signed_at, signer_name) values ($1, 'signed', 'Test agreement', 'Test', now(), now(), 'PayPal Protocol Test')`, [b.id]);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"environment":"sandbox"}' where provider = 'paypal'`);
  await live.query(`update app.integration_settings set mode = 'live', config = '{"provider":"paypal"}' where provider = 'payments'`);
  const orders: { body: Json; headers: Record<string, string> }[] = [];
  let captureStatus = 'DECLINED', paymentId = '';
  setHttp(async (url, init) => {
    const u = String(url);
    assert.ok(u.startsWith('https://api-m.sandbox.paypal.com/'), `sandbox only: ${u}`);
    let answer: Json | null = null;
    if (u.endsWith('/oauth2/token')) answer = { access_token: 't' };
    else if (u.endsWith('/verify-webhook-signature')) answer = { verification_status: 'SUCCESS' };
    else if (u.endsWith('/v2/checkout/orders')) { orders.push({ body: JSON.parse(String(init!.body)), headers: init!.headers as Record<string, string> }); answer = { id: `ORD${orders.length}`, links: [{ rel: 'payer-action', href: `https://www.sandbox.paypal.com/checkoutnow?token=ORD${orders.length}` }] }; }
    else if (u.includes('/capture')) answer = { purchase_units: [{ payments: { captures: [{ id: `CAP-${captureStatus}`, status: captureStatus, custom_id: paymentId, amount: { value: '200.00' } }] } }] };
    assert.ok(answer, `unexpected call ${u}`);
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  const send = (event: Json) => api('/api/webhooks/paypal', { raw: JSON.stringify(event), origin: null });
  const pay = (id: string) => one<Json>(live, 'select * from app.payments where id = $1', [id]);
  try {
    await inLive(async () => {
      const first = await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'es' }, 'test');
      paymentId = first.paymentId;
      const o = orders[0];
      assert.equal(o.headers['PayPal-Request-Id'], `order-${first.paymentId}`, 'a retried request cannot open two orders');
      assert.deepEqual(o.body.purchase_units[0].amount, { currency_code: 'USD', value: '200.00' });
      assert.equal(o.body.purchase_units[0].custom_id, first.paymentId);
      assert.equal(o.body.payment_source.paypal.experience_context.locale, 'es-US');
      assert.match(first.url, /sandbox\.paypal\.com/);
      assert.equal((await pay(first.paymentId)).commission_cents, 0, 'PayPal cannot take the fee, so none is put on the charge');
      // Declined at capture: unpaid, can be retried.
      assert.equal((await send({ id: 'WH-A1', event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: 'ORD1', purchase_units: [{ custom_id: first.paymentId }] } })).body.result, 'applied');
      assert.equal((await pay(first.paymentId)).status, 'failed');
      assert.equal((await one(live, 'select status from app.bookings where id = $1', [b.id])).status, 'pending_review');
      // Cancelled: the customer leaves PayPal; the unpaid order simply expires.
      const second = await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'en' }, 'test');
      await live.query(`update app.payments set checkout_expires_at = now() - interval '1 minute' where id = $1`, [second.paymentId]);
      const third = await startCheckout(live, p, { bookingId: b.id, kind: 'deposit', language: 'en' }, 'test');
      assert.notEqual(third.paymentId, second.paymentId, 'an abandoned page is never reused');
      paymentId = third.paymentId; captureStatus = 'COMPLETED';
      // Refund before the capture is known: refused for redelivery, then counted once.
      const refunded = { id: 'WH-R1', event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'REF9', custom_id: third.paymentId, links: [{ rel: 'up', href: 'https://x.invalid/v2/payments/captures/CAP-COMPLETED' }], seller_payable_breakdown: { total_refunded_amount: { value: '50.00' } } } };
      assert.equal((await send(refunded)).status, 409);
      assert.equal((await send({ id: 'WH-A3', event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: 'ORD3', purchase_units: [{ custom_id: third.paymentId }] } })).body.result, 'applied');
      const done = await pay(third.paymentId);
      assert.deepEqual([done.status, done.provider_payment_id, done.method], ['succeeded', 'CAP-COMPLETED', 'paypal'], 'the capture id is kept for refunds');
      assert.equal((await send(refunded)).body.result, 'applied');
      assert.equal((await send(refunded)).body.result, 'duplicate');
      assert.deepEqual((await live.query<{ amount_cents: number }>('select amount_cents from app.payments where refund_of = $1', [third.paymentId])).map((r) => r.amount_cents), [5000]);
      assert.deepEqual((await live.query<{ status: string }>(`select status from app.commission_entries where booking_id = $1 and kind = 'earned'`, [b.id])).map((r) => r.status), ['accrued'], 'commission is owed by hand, never shown as collected');
    });
  } finally {
    await live.query(`update app.integration_settings set mode = 'live', config = '{"provider":"stripe"}' where provider = 'payments'`);
    setHttp(async (url) => { throw new Error(`A test tried to call ${String(url)}`); });
  }
});

test('live messages: blocked while disconnected; real sending uses the idempotency key, retries, and fills the private link late', async () => {
  const c = await one<{ id: string }>(live, `insert into app.customers (full_name, email) values ('Mail Test', 'mail@example.invalid') returning id`);
  const add = (k: string) => one<{ id: string }>(live, `insert into app.notifications (recipient_type, customer_id, channel, template, topic, to_address, subject, body, dedupe_key) values ('customer', $1, 'email', 'customer.test', 'account', 'mail@example.invalid', 'S', 'Open {portal_link}', $2) returning id`, [c.id, k]);
  const status = async (id: string) => one(live, 'select * from app.notifications where id = $1', [id]);
  await inLive(async () => {
    const a = await add('mail-a');
    await dispatch(live, 100);
    assert.equal((await status(a.id)).status, 'blocked');
    await live.query(`update app.integration_settings set mode = 'live' where provider = 'email'`);
    const calls: { url: string; init: RequestInit }[] = [];
    let answer = 500;
    setHttp(async (url, init) => { calls.push({ url: String(url), init: init! }); return new Response(JSON.stringify(answer === 200 ? { id: 'msg_1' } : { name: 'server_error' }), { status: answer }); });
    const b = await add('mail-b');
    await dispatch(live, 100);
    assert.equal((await status(b.id)).status, 'pending', 'kept for another try');
    answer = 200;
    await live.query(`update app.notifications set scheduled_for = now() where id = $1`, [b.id]);
    await dispatch(live, 100);
    const s = await status(b.id);
    assert.deepEqual([s.status, s.provider_message_id], ['sent', 'msg_1']);
    assert.match(s.body, /\{portal_link\}/, 'the stored copy never holds a working link');
    assert.equal(calls.length, 2);
    assert.match(String(calls[1].init.body), /portal#t=[\w-]{43}/);
    assert.equal((calls[0].init.headers as Json)['Idempotency-Key'], b.id);
    answer = 422;
    const bad = await add('mail-c');
    await dispatch(live, 100);
    assert.equal((await status(bad.id)).status, 'failed', 'a rejected address is not retried');
    setHttp(async (url) => { throw new Error(`A test tried to call ${String(url)}`); });
  });
});

test('web push: the payload decrypts with the browser keys and the VAPID token verifies', () => {
  const browser = createECDH('prime256v1'); browser.generateKeys();
  const auth = randomBytes(16);
  const out = encryptPayload('{"title":"Hola"}', { p256dh: browser.getPublicKey().toString('base64url'), auth: auth.toString('base64url') });
  const salt = out.subarray(0, 16), sender = out.subarray(21, 86), data = out.subarray(86);
  const ikm = Buffer.from(hkdfSync('sha256', browser.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), browser.getPublicKey(), sender]), 32));
  const d = createDecipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12)));
  d.setAuthTag(data.subarray(-16));
  const text = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  assert.equal(text.subarray(0, -1).toString(), '{"title":"Hola"}');
  assert.equal(text.at(-1), 2);

  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = pair.privateKey.export({ format: 'jwk' }), pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
  const header = vapidHeader('https://fcm.googleapis.com/fcm/send/abc', { publicKey: pub, privateKey: jwk.d!, subject: 'mailto:test@example.com' });
  const [, h, body, sig] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=/.exec(header)!;
  assert.ok(verify('sha256', Buffer.from(`${h}.${body}`), { key: createPublicKey(pair.privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(body, 'base64url').toString()).aud, 'https://fcm.googleapis.com');
  assert.deepEqual(['https://fcm.googleapis.com/x', 'https://evil.example/fcm.googleapis.com/', 'http://fcm.googleapis.com/x', 'https://127.0.0.1/'].map(isPushEndpoint), [true, false, false, false]);
});

test('web push delivery: a shared phone moves to the new person, gone and failing phones are let go, demo never sends, customers never get push', async () => {
  const browser = createECDH('prime256v1'); browser.generateKeys();
  const keys = { p256dh: browser.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
  const endpoint = `https://fcm.googleapis.com/fcm/send/shared-${key()}`;
  // Same phone, two people: the subscription follows whoever turned alerts on last.
  assert.equal((await api('/api/manager/push', { as: 'owner', body: { endpoint, ...keys, device: 'Shared phone' } })).status, 201);
  assert.equal((await api('/api/manager/push', { as: 'owner', body: { endpoint, ...keys, device: 'Shared phone' } })).status, 201, 'turning it on twice is harmless');
  assert.equal((await ok('/api/manager/push', { as: 'owner' })).devices.filter((x: Json) => x.device === 'Shared phone').length, 1);
  assert.equal((await api('/api/manager/push', { as: 'admin', body: { endpoint, ...keys, device: 'Shared phone' } })).status, 201);
  assert.equal((await ok('/api/manager/push', { as: 'owner' })).devices.filter((x: Json) => x.device === 'Shared phone').length, 0, 'the previous person stops receiving on this phone');
  assert.equal((await ok('/api/manager/push', { as: 'admin' })).devices.filter((x: Json) => x.device === 'Shared phone').length, 1);
  await refused('/api/manager/push', 409, 'push_unsupported', { as: 'admin', body: { endpoint: 'https://evil.example/collect', ...keys } });
  assert.equal((await api('/api/manager/push', { as: 'ana', body: { endpoint: `${endpoint}-c`, ...keys } })).status >= 400, true, 'customers cannot register phones');

  // Demo: push is simulated, nothing leaves the computer.
  const admin = await one<{ id: string }>(demo, `select id from app.users where email like 'admin@%' limit 1`);
  const realFetch = globalThis.fetch;
  const hits: string[] = [];
  globalThis.fetch = (async (u: string | URL | Request) => { hits.push(String(u)); return new Response(null, { status: 201 }); }) as typeof fetch;
  try {
    const dn = await one<{ id: string }>(demo, `insert into app.notifications (recipient_type, user_id, channel, template, topic, subject, body, dedupe_key) values ('user', $1, 'push', 'team.test', 'bookings', 'S', 'B', $2) returning id`, [admin.id, key()]);
    await dispatch(demo, 100);
    assert.equal((await one(demo, 'select status from app.notifications where id = $1', [dn.id])).status, 'simulated');
    assert.equal(hits.length, 0, 'the demo never contacts a push service');
  } finally { globalThis.fetch = realFetch; }

  // Live with VAPID keys: sent, gone (410) and failing phones.
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = pair.privateKey.export({ format: 'jwk' });
  const vapid = { VAPID_PUBLIC_KEY: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url'), VAPID_PRIVATE_KEY: jwk.d!, VAPID_SUBJECT: 'mailto:test@example.com' };
  for (const [k, v] of Object.entries(vapid)) process.env[k] = v;
  const owner = await provisionAccount(live, { role: 'owner', email: `${key()}@example.invalid`, fullName: 'Push Owner', password: 'push-owner-password-9' });
  const sub = (name: string, failures = 0) => live.query(`insert into app.push_subscriptions (user_id, endpoint, p256dh, auth, device, failures) values ($1, $2, $3, $4, $5, $6)`, [owner.userId, `https://fcm.googleapis.com/fcm/send/${name}`, keys.p256dh, keys.auth, name, failures]);
  await sub('ok'); await sub('gone'); await sub('flaky', 9);
  await live.query(`update app.integration_settings set mode = 'live' where provider = 'web_push'`);
  const answers: Record<string, number> = { ok: 201, gone: 410, flaky: 500 };
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const name = String(u).split('/').pop()!; hits.push(name);
    assert.match(String((init!.headers as Json).Authorization), /^vapid t=/);
    return new Response(null, { status: answers[name] ?? 500 });
  }) as typeof fetch;
  try {
    await inLive(async () => {
      const ln = await one<{ id: string }>(live, `insert into app.notifications (recipient_type, user_id, channel, template, topic, subject, body, dedupe_key) values ('user', $1, 'push', 'team.test', 'bookings', 'New booking', 'B', $2) returning id`, [owner.userId, key()]);
      await dispatch(live, 100);
      assert.equal((await one(live, 'select status from app.notifications where id = $1', [ln.id])).status, 'sent');
      assert.deepEqual((await live.query<{ device: string }>('select device from app.push_subscriptions where user_id = $1 order by device', [owner.userId])).map((r) => r.device), ['ok'], 'expired and repeatedly failing phones are removed');
      answers.ok = 500;
      const ln2 = await one<{ id: string }>(live, `insert into app.notifications (recipient_type, user_id, channel, template, topic, subject, body, dedupe_key) values ('user', $1, 'push', 'team.test', 'bookings', 'S', 'B', $2) returning id`, [owner.userId, key()]);
      await dispatch(live, 100);
      assert.equal((await one(live, 'select status from app.notifications where id = $1', [ln2.id])).status, 'failed', 'no phone accepted it, and it says so');
    });
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(vapid)) delete process.env[k];
    await live.query(`update app.integration_settings set mode = 'disabled' where provider = 'web_push'`);
  }
});

test('time: business days across daylight saving changes', () => {
  assert.deepEqual(dayBounds('2027-03-14'), ['2027-03-14T08:00:00.000Z', '2027-03-15T07:00:00.000Z']);
  assert.equal(localInstant('2027-07-01', '09:00'), '2027-07-01T16:00:00.000Z');
  assert.equal(localInstant('2027-12-01', '09:00'), '2027-12-01T17:00:00.000Z');
});

test('demo reset clears platform records too and keeps the accounts', async () => {
  const c = await resetDemo(demo);
  assert.equal(c.bookings, 4);
  assert.equal((await demo.query('select 1 from app.commission_entries')).length, 3);
  assert.equal((await demo.query('select 1 from app.payment_events')).length, 0);
  assert.equal((await api('/api/agency/earnings', { as: 'agency' })).status, 200);
});
