/**
 * Demo settings for the booking platform: simulated connections, test
 * rules, a fictional agreement. Runs after the demo records, only in a
 * database stamped 'demo'. Every invented rule says "demo" in its name.
 * Live starts with none of this: Tony enters his own rules.
 */
import { createHash } from 'node:crypto';
import { lit } from '../db/catalog.ts';

const TITLE = { en: 'Demo catering agreement (not a real contract)', es: 'Acuerdo demo de catering (no es un contrato real)' };
const BODY = {
  en: `DEMO TEXT. This agreement is fictional and only shows how signing works.

Customer: {customer}
Booking: {booking}
Event: {date}, {start} to {end}, {guests} guests
Place: {venue}

1. The total is {total}. A deposit of {deposit} reserves the date. The remaining {balance} is paid later.
2. TC Tacos Catering cooks on-site from a food truck. The customer provides a level place to park.
3. Cancellation (demo rule): {cancellation}

Typing your name below counts as your signature in this demo.`,
  es: `TEXTO DEMO. Este acuerdo es ficticio y solo muestra cómo funciona la firma.

Cliente: {customer}
Reserva: {booking}
Evento: {date}, de {start} a {end}, {guests} invitados
Lugar: {venue}

1. El total es {total}. Un depósito de {deposit} aparta la fecha. Los {balance} restantes se pagan después.
2. TC Tacos Catering cocina en el lugar desde un food truck. El cliente ofrece un sitio nivelado para estacionar.
3. Cancelación (regla demo): {cancellation}

Escribir tu nombre abajo cuenta como tu firma en este demo.`,
};
const CANCEL = { en: 'Demo rule: the deposit is refunded when the event is cancelled 14 days or more before the date.', es: 'Regla demo: el depósito se devuelve si el evento se cancela 14 días o más antes de la fecha.' };

/** Ben's agreement, ready to sign; Ana's and Carla's, already signed. */
function contract(email: string, name: string, facts: Record<string, string>, signed: boolean, lang: 'en' | 'es' = 'en'): string {
  const body = BODY[lang].replace(/\{(\w+)\}/g, (all, k: string) => ({ customer: name, cancellation: CANCEL[lang], ...facts })[k] ?? all);
  const hash = createHash('sha256').update(`${TITLE[lang]}\n\n${body}`).digest('hex');
  return `insert into app.contracts (booking_id, template_id, version, status, language, title, body, document_sha256, sent_at${signed ? ', signed_at, signer_name' : ''})
  select b.id, (select id from app.contract_templates where status = 'approved'), 1, '${signed ? 'signed' : 'sent'}', '${lang}', ${lit(TITLE[lang])}, ${lit(body)}, '${hash}', now() - interval '3 hours'${signed ? `, now() - interval '2 hours', ${lit(name)}` : ''}
    from app.bookings b join app.customers c on c.id = b.customer_id where c.email = ${lit(email)} and not exists (select 1 from app.contracts k where k.booking_id = b.id);`;
}

