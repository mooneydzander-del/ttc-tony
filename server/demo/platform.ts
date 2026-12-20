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
update app.booking_policy set requests_enabled = true, one_event_per_truck_day = true, default_event_minutes = 180, setup_minutes = 60, teardown_minutes = 60, min_notice_days = 3, max_advance_days = 365,
  min_guests = 20, max_guests = 400, quote_valid_days = 14, balance_due_days = 7, deposit_refund_days = 14, require_agreement = true, reminder_days = '{7,1}', followup_days = 2,
  cancellation_policy_en = ${lit(CANCEL.en)}, cancellation_policy_es = ${lit(CANCEL.es)} where id;
update app.integration_settings set mode = 'simulated' where provider in ('payments','email','sms','web_push','google_calendar','n8n');
update app.commission_terms set is_active = true, amount_cents = 5000, agency_name = 'Demo Agency', agreed_at = coalesce(agreed_at, now()) where id;
delete from app.pricing_rules;
insert into app.pricing_rules (name, rule_type, label_en, label_es, amount_cents, percent_bps, min_guests, conditions, priority, is_active) values
  ('Demo: guests above 100', 'guest_count', 'Guests above 100 (demo rule)', 'Invitados arriba de 100 (regla demo)', 800, null, 101, '{"per_guest_over": 100}', 10, true),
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
end $platform$;`;
}
