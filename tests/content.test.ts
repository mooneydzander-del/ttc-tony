/**
 * Section 09 — website content from the database: what anonymous
 * visitors can read, who can change it, schedules, status, fallback.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import vm from 'node:vm';
import { createPgliteDb, type Db, type Queryable } from '../server/db/client.ts';
import { migrate } from '../server/db/migrate.ts';
import { catalogSql, seedCatalog } from '../server/db/catalog.ts';
import { initDatabaseEnvironment, useDatabase } from '../server/env.ts';
import { provisionDemo, type DemoCredential } from '../server/demo/seed.ts';
import { login } from '../server/auth/service.ts';
import { validateSession } from '../server/auth/session.ts';
import { withPrincipal, withVisitor, type Principal } from '../server/auth/authz.ts';
import { ApiError } from '../server/api/errors.ts';
import { getPublicContent } from '../server/content/public.ts';
import {
  changeContent, createContent, deleteAnnouncement, listContent, readBusinessSettings, setOperatingStatus, setPublished, updateBusinessSettings, updatePackagePrice,
} from '../server/content/manage.ts';
import router from '../server/api/router.ts';

let db: Db;
let creds: DemoCredential[];
const who = {} as Record<'owner' | 'admin' | 'staff' | 'customer', Principal>;
const EMAIL = { owner: 'owner@demo.tctacos.invalid', admin: 'admin@demo.tctacos.invalid', staff: 'staff.marco@demo.tctacos.invalid', customer: 'ana.rivera@demo.tctacos.invalid' };
const ORIGIN = 'http://localhost:3457';

before(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await initDatabaseEnvironment(db, 'demo');
  await seedCatalog(db);
  creds = (await provisionDemo(db)).credentials;
  for (const role of Object.keys(EMAIL) as (keyof typeof EMAIL)[]) {
    const r = await login(db, { email: EMAIL[role], password: creds.find((c) => c.email === EMAIL[role])!.password });
    who[role] = (await validateSession(db, r.token)).principal;
  }
});
after(() => db.close());

async function rejectsApi(p: Promise<unknown>, code: string, field?: string) {
  await assert.rejects(p, (e: ApiError) => {
    assert.ok(e instanceof ApiError, `expected ApiError, got ${(e as Error)?.message}`);
    assert.equal(e.code, code);
    if (field) assert.ok(e.details?.some((d) => d.field === field), `expected an issue on ${field}: ${JSON.stringify(e.details)}`);
    return true;
  });
}
const denied = (fn: (tx: Queryable) => Promise<unknown>, as: (f: (tx: Queryable) => Promise<unknown>) => Promise<unknown>) =>
  assert.rejects(as(fn), (e: { code?: string }) => { assert.equal(e.code, '42501'); return true; });
const idOf = async (table: string, slug: string) => (await db.query<{ id: string }>(`select id from app.${table} where slug = $1`, [slug]))[0].id;
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** data/*.js + content.js as the browser (or the page build) sees them. */
function site(files = ['data/business.js', 'data/menu.js', 'data/packages.js', 'data/faq.js', 'data/events.js', 'content.js', 'landing-render.js'], extra: object = {}) {
  const w: Record<string, any> = { ...extra };
  w.window = w;
  vm.createContext(w);
  for (const f of files) vm.runInContext(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), w, { filename: f });
  return w;
}

