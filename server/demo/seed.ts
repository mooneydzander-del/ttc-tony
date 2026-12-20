/**
 * Demo environment data — fictional records for showing and testing the
 * system. Runs ONLY in a database stamped 'demo': both this code and the
 * SQL (app.demo_reset) refuse anywhere else.
 *
 * Everything is visibly labelled: names end in "(Demo …)", emails use the
 * reserved `.invalid` domain, phones use the fictional 555-01xx range,
 * venues are "Demo Venue …", payments use the `simulated` provider.
 * Amounts on demo quotes/bookings are fictional test figures.
 */
import type { Db } from '../db/client.ts';
import { lit } from '../db/catalog.ts';
import { databaseEnvironment } from '../env.ts';
import { demoPlatformSql } from './platform.ts';
import { generatePassword, hashPassword } from '../auth/password.ts';
import type { Role } from '../auth/authz.ts';

export const DEMO_ACCOUNTS = [
  { key: 'owner', role: 'owner', email: 'owner@demo.tctacos.invalid', fullName: 'Demo Owner' },
  { key: 'admin', role: 'admin', email: 'admin@demo.tctacos.invalid', fullName: 'Demo Administrator' },
  { key: 'marco', role: 'staff', email: 'staff.marco@demo.tctacos.invalid', fullName: 'Marco Díaz (Demo Staff)' },
  { key: 'lucia', role: 'staff', email: 'staff.lucia@demo.tctacos.invalid', fullName: 'Lucía Torres (Demo Staff)' },
  { key: 'ana', role: 'customer', email: 'ana.rivera@demo.tctacos.invalid', fullName: 'Ana Rivera (Demo Customer)' },
  { key: 'ben', role: 'customer', email: 'ben.carter@demo.tctacos.invalid', fullName: 'Ben Carter (Demo Customer)' },
  { key: 'agency', role: 'agency', email: 'agency@demo.tctacos.invalid', fullName: 'Demo Agency' },
] as const satisfies readonly { key: string; role: Role; email: string; fullName: string }[];

export type DemoAccountKey = (typeof DEMO_ACCOUNTS)[number]['key'];
export interface DemoCredential { role: Role; email: string; password: string }

const PHONES: Record<string, string> = { ana: '509-555-0101', ben: '509-555-0102', marco: '509-555-0111', lucia: '509-555-0112' };

function accountSql(a: (typeof DEMO_ACCOUNTS)[number], hash: string): string {
  const v = `u_${a.key}`;
  const phone = lit(PHONES[a.key] ?? null);
  const lines: string[] = [];
  if (a.role === 'customer') {
    lines.push(`insert into app.customers (full_name, email, phone, preferred_language, notes)
      values (${lit(a.fullName)}, ${lit(a.email)}, ${phone}, 'en', 'Fictional demo record.') returning id into c_${a.key};`);
    lines.push(`insert into app.users (email, full_name, phone, role_code, customer_id)
      values (${lit(a.email)}, ${lit(a.fullName)}, ${phone}, 'customer', c_${a.key}) returning id into ${v};`);
  } else {
    lines.push(`insert into app.users (email, full_name, phone, role_code)
      values (${lit(a.email)}, ${lit(a.fullName)}, ${phone}, ${lit(a.role)}) returning id into ${v};`);
    if (a.role === 'staff') {
      lines.push(`insert into app.staff_members (user_id, full_name, phone, job_title)
        values (${v}, ${lit(a.fullName)}, ${phone}, 'Demo crew') returning id into s_${a.key};`);
    }
  }
  lines.push(`insert into app.user_credentials (user_id, password_hash) values (${v}, ${lit(hash)});`);
  return lines.join('\n  ');
}

/**
 * The demo data set as one SQL statement. With `accountHashes`, every
 * record (accounts included) is replaced; without, existing demo
 * accounts are kept and everything else is rebuilt.
 *
 * `firstLoad` produces an insert-only variant for an empty demo database
 * (no DELETE or UPDATE at all): it refuses if demo data is already there.
 */
