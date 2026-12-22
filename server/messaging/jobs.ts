/**
 * Background work: turn events into messages, deliver messages, keep
 * reminders, calendar and expiries up to date. Every job can run at any
 * time, any number of times, from any number of workers:
 *  - right after a request (processNow, best effort)
 *  - on a schedule from n8n (POST /api/automation/run)
 */
import type { Db, Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { allowedOrigins } from '../env.ts';
import { integration, ProviderError } from '../integrations/registry.ts';
import { deliverToN8n, sendEmail, sendSms, syncCalendarEvent } from '../integrations/outbound.ts';
import { sendPush } from '../integrations/push.ts';

const PUSH_MAX_FAILURES = 10;
import { expireHolds } from '../domain/availability.ts';
import { flag, paidCents, type Booking } from '../domain/bookings.ts';
import { reconcileCommission } from '../domain/commission.ts';
import type { AutomationEvent } from '../domain/events.ts';
import { businessReport } from '../domain/reports.ts';
import { loadRules } from '../domain/policy.ts';
import { createPortalLink, customerPerson, firstName, type CustomerRow } from '../domain/requests.ts';
import { addDays, formatDate, formatMoney, formatTime, localInstant, today } from '../domain/time.ts';
import { queueMessage, teamMembers, type QueueOptions } from './queue.ts';
import { TEMPLATES, type TemplateKey } from './templates.ts';

const MAX_ATTEMPTS = 6;
const backoffMinutes = (attempts: number) => Math.min(6 * 60, 2 ** attempts);
const EVENT_NAMES: Record<string, { en: string; es: string }> = {
  wedding: { en: 'Wedding', es: 'Boda' }, birthday: { en: 'Birthday', es: 'Cumpleaños' }, graduation: { en: 'Graduation', es: 'Graduación' },
  corporate: { en: 'Corporate', es: 'Empresa' }, private: { en: 'Private event', es: 'Evento privado' }, other: { en: 'Event', es: 'Evento' },
};

interface Subject { customer: CustomerRow; booking?: Booking; request?: Row<'customer_requests'>; quote?: Row<'quotes'>; payment?: Row<'payments'>; text?: string }

/** Queue one message to the customer or to every manager, in each person's language. */
async function tell(tx: Queryable, key: TemplateKey, s: Subject, dedupe: string, o: Partial<QueueOptions> & { extra?: Record<string, string> } = {}): Promise<void> {
  const paid = s.booking ? await paidCents(tx, s.booking.id) : 0;
  const data = (lang: 'en' | 'es'): Record<string, string> => {
    const date = s.booking?.event_date ?? s.quote?.event_date ?? s.request?.event_date ?? null;
    const starts = s.booking?.event_starts_at ?? s.quote?.event_starts_at ?? null;
    const total = s.booking?.total_cents ?? s.quote?.total_cents ?? 0;
    return {
      name: s.customer.full_name, first: firstName(s.customer.full_name), date: date ? formatDate(date, lang) : '', time: starts ? formatTime(starts, lang) : '',
      event: EVENT_NAMES[s.request?.event_type ?? s.booking?.event_type ?? 'other'][lang], total: formatMoney(total), deposit: formatMoney(s.booking?.deposit_cents ?? s.quote?.deposit_cents ?? 0),
      amount: formatMoney(s.payment?.amount_cents ?? paid), balance: formatMoney(Math.max(0, total - paid)), due: s.booking?.balance_due_on ? formatDate(s.booking.balance_due_on, lang) : '',
      no: s.booking ? `#${s.booking.booking_no}` : s.request ? `#${s.request.request_no}` : '', message: s.text ?? '', ...o.extra,
    };
  };
  const people = TEMPLATES[key].audience === 'team' ? await teamMembers(tx) : [customerPerson(s.customer)];
  for (const person of people) {
    await queueMessage(tx, key, person, { data: data(person.language), dedupe, bookingId: s.booking?.id ?? null, requestId: s.request?.id ?? s.booking?.request_id ?? null, scheduledFor: o.scheduledFor,
      ids: { request: s.request?.id ?? s.quote?.request_id, booking: s.booking?.id, customer: s.customer.id } });
  }
}

async function load(tx: Queryable, e: AutomationEvent): Promise<Subject | null> {
  const one = async <T>(sql: string, id: unknown): Promise<T | undefined> => (id ? (await tx.query<T & Record<string, unknown>>(sql, [id]))[0] as T | undefined : undefined);
  const s: Partial<Subject> = {};
  const id = e.aggregate_id;
  let customerId: string | null | undefined;
  if (e.aggregate_type === 'request') s.request = await one('select * from app.customer_requests where id = $1', id);
  if (e.aggregate_type === 'quote') {
    s.quote = await one('select * from app.quotes where id = $1', id);
    s.request = await one('select * from app.customer_requests where id = $1', s.quote?.request_id);
    s.booking = await one('select * from app.bookings where quote_id = $1', id);
  }
  if (e.aggregate_type === 'payment') {
    s.payment = await one('select * from app.payments where id = $1', id);
    s.booking = await one('select * from app.bookings where id = $1', s.payment?.booking_id);
  }
  if (e.aggregate_type === 'booking') s.booking = await one('select * from app.bookings where id = $1', id);
  if (e.aggregate_type === 'message') {
    const m = await one<Row<'messages'>>('select * from app.messages where id = $1', id);
    s.text = m?.body.slice(0, 600); customerId = m?.customer_id;
  }
  customerId ??= s.booking?.customer_id ?? s.quote?.customer_id ?? s.request?.customer_id;
  const customer = await one<CustomerRow>('select id, full_name, email, phone, preferred_language from app.customers where id = $1', customerId);
  return customer ? { ...s, customer } : null;
}

/** Event reminders at 9:00 local time, N days before. Asking twice changes nothing. */
async function scheduleReminders(tx: Queryable, s: Subject & { booking: Booking }): Promise<void> {
  const { policy } = await loadRules(tx);
  for (const days of policy.reminder_days) {
    const on = localInstant(addDays(s.booking.event_date, -days), '09:00');
    if (Date.parse(on) > Date.now()) await tell(tx, 'customer.event_reminder', s, `${s.booking.id}:${s.booking.event_starts_at}:${days}`, { scheduledFor: on });
  }
}

async function handle(tx: Queryable, e: AutomationEvent): Promise<'calendar' | null> {
  const s = await load(tx, e);
  if (!s) return null;
  switch (e.event_type) {
    case 'request.received': {
      // An instant booking gets its own message (booking.created), not the 'Tony will send your quote' one.
      const [instant] = await tx.query('select 1 from app.bookings where request_id = $1 and booked_instantly', [s.request!.id]);
      if (s.request!.source === 'website' && !instant) await tell(tx, 'customer.request_received', s, e.id);
      await tell(tx, 'team.request_received', s, e.id); return null;
    }
    case 'booking.created': if (s.booking?.booked_instantly) await tell(tx, 'customer.instant_booking', s, e.id); return null;
    case 'quote.sent': await tell(tx, 'customer.quote_sent', { ...s, text: s.quote!.message_to_customer ?? '' }, e.id); return null;
    case 'quote.accepted': await tell(tx, 'team.quote_accepted', s, e.id); return null;
    case 'quote.declined': await tell(tx, 'team.quote_declined', { ...s, text: s.quote!.decline_reason ?? '' }, e.id); return null;
    case 'payment.succeeded':
      // The deposit that confirms a booking is covered by the confirmation.
      if (s.payment!.kind !== 'deposit' || s.booking?.status !== 'confirmed') { await tell(tx, 'customer.payment_received', s, e.id); await tell(tx, 'team.payment_received', s, e.id); }
      return null;
    case 'payment.failed': await tell(tx, 'customer.payment_failed', s, e.id); await tell(tx, 'team.payment_failed', s, e.id); return null;
    case 'payment.refunded': await tell(tx, 'customer.payment_refunded', s, e.id); return null;
    case 'booking.confirmed':
      await tell(tx, 'customer.booking_confirmed', s, e.id); await tell(tx, 'team.booking_confirmed', s, e.id);
      await scheduleReminders(tx, s as Subject & { booking: Booking }); return 'calendar';
    case 'booking.attention': if (s.booking!.attention) await tell(tx, 'team.booking_attention', { ...s, text: s.booking!.attention }, e.id); return null;
    case 'booking.rescheduled':
      await tell(tx, 'customer.booking_rescheduled', s, e.id);
      if (s.booking!.status === 'confirmed') await scheduleReminders(tx, s as Subject & { booking: Booking });
      return 'calendar';
    case 'booking.cancelled': await tell(tx, 'customer.booking_cancelled', s, e.id); return 'calendar';
    case 'booking.completed': {
      const { policy } = await loadRules(tx);
      if (policy.followup_days !== null) await tell(tx, 'customer.thank_you', s, e.id, { scheduledFor: localInstant(addDays(today(), policy.followup_days), '10:00') });
      return null;
    }
    case 'message.received': await tell(tx, 'team.message_received', s, e.id); return null;
    case 'message.sent': await tell(tx, 'customer.message', s, e.id); return null;
    default: return null;
  }
}

/** One-way copy of confirmed bookings to Google Calendar. */
export async function syncCalendar(db: Db, bookingId: string): Promise<void> {
  const g = await integration(db, 'google_calendar');
  if (g.effective === 'disabled') return;
  const [b] = await db.query<Booking & { full_name: string; phone: string | null }>('select b.*, c.full_name, c.phone from app.bookings b join app.customers c on c.id = b.customer_id where b.id = $1', [bookingId]);
  if (!b) return;
  const remove = b.status === 'cancelled';
  let status = remove ? 'removed' : g.effective === 'simulated' ? 'simulated' : 'synced', error: string | null = null, external: string | null = null;
  if (g.effective === 'live') {
    try {
      external = await syncCalendarEvent(g, remove ? { bookingId, remove: true } : {
        bookingId, title: `TC Tacos #${b.booking_no} · ${b.full_name}`, location: [b.venue_name, b.venue_address, b.venue_city].filter(Boolean).join(', '),
        description: [`${b.guest_count ?? '?'} guests`, b.phone, b.crew_notes].filter(Boolean).join('\n'), startsAt: b.event_starts_at, endsAt: b.event_ends_at });
    } catch (err) { status = 'failed'; error = (err as Error).message.slice(0, 500); }
  }
  await db.query(`insert into app.calendar_syncs (booking_id, external_id, status, error) values ($1, $2, $3, $4)
     on conflict (booking_id) do update set external_id = coalesce(excluded.external_id, app.calendar_syncs.external_id), status = excluded.status, error = excluded.error, synced_at = now()`, [bookingId, external, status, error]);
  if (status === 'failed') throw new Error(error!);
}

export interface JobResult { done: number; failed: number }

export async function processEvents(db: Db, limit = 25, by = 'server'): Promise<JobResult> {
  const events = await db.query<AutomationEvent>(
    `update app.automation_events set status = 'processing', attempts = attempts + 1, lease_until = now() + interval '2 minutes', handled_by = $2
      where id in (select id from app.automation_events
                    where attempts < ${MAX_ATTEMPTS} and ((status in ('pending','failed') and available_at <= now()) or (status = 'processing' and lease_until < now()))
                    order by created_at, id limit $1 for update skip locked) returning *`, [limit, by.slice(0, 60)]);
  events.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const n8n = events.length ? await integration(db, 'n8n') : null;
  const out: JobResult = { done: 0, failed: 0 };
  for (const e of events) {
    try {
      const after = await db.transaction((tx) => handle(tx, e), { actorType: 'system', requestId: `event-${e.id}` });
      if (after === 'calendar' && e.aggregate_id) await syncCalendar(db, e.aggregate_id);
      if (n8n!.effective === 'live') await deliverToN8n({ id: e.id, type: e.event_type, aggregate: e.aggregate_type, aggregateId: e.aggregate_id, data: e.payload, occurredAt: e.created_at });
      await db.query(`update app.automation_events set status = 'delivered', processed_at = now(), lease_until = null, last_error = null where id = $1`, [e.id]);
      out.done++;
    } catch (err) {
      const text = (err as Error).message.slice(0, 500);
      console.error(`[events] ${e.event_type} ${e.id} failed:`, text);
      await db.query(`update app.automation_events set status = 'failed', lease_until = null, last_error = $2, available_at = now() + make_interval(mins => $3) where id = $1`, [e.id, text, backoffMinutes(e.attempts)]);
      out.failed++;
    }
  }
  return out;
}

/** Deliver queued messages. Email/SMS/push leave the building only when that service is live. */
export async function dispatch(db: Db, limit = 50): Promise<JobResult> {
  const due = await db.query<Row<'notifications'>>(
    `update app.notifications set attempts = attempts + 1, scheduled_for = now() + interval '5 minutes'
      where id in (select id from app.notifications where status = 'pending' and scheduled_for <= now() order by scheduled_for limit $1 for update skip locked) returning *`, [limit]);
  const modes = due.length ? { email: await integration(db, 'email'), sms: await integration(db, 'sms'), push: await integration(db, 'web_push') } : null;
  const out: JobResult = { done: 0, failed: 0 };
  const origin = allowedOrigins()[0] ?? '';
  const finish = (id: string, status: string, extra: { provider?: string; ref?: string; error?: string } = {}) => db.query(
    `update app.notifications set status = $2, sent_at = case when $2 in ('sent','simulated') then now() else sent_at end, provider = $3, provider_message_id = $4, error = $5 where id = $1`,
    [id, status, extra.provider ?? null, extra.ref?.slice(0, 200) ?? null, extra.error?.slice(0, 500) ?? null]);
  for (const n of due) {
    if (n.channel === 'in_app' || !n.body) { await finish(n.id, 'sent'); out.done++; continue; }
    const channel = n.channel as 'email' | 'sms' | 'push', service = modes![channel];
    if (service.effective !== 'live') {
      await finish(n.id, service.effective === 'simulated' ? 'simulated' : 'blocked', { provider: service.provider, error: service.effective === 'simulated' ? undefined : `${service.displayName} is not connected.` });
      out.done++; continue;
    }
    try {
      let ref = '';
      if (channel === 'push') {
        const subs = await db.query<Row<'push_subscriptions'>>('select * from app.push_subscriptions where user_id = $1', [n.user_id]);
        let sent = 0;
        for (const s of subs) {
          const r = await sendPush(s, { title: n.subject, body: n.body, link: n.link, tag: n.template });
          if (r === 'gone') await db.query('delete from app.push_subscriptions where id = $1', [s.id]);
          else await db.query(`update app.push_subscriptions set last_sent_at = case when $2 then now() else last_sent_at end, failures = case when $2 then 0 else failures + 1 end where id = $1`, [s.id, r === 'sent']);
          if (r === 'failed') await db.query('delete from app.push_subscriptions where id = $1 and failures >= $2', [s.id, PUSH_MAX_FAILURES]);   // a phone that keeps refusing is let go
          if (r === 'sent') sent++;
        }
        if (!sent) { await finish(n.id, 'failed', { error: 'No phone accepted the notification.' }); out.failed++; continue; }
      } else {
        // The private link exists only now, and only in the message itself.
        const link = n.body.includes('{portal_link}') && n.customer_id ? origin + await createPortalLink(db, n.customer_id) : '';
        const body = n.body.replaceAll('{portal_link}', link);
        ref = channel === 'email' ? await sendEmail(service, { to: n.to_address!, subject: n.subject ?? 'TC Tacos Catering', body, key: n.id }) : await sendSms({ to: n.to_address!, body });
      }
      await finish(n.id, 'sent', { provider: service.provider, ref });
      out.done++;
    } catch (err) {
      const text = (err as Error).message.slice(0, 500), retry = n.attempts < MAX_ATTEMPTS && (!(err instanceof ProviderError) || err.retryable);
      console.error(`[dispatch] ${channel} ${n.id} failed:`, text);
      if (retry) await db.query('update app.notifications set error = $2, scheduled_for = now() + make_interval(mins => $3) where id = $1', [n.id, text, backoffMinutes(n.attempts)]);
      else await finish(n.id, 'failed', { provider: service.provider, error: text });
      out.failed++;
    }
  }
  return out;
}

/** Daily upkeep: expiries, missing reminders, balance reminders. */
export async function upkeep(db: Db): Promise<{ holdsExpired: number; quotesExpired: number; balanceReminders: number }> {
  return db.transaction(async (tx) => {
    const holdsExpired = await expireHolds(tx);
    // Instant bookings left unpaid: the truck is free again. Tell the team once; the customer can still pay while a truck is free.
    for (const b of await tx.query<{ id: string }>(
      `select b.id from app.bookings b where b.booked_instantly and b.status = 'pending_review' and b.attention is null
         and not exists (select 1 from app.reservation_holds h where h.booking_id = b.id and h.status = 'active')
         and not exists (select 1 from app.payments p where p.booking_id = b.id and p.status in ('pending','succeeded') and p.kind = 'deposit' and (p.status = 'succeeded' or p.checkout_expires_at > now()))`)) {
      await flag(tx, b.id, 'Instant booking not paid in time. The truck hold was released; the customer can still pay while a truck is free, or cancel it.');
    }
    const quotes = await tx.query(`update app.quotes set status = 'expired' where status = 'sent' and valid_until < now() returning id`);
    await tx.query(`delete from app.portal_links where expires_at < now() - interval '30 days'`);
    let balanceReminders = 0;
    for (const b of await tx.query<Booking>(`select * from app.bookings where status = 'confirmed' and event_date >= $1`, [today()])) {
      const [customer] = await tx.query<CustomerRow>('select id, full_name, email, phone, preferred_language from app.customers where id = $1', [b.customer_id]);
      const s = { customer, booking: b };
      await scheduleReminders(tx, s);
      if (b.balance_due_on && today() >= addDays(b.balance_due_on, -3) && (b.total_cents ?? 0) > await paidCents(tx, b.id)) { await tell(tx, 'customer.balance_reminder', s, `${b.id}:${b.balance_due_on}`); balanceReminders++; }
    }
    return { holdsExpired, quotesExpired: quotes.length, balanceReminders };
  }, { actorType: 'system', requestId: 'upkeep' });
}

/** Figures of the last seven days, also told to the team once per day at most. */
export async function weeklyReport(db: Db): Promise<Awaited<ReturnType<typeof businessReport>>> {
  const on = today(), r = await businessReport(db, addDays(on, -7), on);
  await db.transaction(async (tx) => {
    const data = { received: formatMoney(r.receivedCents), requests: String(r.requests), quotes: String(r.quotesSent), booked: String(r.bookingsConfirmed), cancelled: String(r.cancelled), outstanding: formatMoney(r.outstandingCents) };
    for (const p of await teamMembers(tx)) await queueMessage(tx, 'team.weekly_report', p, { data, dedupe: on });
  }, { actorType: 'system', requestId: 'weekly-report' });
  await dispatch(db, 20);
  return r;
}

/** An n8n workflow failed. The team hears about it once per workflow and day. */
export async function alertTeam(db: Db, workflow: string): Promise<{ told: number }> {
  const text = { en: `The automatic workflow "${workflow}" failed. Nothing is lost: it tries again on its next run. If this keeps coming back, tell whoever looks after the website.`, es: `El flujo automático "${workflow}" falló. No se pierde nada: lo intenta de nuevo en la próxima vuelta. Si se repite, avisa a quien cuida el sitio.` };
  const told = await db.transaction(async (tx) => {
    let n = 0;
    for (const p of await teamMembers(tx)) n += await queueMessage(tx, 'team.automation_alert', p, { data: { message: text[p.language] }, dedupe: `${workflow}:${today()}` });
    return n;
  }, { actorType: 'system', requestId: 'automation-alert' });
  await dispatch(db, 20);
  return { told };
}

/** Run what a change just caused. Never fails the request; n8n retries what is left. */
export async function processNow(db: Db): Promise<void> {
  try { await processEvents(db, 10); await dispatch(db, 20); } catch (err) { console.error('[jobs]', (err as Error).message); }
}

export const JOBS = {
  events: async (db: Db) => ({ events: await processEvents(db, 50, 'n8n'), messages: await dispatch(db, 100) }),
  upkeep: async (db: Db) => ({ upkeep: await upkeep(db), messages: await dispatch(db, 100) }),
  reconcile: (db: Db, requestId: string) => reconcileCommission(db, true, requestId),
} as const;