async function serve<T>(fn: (call: (path: string, init?: RequestInit) => Promise<Response>) => Promise<T>, database: Db | null = db, env = 'demo'): Promise<T> {
  const server = createServer((req, res) => { void router(req, res); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const saved = { env: process.env.APP_ENV, origins: process.env.APP_ORIGINS, url: process.env.DATABASE_URL };
  process.env.APP_ENV = env; process.env.APP_ORIGINS = ORIGIN; delete process.env.DATABASE_URL;
  useDatabase(database);
  try { return await fn((path, init) => fetch(base + path, init)); } finally {
    server.close(); useDatabase(null);
    for (const [k, v] of [['APP_ENV', saved.env], ['APP_ORIGINS', saved.origins], ['DATABASE_URL', saved.url]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

// ---------------------------------------------------------------- reading
test('public content: the database says exactly what the site said before', async () => {
  const c = await getPublicContent(db);
  const w = site();
  const ids = (l: { id: string }[]) => l.map((x) => x.id);
  assert.deepEqual(ids(c.menu.categories), plain(ids(w.TC_MENU.categories)));
  assert.deepEqual(ids(c.menu.items), plain(ids(w.TC_MENU.items)));
  assert.deepEqual(c.menu.items.map((i) => [i.name, i.description, i.image]), plain(w.TC_MENU.items.map((i: any) => [i.name, i.description, i.image])));
  assert.deepEqual(c.packages.map((p) => [p.id, p.startingPriceCents / 100, p.name, p.idealFor, p.featured]),
    plain(w.TC_PACKAGES.packages.map((p: any) => [p.id, p.startingPrice, p.name, p.idealFor, p.featured])));
  assert.deepEqual(c.packages[0].included, plain(w.TC_PACKAGES.included.map((x: any) => ({ id: x.id, title: x.title, body: x.body }))));
  assert.deepEqual(c.faq.map((q) => [q.id, q.category, q.event, q.home, q.chatLink, q.q, q.a]),
    plain(w.TC_FAQ.items.map((q: any) => [q.id, q.category, q.event ?? null, q.home ?? null, !!q.chatLink, q.q, q.a])));
  assert.deepEqual(c.addOns, [], 'no add-on is approved yet');
  assert.deepEqual(c.announcements, []);
  assert.deepEqual(c.business.serviceArea, ['Kennewick', 'Pasco', 'Richland']);
  assert.equal(c.business.depositCents, 20000);
  assert.equal(c.business.instagram, w.TC_BUSINESS.instagram);
  assert.equal(c.business.status.state, 'accepting');
  for (const unverified of ['email', 'phone', 'hours'] as const) assert.equal(c.business[unverified], null, `${unverified} is not confirmed yet`);
});

test('public content: every text has English and Spanish', async () => {
  const c = await getPublicContent(db);
  let pairs = 0;
  (function walk(x: unknown) {
    if (!x || typeof x !== 'object') return;
    if ('en' in x) { pairs++; assert.ok((x as any).en && (x as any).es, JSON.stringify(x)); return; }
    Object.values(x).forEach(walk);
  })(c);
  assert.ok(pairs > 80);
});

test('public content: no internal fields, ever', async () => {
  const json = JSON.stringify(await getPublicContent(db));
  for (const key of ['hold_duration', 'holdDuration', 'truck_count', 'max_events', 'is_active', 'is_approved', 'is_published', 'created_at', 'updated_at', 'password', 'customer_id', 'user_id']) {
    assert.ok(!json.includes(key), `${key} must not be public`);
  }
});

test('visitor role: reads published rows and public columns only, writes nothing', async () => {
  const visitor = (f: (tx: Queryable) => Promise<unknown>) => withVisitor(db, f);
  const relations = await db.query<{ t: string; kind: string }>(`select relname as t, relkind::text as kind from pg_class where relnamespace = 'app'::regnamespace and relkind in ('r','v')`);
  const open = new Set(['business_settings', 'menu_categories', 'menu_items', 'packages', 'package_inclusions', 'add_ons', 'faq_items', 'announcements']);
  for (const { t, kind } of relations) {
    await denied((tx) => tx.query(`select * from app.${t}`), visitor);              // never every column, even on public tables
    if (!open.has(t)) await denied((tx) => tx.query(`select count(*) from app.${t}`), visitor);
    if (kind === 'r') for (const sql of [`delete from app.${t}`, `insert into app.${t} default values`]) await denied((tx) => tx.query(sql), visitor);
  }
  await denied((tx) => tx.query(`update app.packages set starting_price_cents = 1`), visitor);
  await denied((tx) => tx.query(`update app.business_settings set operating_status = 'closed'`), visitor);
  await denied((tx) => tx.query(`select hold_duration_minutes from app.business_settings`), visitor);
  // The visitor role is left again after the transaction
  assert.notEqual((await db.query<{ u: string }>('select current_user as u'))[0].u, 'site_visitor');
});

// ---------------------------------------------------------------- publishing
test('menu: disabling an item or category removes it from the website, enabling brings it back', async () => {
  const id = await idOf('menu_items', 'quesabirria');
  await setPublished(db, who.admin, 'menu_item', id, false);
  assert.ok(!(await getPublicContent(db)).menu.items.some((i) => i.id === 'quesabirria'));
  await setPublished(db, who.admin, 'menu_item', id, true);
  assert.ok((await getPublicContent(db)).menu.items.some((i) => i.id === 'quesabirria'));

  const before = await getPublicContent(db);
  const cat = before.menu.categories[0].id;
  const catId = await idOf('menu_categories', cat);
  await setPublished(db, who.owner, 'menu_category', catId, false);
  const c = await getPublicContent(db);
  assert.ok(!c.menu.categories.some((x) => x.id === cat));
  assert.ok(!c.menu.items.some((x) => x.category === cat), 'dishes of a hidden category are hidden too');
  await setPublished(db, who.owner, 'menu_category', catId, true);
  assert.deepEqual((await getPublicContent(db)).menu, before.menu);
});

test('packages: a price change is public at once; an unpublished package disappears', async () => {
  const id = await idOf('packages', 'grand-fiesta');
  await updatePackagePrice(db, who.owner, id, 225000);
  assert.equal((await getPublicContent(db)).packages.find((p) => p.id === 'grand-fiesta')?.startingPriceCents, 225000);
  for (const bad of [0, -100, 10.5, 99]) await rejectsApi(updatePackagePrice(db, who.owner, id, bad), 'VALIDATION_ERROR', 'startingPriceCents');
  await setPublished(db, who.owner, 'package', id, false);
  assert.deepEqual((await getPublicContent(db)).packages.map((p) => p.id), ['backyard-fiesta', 'signature-celebration']);
  await setPublished(db, who.owner, 'package', id, true);
  await updatePackagePrice(db, who.owner, id, 200000);
  const [a] = await db.query<{ actor_id: string; changed: string[] }>(
    `select actor_id, changed from app.audit_records where table_name = 'packages' and record_id = $1 order by id desc limit 1`, [id]);
  assert.equal(a.actor_id, who.owner.userId);
  assert.deepEqual(a.changed, ['starting_price_cents']);
});

test('add-ons and FAQs: new records stay private until approved / published', async () => {
  const addOn = await createContent(db, who.admin, 'add_on', { slug: 'test-add-on', nameEn: 'Test add-on', nameEs: 'Extra de prueba', pricingUnit: 'per_guest', priceCents: 250 });
  const faq = await createContent(db, who.admin, 'faq', { slug: 'test-faq', category: 'food', questionEn: 'Q?', questionEs: '¿P?', answerEn: 'A', answerEs: 'R' });
  let c = await getPublicContent(db);
  assert.equal(c.addOns.length, 0);
  assert.ok(!c.faq.some((q) => q.id === 'test-faq'));
  await setPublished(db, who.admin, 'add_on', addOn.id, true);
  await setPublished(db, who.admin, 'faq', faq.id, true);
  c = await getPublicContent(db);
  assert.deepEqual(c.addOns, [{ id: 'test-add-on', name: { en: 'Test add-on', es: 'Extra de prueba' }, description: null, pricingUnit: 'per_guest', priceCents: 250 }]);
  assert.ok(c.faq.some((q) => q.id === 'test-faq'));
  await rejectsApi(changeContent(db, who.admin, 'add_on', addOn.id, { values: { pricingUnit: 'quoted' } }), 'VALIDATION_ERROR', 'priceCents');
  // A duplicate id is refused by the database (the API layer turns 23505 into 409)
  await assert.rejects(createContent(db, who.admin, 'faq', { slug: 'test-faq', category: 'food', questionEn: 'Q?', questionEs: '¿P?', answerEn: 'A', answerEs: 'R' }), (e: { code?: string }) => e.code === '23505');
  await rejectsApi(changeContent(db, who.admin, 'faq', faq.id, { values: { slug: 'renamed' } }), 'VALIDATION_ERROR', 'slug');
  await db.query(`delete from app.add_ons where slug = 'test-add-on'`);
  await db.query(`delete from app.faq_items where slug = 'test-faq'`);
});

// ---------------------------------------------------------------- announcements
test('announcements: draft -> published, appear and expire on schedule, button rules', async () => {
  const base = { type: 'vacation', titleEn: 'Back soon', titleEs: 'Volvemos pronto', messageEn: 'Away this week.', messageEs: 'Fuera esta semana.' };
  const shown = async () => (await getPublicContent(db)).announcements.map((a) => a.id);
  const at = (minutes: number) => new Date(Date.now() + minutes * 60e3).toISOString();

  const a = await createContent(db, who.admin, 'announcement', base);
  assert.deepEqual(await shown(), [], 'a draft is private');
  await setPublished(db, who.admin, 'announcement', a.id, true);
  assert.deepEqual(await shown(), [a.id]);

  await changeContent(db, who.admin, 'announcement', a.id, { values: { startsAt: at(60) } });
  assert.deepEqual(await shown(), [], 'not before its start');
  await changeContent(db, who.admin, 'announcement', a.id, { values: { startsAt: at(-60), endsAt: at(60) } });
  const live = (await getPublicContent(db)).announcements[0];
  assert.equal(live.id, a.id);
  assert.equal(Date.parse(live.endsAt!) > Date.now(), true);
  assert.deepEqual(live.title, { en: 'Back soon', es: 'Volvemos pronto' });
  await changeContent(db, who.admin, 'announcement', a.id, { values: { endsAt: at(-1) } });
  assert.deepEqual(await shown(), [], 'gone after its end');

  await rejectsApi(changeContent(db, who.admin, 'announcement', a.id, { values: { startsAt: at(10), endsAt: at(5) } }), 'VALIDATION_ERROR', 'endsAt');
  await rejectsApi(changeContent(db, who.admin, 'announcement', a.id, { values: { endsAt: '2027-01-01' } }), 'VALIDATION_ERROR', 'endsAt');
  await rejectsApi(changeContent(db, who.admin, 'announcement', a.id, { values: { ctaUrl: '/menu' } }), 'VALIDATION_ERROR', 'ctaUrl');
  for (const bad of ['javascript:alert(1)', '//evil.example', 'http://plain.example', '/\\evil.example', 'data:text/html,x']) {
    await rejectsApi(changeContent(db, who.admin, 'announcement', a.id, { values: { ctaLabelEn: 'Go', ctaLabelEs: 'Ir', ctaUrl: bad } }), 'VALIDATION_ERROR', 'ctaUrl');
    await assert.rejects(db.query(`update app.announcements set cta_label_en = 'x', cta_label_es = 'x', cta_url = $2 where id = $1`, [a.id, bad]), (e: { code?: string }) => e.code === '23514');
  }
  await changeContent(db, who.admin, 'announcement', a.id, { values: { endsAt: null, ctaLabelEn: 'See the menu', ctaLabelEs: 'Ver el menú', ctaUrl: '/menu' } });
  assert.deepEqual((await getPublicContent(db)).announcements[0].cta, { label: { en: 'See the menu', es: 'Ver el menú' }, href: '/menu' });

  await setPublished(db, who.admin, 'announcement', a.id, false);
  assert.deepEqual(await shown(), []);
  await changeContent(db, who.admin, 'announcement', a.id, { values: { titleEs: null } });
  await rejectsApi(setPublished(db, who.admin, 'announcement', a.id, true), 'VALIDATION_ERROR', 'titleEs');
  await deleteAnnouncement(db, who.admin, a.id);
  await rejectsApi(deleteAnnouncement(db, who.admin, a.id), 'NOT_FOUND');
});

// ---------------------------------------------------------------- settings + status
test('status: every state reaches the website; wording must be bilingual and never lingers', async () => {
  for (const status of ['approval_required', 'limited', 'paused', 'closed', 'accepting']) {
    await setOperatingStatus(db, who.owner, { status });
    assert.deepEqual((await getPublicContent(db)).business.status, { state: status, message: null, resumesOn: null });
  }
  await setOperatingStatus(db, who.owner, { status: 'paused', messageEn: 'Back in May.', messageEs: 'Volvemos en mayo.', resumesOn: '2027-05-01' });
  assert.deepEqual((await getPublicContent(db)).business.status, { state: 'paused', message: { en: 'Back in May.', es: 'Volvemos en mayo.' }, resumesOn: '2027-05-01' });
  await rejectsApi(setOperatingStatus(db, who.owner, { status: 'paused', messageEn: 'English only' }), 'VALIDATION_ERROR', 'messageEs');
  await rejectsApi(setOperatingStatus(db, who.owner, { status: 'accepting', resumesOn: '2027-05-01' }), 'VALIDATION_ERROR', 'resumesOn');
  await rejectsApi(setOperatingStatus(db, who.owner, { status: 'guaranteed' }), 'VALIDATION_ERROR', 'status');
  await setOperatingStatus(db, who.owner, { status: 'accepting' });
  assert.equal((await getPublicContent(db)).business.status.message, null);
});

test('settings: contact, hours, cities and deposit; invalid input is refused', async () => {
  const original = await readBusinessSettings(db, who.admin);
  const hours = [{ day: 1, opens: '09:00', closes: '17:00' }];
  await updateBusinessSettings(db, who.admin, { publicEmail: 'Test@Example.com', publicPhone: '509-555-0100', serviceArea: ['Kennewick', 'West Richland'], depositCents: 25000, businessHours: hours });
  const b = (await getPublicContent(db)).business;
  assert.deepEqual([b.email, b.phone, b.serviceArea, b.depositCents, b.hours], ['test@example.com', '509-555-0100', ['Kennewick', 'West Richland'], 25000, hours]);
  for (const [bad, field] of [
    [{ serviceArea: [] }, 'serviceArea'], [{ businessHours: [{ day: 1, opens: '17:00', closes: '09:00' }] }, 'businessHours[0].closes'],
    [{ businessHours: [{ day: 7, opens: '09:00', closes: '10:00' }] }, 'businessHours[0].day'], [{ instagramUrl: 'https://evil.example/' }, 'instagramUrl'],
    [{ depositCents: 0 }, 'depositCents'], [{ holdDurationMinutes: 5 }, 'holdDurationMinutes'], [{}, '(body)'],
  ] as const) await rejectsApi(updateBusinessSettings(db, who.admin, bad), 'VALIDATION_ERROR', field);
  await updateBusinessSettings(db, who.admin, { publicEmail: null, publicPhone: null, serviceArea: original.service_area, depositCents: original.deposit_cents, businessHours: null });
});

// ---------------------------------------------------------------- authorization
test('authorization: staff and customers can change nothing, in code and in the database', async () => {
  const id = await idOf('packages', 'grand-fiesta');
  for (const p of [who.staff, who.customer]) {
    await rejectsApi(listContent(db, p), 'FORBIDDEN');
    await rejectsApi(updatePackagePrice(db, p, id, 100), 'FORBIDDEN');
    await rejectsApi(createContent(db, p, 'announcement', {}), 'FORBIDDEN');
    await rejectsApi(setOperatingStatus(db, p, { status: 'closed' }), 'FORBIDDEN');
    await rejectsApi(updateBusinessSettings(db, p, { depositCents: 100 }), 'FORBIDDEN');
    // Even with the code check bypassed, RLS refuses
    const raw = (sql: string) => withPrincipal(db, p, (tx) => tx.query(sql));
    assert.equal((await raw(`update app.packages set starting_price_cents = 1 returning id`)).length, 0);
    assert.equal((await raw(`update app.business_settings set operating_status = 'closed' returning id`)).length, 0);
    assert.equal((await raw(`select id from app.faq_items`)).length, 0);
    assert.equal((await raw(`select id from app.announcements`)).length, 0);
    await assert.rejects(raw(`insert into app.announcements (title_en) values ('x')`), (e: { code?: string }) => e.code === '42501');
  }
  assert.equal((await getPublicContent(db)).packages.find((p) => p.id === 'grand-fiesta')?.startingPriceCents, 200000);
});

// ---------------------------------------------------------------- first load
test('first load: insert-only — repeating it never undoes an edit', async () => {
  assert.doesNotMatch(catalogSql(), /\b(delete|drop|truncate)\b/i);
  const id = await idOf('packages', 'grand-fiesta');
  const item = await idOf('menu_items', 'sodas').catch(() => null) ?? (await db.query<{ id: string }>(`select id from app.menu_items order by sort_order desc limit 1`))[0].id;
  await updatePackagePrice(db, who.owner, id, 230000);
  await setPublished(db, who.owner, 'menu_item', item, false);
  const before = await listContent(db, who.owner);
  await seedCatalog(db);
  assert.deepEqual(await listContent(db, who.owner), before);
  await updatePackagePrice(db, who.owner, id, 200000);
  await setPublished(db, who.owner, 'menu_item', item, true);
});

test('first load: a database from before 0009 gets the new fields and keeps its records', async () => {
  const old = await createPgliteDb();
  try {
    await migrate(old);
    await seedCatalog(old);
    // Put it back in the shape Section 07/08 left behind
    await old.query(`update app.package_inclusions set slug = null, body_en = null, body_es = null, label_en = replace(label_en, '{deposit}', '$200'), label_es = replace(label_es, '{deposit}', '$200')`);
    await old.query(`update app.menu_items set image_alt_en = null, image_alt_es = null`);
    await old.query(`update app.packages set starting_price_cents = 210000 where slug = 'grand-fiesta'`);
    const ids = await old.query(`select id from app.package_inclusions order by id`);
    await seedCatalog(old);
    assert.deepEqual(await old.query(`select id from app.package_inclusions order by id`), ids);
    const c = await getPublicContent(old);
    assert.deepEqual(c.packages[0].included.map((x) => x.id), ['onsite', 'menu', 'deposit', 'review']);
    assert.equal(c.packages[0].included[2].title.en, '{deposit} reserves your date');
    assert.ok(c.packages[0].included.every((x) => x.body));
    assert.ok(c.menu.items.every((i) => i.image?.alt));
    assert.equal(c.packages[1].startingPriceCents, 210000, 'an edited price is kept');
  } finally { await old.close(); }
});

// ---------------------------------------------------------------- HTTP
test('http: /api/content is public and cacheable; failures are not cached and say nothing internal', async () => {
  await serve(async (call) => {
    const r = await call('/api/content');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control') ?? '', /s-maxage=30/);
    assert.equal(r.headers.get('x-app-environment'), 'demo');
    assert.equal(r.headers.get('set-cookie'), null);
    assert.equal(((await r.json()) as { version: number }).version, 1);
    assert.equal((await call('/api/content', { method: 'POST', body: '{}', headers: { origin: ORIGIN, 'content-type': 'application/json' } })).status, 405);
    assert.equal((await call('/api/nope')).status, 404);
    assert.equal((await call('/api/constructor')).status, 404);
    assert.equal((await call('/api?__path=content')).status, 200, 'path passed by the rewrite');
  });
  // no database configured
  await serve(async (call) => {
    const r = await call('/api/content');
    assert.equal(r.status, 503);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const body = await r.text();
    assert.doesNotMatch(body, /postgres|DATABASE_URL|select|password/i);
  }, null);
  // demo database behind a live deployment
  await serve(async (call) => {
    const r = await call('/api/content');
    assert.equal(r.status, 503);
    assert.equal(((await r.json()) as { error: { reason: string } }).error.reason, 'environment_mismatch');
  }, db, 'live');
  // migrated but not loaded yet
  const empty = await createPgliteDb();
  try {
    await migrate(empty);
    await initDatabaseEnvironment(empty, 'demo');
    await serve(async (call) => {
      const r = await call('/api/content');
      assert.equal(r.status, 503);
      assert.equal(((await r.json()) as { error: { reason: string } }).error.reason, 'content_not_loaded');
    }, empty);
  } finally { await empty.close(); }
});

test('http: content management needs an owner or administrator and a trusted origin', async () => {
  await serve(async (call) => {
    const signIn = async (email: string) => ((await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ email, password: creds.find((c) => c.email === email)!.password }) })).headers.get('set-cookie') ?? '').split(';')[0];
    const send = (path: string, method: string, body: unknown, cookie = '', origin = ORIGIN) =>
      call(path, { method, headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify(body) });
    const id = await idOf('packages', 'backyard-fiesta');
    const change = { type: 'package', id, values: { startingPriceCents: 110000 } };
    assert.equal((await send('/api/admin/content', 'PATCH', change)).status, 401);
    assert.equal((await send('/api/admin/settings', 'PATCH', { operatingStatus: { status: 'closed' } })).status, 401);
    assert.equal((await send('/api/admin/content', 'PATCH', change, await signIn(EMAIL.staff))).status, 403);
    assert.equal((await send('/api/admin/content', 'PATCH', change, await signIn(EMAIL.customer))).status, 403);
    const admin = await signIn(EMAIL.admin);
    assert.equal((await send('/api/admin/content', 'PATCH', change, admin, 'https://evil.example')).status, 403);

    assert.equal((await send('/api/admin/content', 'PATCH', change, admin)).status, 200);
    assert.equal(((await (await call('/api/content')).json()) as any).packages[0].startingPriceCents, 110000);
    await send('/api/admin/content', 'PATCH', { ...change, values: { startingPriceCents: 100000 } }, admin);

    const made = await send('/api/admin/content', 'POST', { type: 'announcement', values: { titleEn: 'Hi' } }, admin);
    assert.equal(made.status, 201);
    const record = ((await made.json()) as { record: { id: string; status: string } }).record;
    assert.equal(record.status, 'draft');
    // edit + publish is all or nothing
    const half = await send('/api/admin/content', 'PATCH', { type: 'announcement', id: record.id, values: { titleEn: 'Changed' }, published: true }, admin);
    assert.equal(half.status, 422);
    const [row] = await db.query<{ title_en: string }>(`select title_en from app.announcements where id = $1`, [record.id]);
    assert.equal(row.title_en, 'Hi');
    assert.equal((await send('/api/admin/content', 'DELETE', { type: 'package', id }, admin)).status, 422, 'only announcements can be deleted');
    assert.equal((await send('/api/admin/content', 'DELETE', { type: 'announcement', id: record.id }, admin)).status, 200);

    assert.equal((await send('/api/admin/settings', 'PATCH', { operatingStatus: { status: 'limited' } }, admin)).status, 200);
    assert.equal(((await (await call('/api/admin/settings', { headers: { cookie: admin } })).json()) as any).settings.operating_status, 'limited');
    await send('/api/admin/settings', 'PATCH', { operatingStatus: { status: 'accepting' } }, admin);
  });
});

// ---------------------------------------------------------------- website helpers (content.js)
test('site text: database text is escaped, only safe links become links, tokens follow the data', () => {
  const { TCContent: C, TC_PACKAGES, TC_EVENTS, TC_BUSINESS, TCLanding } = site();
  assert.equal(C.rich('<img src=x onerror=alert(1)> & "q"', 'en'), '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot;');
  assert.equal(C.rich('[menu](/menu)', 'en'), '<a href="/menu">menu</a>');
  for (const bad of ['javascript:alert(1)', '//evil.example', 'http://x.example', '/\\evil']) assert.doesNotMatch(C.rich(`[x](${bad})`, 'en'), /<a/);
  assert.doesNotMatch(C.rich('[x](/a"onmouseover="alert(1))', 'en'), /onmouseover="/);
  assert.equal(C.tokens('{deposit} {from} {places} {nope}', 'es'), '$200 $1,000 Kennewick, Pasco y Richland {nope}');
  assert.equal(C.tokens('{packages}', 'en'), '$1,000 (Backyard Fiesta), $2,000 (Grand Fiesta) and $3,000 (Signature Celebration)');
  TC_BUSINESS.serviceArea.push('<b onclick=alert(1)>x');
  TC_PACKAGES.packages[0].name.en = '<i>x</i>';
  const events = TCLanding.html;
  assert.doesNotMatch(events.faqPage('en') + events.guide(TC_EVENTS.events[0], 'en') + TC_EVENTS.events.map((e: unknown) => events.guide(e, 'en')).join(''), /<b onclick|<i>x/);
  TC_BUSINESS.serviceArea.pop();
  TC_PACKAGES.packages[0].name.en = 'Backyard Fiesta';
  assert.equal(C.money(1250.5), '$1,250.50');
  TC_PACKAGES.packages.forEach((p: { startingPrice: number }) => { p.startingPrice += 100; });
  assert.match(TCLanding.html.faqPage('en'), /start at \$1,100 \(Backyard Fiesta\), \$2,100/);
  assert.doesNotMatch(TCLanding.html.faqPage('es'), /[{}]/, 'no unfilled tokens');
});

test('site fallback: data files alone never claim a booking status', () => {
  const w = site();
  assert.equal(w.TC_BUSINESS.status, null);
  assert.equal(w.TCContent.state, 'fallback');
});

test('deploy: api/index.mjs matches the sources and carries no secrets or development database', async () => {
  const { bundle } = await import('../scripts/build-api.mjs' as string) as { bundle: () => Promise<string> };
  const built = readFileSync(new URL('../api/index.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(built, await bundle(), 'run npm run build:api');
  assert.doesNotMatch(built, /postgres(ql)?:\/\/[^\s"'`]+:[^\s"'`]+@|service_role|sb_secret/);
  for (const c of creds) assert.ok(!built.includes(c.password));
});