export function demoSeedSql(accountHashes?: Partial<Record<DemoAccountKey, string>>, opts: { firstLoad?: boolean } = {}): string {
  const withAccounts = !!accountHashes;
  if (opts.firstLoad && !withAccounts) throw new Error('firstLoad needs account hashes');
  const clear = opts.firstLoad
    ? `-- insert-only first load: refuse if any demo data is already present
  if exists (select 1 from app.users) or exists (select 1 from app.customers) or exists (select 1 from app.staff_members)
     or exists (select 1 from app.bookings) or exists (select 1 from app.payments) or exists (select 1 from app.messages) then
    raise exception 'Demo data already present; use npm run demo:reset instead' using errcode = '55000';
  end if;`
    : `-- clear the previous demo data set (demo database only — checked above)
  delete from app.commission_payout_items;
  delete from app.commission_payouts;
  delete from app.commission_entries;
  delete from app.payment_events;
  delete from app.calendar_syncs;
  delete from app.portal_links;
  delete from app.rate_counters;
  delete from app.automation_events;
  delete from app.notifications;
  delete from app.messages;
  delete from app.contracts;
  delete from app.payments where kind = 'refund';
  delete from app.payments;
  delete from app.resource_allocations;
  delete from app.reservation_holds;
  delete from app.bookings;
  delete from app.quote_lines;
  delete from app.quotes;
  delete from app.customer_requests;
  delete from app.availability_blocks;
  ${withAccounts
    ? `delete from app.sessions;
  delete from app.users;
  delete from app.staff_members;
  delete from app.customers;`
    : `delete from app.users where role_code = 'customer' and lower(email) not in (${DEMO_ACCOUNTS.map((a) => lit(a.email)).join(', ')});   -- portal visitors
  delete from app.customers c where not exists (select 1 from app.users u where u.customer_id = c.id);
  delete from app.staff_members s where s.user_id is null;`}
  update app.integration_settings set mode = 'disabled' where mode <> 'disabled';`;
  const accounts = withAccounts
    ? DEMO_ACCOUNTS.map((a) => accountSql(a, accountHashes![a.key] ?? (() => { throw new Error(`Missing hash for ${a.key}`); })())).join('\n  ')
    : DEMO_ACCOUNTS.map((a) => `select id, customer_id into u_${a.key}, c_${a.key} from app.users where lower(email) = ${lit(a.email)};`
        + (a.role === 'staff' ? `\n  select id into s_${a.key} from app.staff_members where user_id = u_${a.key};` : '')).join('\n  ');

  return `do $seed$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  u_owner uuid; u_admin uuid; u_marco uuid; u_lucia uuid; u_ana uuid; u_ben uuid; u_agency uuid;
  c_owner uuid; c_admin uuid; c_marco uuid; c_lucia uuid; c_ana uuid; c_ben uuid; c_agency uuid; c_carla uuid;
  s_marco uuid; s_lucia uuid;
  t1 uuid; t2 uuid; t3 uuid; p_small uuid; p_std uuid; p_large uuid;
  r_ana uuid; r_ben uuid; r_carla uuid; q_ana uuid; q_ben uuid; q_carla uuid;
  b_ana uuid; b_ben uuid; b_carla uuid; h_ben uuid;
  ana_start timestamptz; ben_start timestamptz; carla_start timestamptz;
begin
  if app.current_environment() is distinct from 'demo' then
    raise exception 'Demo data can only be loaded in the demo environment' using errcode = '42501';
  end if;
  ${clear}

  -- accounts
  ${accounts}

  -- customers without an account (or when accounts were not provisioned)
  if c_ana is null then
    insert into app.customers (full_name, email, phone, notes) values ('Ana Rivera (Demo Customer)', 'ana.rivera@demo.tctacos.invalid', '509-555-0101', 'Fictional demo record.') returning id into c_ana;
  end if;
  if c_ben is null then
    insert into app.customers (full_name, email, phone, notes) values ('Ben Carter (Demo Customer)', 'ben.carter@demo.tctacos.invalid', '509-555-0102', 'Fictional demo record.') returning id into c_ben;
  end if;
  insert into app.customers (full_name, email, phone, preferred_language, notes)
    values ('Carla Gómez (Demo Customer)', 'carla.gomez@demo.tctacos.invalid', '509-555-0103', 'es', 'Fictional demo record.') returning id into c_carla;
  if s_marco is null then
    insert into app.staff_members (full_name, phone, job_title) values ('Marco Díaz (Demo Staff)', '509-555-0111', 'Demo crew') returning id into s_marco;
  end if;
  if s_lucia is null then
    insert into app.staff_members (full_name, phone, job_title) values ('Lucía Torres (Demo Staff)', '509-555-0112', 'Demo crew') returning id into s_lucia;
  end if;

  select id into t1 from app.trucks where code = 'truck-1';
  select id into t2 from app.trucks where code = 'truck-2';
  select id into t3 from app.trucks where code = 'truck-3';
  select id into p_small from app.packages where sort_order = 1 order by sort_order limit 1;
  select id into p_std from app.packages where sort_order = 2 order by sort_order limit 1;
  select id into p_large from app.packages where sort_order = 3 order by sort_order limit 1;

  ana_start   := ((today + 30) + time '17:00') at time zone 'America/Los_Angeles';
  ben_start   := ((today + 45) + time '12:00') at time zone 'America/Los_Angeles';
  carla_start := ((today + 20) + time '11:00') at time zone 'America/Los_Angeles';

  -- requests
  insert into app.customer_requests (customer_id, source, status, event_type, event_date, guest_count, package_id, venue_city, message)
    values (c_ana, 'website', 'booked', 'wedding', today + 30, 150, p_large, 'Kennewick', 'Demo request: taco catering for our wedding reception.') returning id into r_ana;
  insert into app.customer_requests (customer_id, source, status, event_type, event_date, guest_count, package_id, venue_city, message)
    values (c_ben, 'chat', 'booked', 'birthday', today + 45, 40, p_small, 'Pasco', 'Demo request: backyard birthday party.') returning id into r_ben;
  insert into app.customer_requests (customer_id, source, status, event_type, event_date, guest_count, package_id, venue_city, message, language)
    values (c_carla, 'phone', 'booked', 'corporate', today + 20, 80, p_std, 'Richland', 'Solicitud demo: almuerzo de empresa.', 'es') returning id into r_carla;

  -- quotes (fictional test amounts, integer cents)
  insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, subtotal_cents, fee_cents, total_cents, deposit_cents, sent_at, accepted_at, notes)
    values (c_ana, r_ana, p_large, 'accepted', today + 30, 150, 300000, 15000, 315000, 20000, now() - interval '3 days', now() - interval '2 days', 'Demo quote.') returning id into q_ana;
  insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order) values
    (q_ana, 'package', p_large, 'Demo package line', 1, 300000, 300000, 1),
    (q_ana, 'fee', null, 'Demo travel fee', 1, 15000, 15000, 2);
  insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, subtotal_cents, total_cents, deposit_cents, sent_at, accepted_at, valid_until, notes)
    values (c_ben, r_ben, p_small, 'accepted', today + 45, 40, 100000, 100000, 20000, now() - interval '1 day', now() - interval '2 hours', now() + interval '14 days', 'Demo quote.') returning id into q_ben;
  insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order) values
    (q_ben, 'package', p_small, 'Demo package line', 1, 100000, 100000, 1);
  insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, subtotal_cents, total_cents, deposit_cents, sent_at, accepted_at, notes)
    values (c_carla, r_carla, p_std, 'accepted', today + 20, 80, 200000, 200000, 20000, now() - interval '6 days', now() - interval '5 days', 'Demo quote.') returning id into q_carla;
  insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order) values
    (q_carla, 'package', p_std, 'Demo package line', 1, 200000, 200000, 1);

  -- bookings
  insert into app.bookings (customer_id, request_id, quote_id, package_id, status, event_type, event_date, event_starts_at, event_ends_at,
                            guest_count, venue_name, venue_address, venue_city, total_cents, deposit_cents, confirmed_at, confirmed_by, notes)
    values (c_ana, r_ana, q_ana, p_large, 'confirmed', 'wedding', today + 30, ana_start, ana_start + interval '4 hours',
            150, 'Demo Venue — Riverside Hall', '100 Example Ave', 'Kennewick', 315000, 20000, now() - interval '2 days', u_admin, 'Demo booking.')
    returning id into b_ana;
  insert into app.bookings (customer_id, request_id, quote_id, package_id, status, event_type, event_date, event_starts_at, event_ends_at,
                            guest_count, venue_name, venue_address, venue_city, total_cents, deposit_cents, notes)
    values (c_ben, r_ben, q_ben, p_small, 'pending_review', 'birthday', today + 45, ben_start, ben_start + interval '3 hours',
            40, 'Demo Venue — Backyard', '200 Sample St', 'Pasco', 100000, 20000, 'Demo booking awaiting review.')
    returning id into b_ben;
  insert into app.bookings (customer_id, request_id, quote_id, package_id, status, event_type, event_date, event_starts_at, event_ends_at,
                            guest_count, venue_name, venue_address, venue_city, total_cents, deposit_cents, confirmed_at, confirmed_by, notes)
    values (c_carla, r_carla, q_carla, p_std, 'confirmed', 'corporate', today + 20, carla_start, carla_start + interval '3 hours',
            80, 'Demo Venue — Office Park', '300 Placeholder Blvd', 'Richland', 200000, 20000, now() - interval '5 days', u_admin, 'Demo booking.')
    returning id into b_carla;

  -- trucks and crew
  insert into app.resource_allocations (booking_id, resource_type, truck_id, period, status) values
    (b_ana,   'truck', t1, tstzrange(ana_start - interval '1 hour', ana_start + interval '5 hours'), 'confirmed'),
    (b_carla, 'truck', t2, tstzrange(carla_start - interval '1 hour', carla_start + interval '4 hours'), 'confirmed');
  insert into app.resource_allocations (booking_id, resource_type, staff_id, period, status) values
    (b_ana,   'staff', s_marco, tstzrange(ana_start - interval '1 hour', ana_start + interval '5 hours'), 'confirmed'),
    (b_carla, 'staff', s_lucia, tstzrange(carla_start - interval '1 hour', carla_start + interval '4 hours'), 'confirmed');
  insert into app.reservation_holds (customer_id, request_id, booking_id, truck_id, event_date, period, status, expires_at, created_at)
    values (c_ben, r_ben, b_ben, t3, today + 45, tstzrange(ben_start - interval '1 hour', ben_start + interval '4 hours'), 'active', now() + interval '2 days', now())
    returning id into h_ben;
  insert into app.availability_blocks (scope, truck_id, kind, period, reason)
    values ('truck', t2, 'maintenance', tstzrange(((today + 10) + time '08:00') at time zone 'America/Los_Angeles', ((today + 10) + time '17:00') at time zone 'America/Los_Angeles'), 'Demo maintenance block');

  -- simulated payments
  insert into app.payments (booking_id, quote_id, kind, status, amount_cents, provider, provider_payment_id, paid_at) values
    (b_ana,   q_ana,   'deposit', 'succeeded', 20000, 'simulated', 'sim_demo_' || gen_random_uuid(), now() - interval '2 days'),
    (b_carla, q_carla, 'deposit', 'succeeded', 20000, 'simulated', 'sim_demo_' || gen_random_uuid(), now() - interval '5 days');
  insert into app.payments (booking_id, hold_id, kind, status, amount_cents, provider, provider_payment_id)
    values (b_ben, h_ben, 'deposit', 'pending', 20000, 'simulated', 'sim_demo_' || gen_random_uuid());


  -- test messages
  insert into app.messages (customer_id, booking_id, channel, direction, status, body, occurred_at) values
    (c_ana, b_ana, 'chat', 'inbound', 'received', 'Demo message: we would love tacos for our reception. Is the date open?', now() - interval '4 days'),
    (c_ana, b_ana, 'chat', 'outbound', 'sent', 'Demo reply: thanks! Your booking is confirmed — details are in your account.', now() - interval '2 days'),
    (c_ana, b_ana, 'note', 'internal', 'logged', 'Demo internal note: set up near the patio entrance.', now() - interval '2 days'),
    (c_ben, b_ben, 'email', 'inbound', 'received', 'Demo message: can we add a few more guests?', now() - interval '1 day');

  if u_admin is not null then
    insert into app.notifications (recipient_type, user_id, channel, template, payload)
      values ('user', u_admin, 'in_app', 'booking.pending_review', jsonb_build_object('demo', true, 'booking_id', b_ben));
  end if;
  insert into app.notifications (recipient_type, customer_id, channel, template, payload, status, sent_at)
    values ('customer', c_ana, 'email', 'booking.confirmed', jsonb_build_object('demo', true, 'booking_id', b_ana), 'sent', now() - interval '2 days');

  insert into app.automation_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key, status, last_error)
    values ('booking.confirmed', 'booking', b_ana, jsonb_build_object('demo', true), 'demo-booking-confirmed-' || b_ana, 'skipped',
            'Integrations are simulated in the demo environment.');
end
$seed$;`;
}