export function demoPlatformSql(): string {
  return `do $platform$ begin
  if app.current_environment() is distinct from 'demo' then raise exception 'Demo settings can only be loaded in the demo environment' using errcode = '42501'; end if;
update app.booking_policy set requests_enabled = true, instant_booking = true, one_event_per_truck_day = true, default_event_minutes = 180, setup_minutes = 60, teardown_minutes = 60, min_notice_days = 3, max_advance_days = 365,
  min_guests = 20, max_guests = 400, quote_valid_days = 14, balance_due_days = 7, deposit_refund_days = 14, require_agreement = true, reminder_days = '{7,1}', followup_days = 2,
  cancellation_policy_en = ${lit(CANCEL.en)}, cancellation_policy_es = ${lit(CANCEL.es)} where id;
update app.integration_settings set mode = 'simulated' where provider in ('payments','email','sms','web_push','google_calendar','n8n');
update app.commission_terms set is_active = true, amount_cents = 5000, agency_name = 'Demo Agency', agreed_at = coalesce(agreed_at, now()) where id;
delete from app.pricing_rules;
insert into app.pricing_rules (name, rule_type, label_en, label_es, amount_cents, percent_bps, min_guests, conditions, priority, is_active) values
  ('Demo: guests above 100', 'guest_count', 'Guests above 100 (demo rule)', 'Invitados arriba de 100 (regla demo)', 800, null, null, '{"per_guest_over": 100}', 10, true),
  ('Demo: travel Richland', 'travel', 'Travel (demo rule)', 'Traslado (regla demo)', 7500, null, null, '{"cities": ["Richland"]}', 20, true),
  ('Demo: weekend', 'day_of_week', 'Saturday (demo rule)', 'Sábado (regla demo)', null, 500, null, '{"days": [6]}', 30, true);
delete from app.promotions;
insert into app.promotions (code, name_en, name_es, percent_bps, is_active) values ('DEMO10', 'Demo code 10% off', 'Código demo 10% de descuento', 1000, true);
delete from app.message_templates;
delete from app.contract_templates;
insert into app.contract_templates (name, version, status, title_en, title_es, body_en, body_es, approved_at) values
  ('Demo agreement', 1, 'approved', ${lit(TITLE.en)}, ${lit(TITLE.es)}, ${lit(BODY.en)}, ${lit(BODY.es)}, now());
${contract('ana.rivera@demo.tctacos.invalid', 'Ana Rivera (Demo Customer)', { booking: 'demo record', date: 'see booking', start: '5:00 PM', end: '9:00 PM', guests: '150', venue: 'Demo Venue — Riverside Hall, Kennewick', total: '$3,150', deposit: '$200', balance: '$2,950' }, true)}
${contract('ben.carter@demo.tctacos.invalid', 'Ben Carter (Demo Customer)', { booking: 'demo record', date: 'see booking', start: '12:00 PM', end: '3:00 PM', guests: '40', venue: 'Demo Venue — Backyard, Pasco', total: '$1,000', deposit: '$200', balance: '$800' }, false)}
${contract('carla.gomez@demo.tctacos.invalid', 'Carla Gómez (Demo Customer)', { booking: 'registro demo', date: 'ver la reserva', start: '11:00 a. m.', end: '2:00 p. m.', guests: '80', venue: 'Demo Venue — Office Park, Richland', total: '$2,000', deposit: '$200', balance: '$1,800' }, true, 'es')}
insert into app.commission_entries (booking_id, payment_id, kind, amount_cents, status, reason, created_at)
  select b.id, p.id, 'earned', 5000, 'simulated', 'Paid booking #' || b.booking_no, p.paid_at from app.bookings b join app.payments p on p.booking_id = b.id and p.kind = 'deposit' and p.status = 'succeeded'
  where b.status = 'confirmed' order by p.paid_at on conflict (booking_id, kind) do nothing;
-- a fresh request waiting for Tony
insert into app.customer_requests (customer_id, source, status, event_type, event_date, start_time, duration_minutes, guest_count, package_id, venue_city, venue_address, message, selections)
  select c.id, 'website', 'received', 'graduation', (now() at time zone 'America/Los_Angeles')::date + 60, '16:00', 180, 120, (select id from app.packages order by sort_order offset 1 limit 1), 'Richland', '400 Demo Lane',
         'Demo request: graduation party in the park. Can you bring extra salsa?', '{}'::jsonb
    from app.customers c where c.email = 'carla.gomez@demo.tctacos.invalid';
-- a quote Tony sent that the customer has not answered yet
insert into app.customers (full_name, email, phone, preferred_language, notes)
  select 'Diego Morales (Demo Customer)', 'diego.morales@demo.tctacos.invalid', '509-555-0104', 'en', 'Fictional demo record.'
  where not exists (select 1 from app.customers where email = 'diego.morales@demo.tctacos.invalid');
with c as (select id from app.customers where email = 'diego.morales@demo.tctacos.invalid'),
     pk as (select id from app.packages order by sort_order offset 1 limit 1),
     r as (insert into app.customer_requests (customer_id, source, status, event_type, event_date, start_time, duration_minutes, guest_count, package_id, venue_city, venue_address, message, selections)
           select c.id, 'website', 'quoted', 'private', (now() at time zone 'America/Los_Angeles')::date + 52, '18:00', 180, 70, pk.id, 'Pasco', '500 Demo Court',
                  'Demo request: anniversary dinner for family and friends.', '{}'::jsonb from c, pk returning id, customer_id, package_id, event_date, guest_count),
     q as (insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, subtotal_cents, total_cents, deposit_cents, sent_at, valid_until, notes)
           select r.customer_id, r.id, r.package_id, 'sent', r.event_date, r.guest_count, 200000, 200000, 20000, now() - interval '1 day', now() + interval '13 days', 'Demo quote waiting for an answer.' from r returning id, package_id)
insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order)
  select q.id, 'package', q.package_id, 'Demo package line', 1, 200000, 200000, 1 from q;
-- an event that already happened: deposit and balance paid (simulated), commission recorded
insert into app.customers (full_name, email, phone, preferred_language, notes)
  select 'Elena Ruiz (Demo Customer)', 'elena.ruiz@demo.tctacos.invalid', '509-555-0105', 'es', 'Fictional demo record.'
  where not exists (select 1 from app.customers where email = 'elena.ruiz@demo.tctacos.invalid');
with c as (select id from app.customers where email = 'elena.ruiz@demo.tctacos.invalid'),
     pk as (select id from app.packages order by sort_order limit 1),
     d as (select (now() at time zone 'America/Los_Angeles')::date - 14 as day),
     r as (insert into app.customer_requests (customer_id, source, status, event_type, event_date, guest_count, package_id, venue_city, message, language)
           select c.id, 'phone', 'booked', 'birthday', d.day, 45, pk.id, 'Kennewick', 'Solicitud demo: cumpleaños familiar.', 'es' from c, pk, d returning id, customer_id, package_id, event_date),
     q as (insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, subtotal_cents, total_cents, deposit_cents, sent_at, accepted_at, notes)
           select r.customer_id, r.id, r.package_id, 'accepted', r.event_date, 45, 100000, 100000, 20000, now() - interval '30 days', now() - interval '29 days', 'Demo quote.' from r returning id, request_id, customer_id, package_id, event_date),
     b as (insert into app.bookings (customer_id, request_id, quote_id, package_id, status, event_type, event_date, event_starts_at, event_ends_at, guest_count, venue_name, venue_address, venue_city, total_cents, deposit_cents, confirmed_at, notes)
           select q.customer_id, q.request_id, q.id, q.package_id, 'completed', 'birthday', q.event_date, (q.event_date + time '15:00') at time zone 'America/Los_Angeles', (q.event_date + time '18:00') at time zone 'America/Los_Angeles',
                  45, 'Demo Venue — Family Home', '600 Sample Way', 'Kennewick', 100000, 20000, now() - interval '29 days', 'Demo event, already served.' from q returning id, quote_id),
     pay as (insert into app.payments (booking_id, quote_id, kind, status, amount_cents, provider, provider_payment_id, paid_at)
             select b.id, b.quote_id, k.kind, 'succeeded', k.amount, 'simulated', 'sim_demo_' || gen_random_uuid(), now() - k.ago
               from b, (values ('deposit', 20000, interval '29 days'), ('balance', 80000, interval '21 days')) as k(kind, amount, ago) returning id, booking_id, kind, paid_at)
insert into app.commission_entries (booking_id, payment_id, kind, amount_cents, status, reason, created_at)
  select p.booking_id, p.id, 'earned', 5000, 'simulated', 'Paid booking (demo, completed event)', p.paid_at from pay p where p.kind = 'deposit';
end $platform$;`;
}