export interface DemoCounts { customers: number; bookings: number; payments: number; messages: number; users: number }

async function counts(db: Db): Promise<DemoCounts> {
  const [r] = await db.query<DemoCounts>(`select
    (select count(*)::int from app.customers) as customers, (select count(*)::int from app.bookings) as bookings,
    (select count(*)::int from app.payments) as payments, (select count(*)::int from app.messages) as messages,
    (select count(*)::int from app.users) as users`);
  return r;
}

async function assertDemo(db: Db): Promise<void> {
  if ((await databaseEnvironment(db)) !== 'demo') throw new Error('Refusing: this database is not stamped as the demo environment.');
}

/** Generate fresh demo passwords and their hashes (passwords shown once). */
export async function newDemoCredentials(): Promise<{ credentials: DemoCredential[]; hashes: Record<DemoAccountKey, string> }> {
  const credentials: DemoCredential[] = [];
  const hashes = {} as Record<DemoAccountKey, string>;
  for (const a of DEMO_ACCOUNTS) {
    const password = generatePassword(20);
    credentials.push({ role: a.role, email: a.email, password });
    hashes[a.key] = await hashPassword(password);
  }
  return { credentials, hashes };
}

/** Rebuild everything, including demo accounts with new passwords. */
export async function provisionDemo(db: Db, requestId = 'demo-provision'): Promise<{ credentials: DemoCredential[]; counts: DemoCounts }> {
  await assertDemo(db);
  const { credentials, hashes } = await newDemoCredentials();
  await db.transaction(async (tx) => { await tx.query(demoSeedSql(hashes)); await tx.query(demoPlatformSql()); }, { actorType: 'system', requestId });
  return { credentials, counts: await counts(db) };
}

/** Restore the fictional records, keeping the existing demo accounts and passwords. */
export async function resetDemo(db: Db, opts: { requestId?: string; actorId?: string } = {}): Promise<DemoCounts> {
  await assertDemo(db);
  await db.transaction(async (tx) => { await tx.query(demoSeedSql()); await tx.query(demoPlatformSql()); }, { actorType: opts.actorId ? 'user' : 'system', actorId: opts.actorId ?? null, requestId: opts.requestId ?? 'demo-reset' });
  return counts(db);
}
