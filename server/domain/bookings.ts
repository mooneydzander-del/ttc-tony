/**
 * Bookings: quote acceptance, agreement, confirmation, changes.
 *
 * Customers never write booking tables directly. Each customer action
 * first reads the record as that customer (Row Level Security proves it
 * is theirs), then the server makes one fixed change.
 */
import { createHash } from 'node:crypto';
import type { Db, Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { ApiError } from '../api/errors.ts';
import { businessDate, parse, v } from '../api/validate.ts';
import { enterPrincipal, withPrincipal, type Principal } from '../auth/authz.ts';
import { cancelScheduled } from '../messaging/queue.ts';
import { paymentsReady } from '../integrations/payments.ts';
import { assertPlaced, eventWindow, lockDate, placeEvent } from './availability.ts';
import { emit } from './events.ts';
import { accrueCommission } from './commission.ts';
import { DEFAULT_HOLD_MINUTES, loadRules } from './policy.ts';
import { formatDate, formatMoney, formatTime, today } from './time.ts';

export type Booking = Row<'bookings'>;
export const gone = () => new ApiError('NOT_FOUND', 'That record was not found.');
export const conflict = (text: string, reason: string) => new ApiError('CONFLICT', text, undefined, reason);

/** Read as the customer (RLS decides), then continue with server rights in the same transaction. */
export function asCustomer<T, R>(db: Db, p: Principal, requestId: string, read: (tx: Queryable) => Promise<T[]>, act: (tx: Queryable, row: T) => Promise<R>): Promise<R> {
  return db.transaction(async (tx) => {
    await enterPrincipal(tx, p);
    const [row] = await read(tx);
    await tx.query('reset role');
    if (!row) throw gone();
    return act(tx, row);
  }, { actorType: 'customer', actorId: p.userId, requestId });
}

type Holdable = Pick<Booking, 'id' | 'customer_id' | 'request_id' | 'event_starts_at' | 'event_ends_at' | 'event_date'>;

/** Reserve a truck for a limited time while the customer signs and pays. */
export async function holdDate(tx: Queryable, b: Holdable, minMinutes = 0): Promise<string> {
  await lockDate(tx, b.event_date);
  const rules = await loadRules(tx);
  const minutes = Math.max(rules.settings.hold_duration_minutes ?? DEFAULT_HOLD_MINUTES, minMinutes);
  // Expired holds would still trip the exclusion constraint.
  await tx.query(`update app.reservation_holds set status = 'expired' where status = 'active' and expires_at <= now()`);
  const [own] = await tx.query<{ id: string }>(
    `update app.reservation_holds set expires_at = greatest(expires_at, now() + make_interval(mins => $2)) where booking_id = $1 and status = 'active' returning id`, [b.id, minutes]);
  if (own) return own.id;
  const place = await placeEvent(tx, { startsAt: b.event_starts_at, endsAt: b.event_ends_at }, { ignoreBooking: b.id, rules });
  assertPlaced(place);
  const [h] = await tx.query<{ id: string }>(
    `insert into app.reservation_holds (customer_id, request_id, truck_id, event_date, period, expires_at, booking_id)
     values ($1, $2, $3, $4, tstzrange($5::timestamptz, $6::timestamptz), now() + make_interval(mins => $7), $8) returning id`,
    [b.customer_id, b.request_id, place.truckId, businessDate(place.period.startsAt), place.period.startsAt, place.period.endsAt, minutes, b.id]);
  return h.id;
}

async function createContract(tx: Queryable, b: Booking, lang: 'en' | 'es', customerName: string): Promise<void> {
  const { policy } = await loadRules(tx);
  const [t] = await tx.query<Row<'contract_templates'>>(`select * from app.contract_templates where status = 'approved'`);
  if (!t) {
    if (policy.require_agreement) throw conflict('Tony still has to finish your agreement. He will contact you.', 'agreement_not_ready');
    return;
  }
  const data: Record<string, string> = {
    customer: customerName, booking: `#${b.booking_no}`, date: formatDate(b.event_date, lang), start: formatTime(b.event_starts_at, lang), end: formatTime(b.event_ends_at, lang),
    guests: String(b.guest_count ?? ''), venue: [b.venue_name, b.venue_address, b.venue_city].filter(Boolean).join(', '), total: formatMoney(b.total_cents ?? 0), deposit: formatMoney(b.deposit_cents),
    balance: formatMoney((b.total_cents ?? 0) - b.deposit_cents), cancellation: (lang === 'es' ? policy.cancellation_policy_es : policy.cancellation_policy_en) ?? '',
  };
  const body = (lang === 'es' ? t.body_es : t.body_en).replace(/\{(\w+)\}/g, (all, k: string) => data[k] ?? all);
  const title = lang === 'es' ? t.title_es : t.title_en;
  await tx.query(
    `insert into app.contracts (booking_id, template_id, status, language, title, body, document_sha256, sent_at) values ($1, $2, 'sent', $3, $4, $5, $6, now())`,
    [b.id, t.id, lang, title, body, createHash('sha256').update(`${title}\n\n${body}`).digest('hex')]);
}

const quoteOf = (id: string) => (tx: Queryable) => tx.query<Row<'quotes'>>('select * from app.quotes where id = $1', [id]);

export function acceptQuote(db: Db, p: Principal, quoteId: string, requestId: string): Promise<{ bookingId: string }> {
  return asCustomer(db, p, requestId, quoteOf(quoteId), async (tx, seen) => {
    const [q] = await tx.query<Row<'quotes'>>('select * from app.quotes where id = $1 for update', [seen.id]);
    if (q.status === 'accepted') {
      const [b] = await tx.query<{ id: string }>('select id from app.bookings where quote_id = $1', [q.id]);
      if (b) return { bookingId: b.id };                                  // pressing the button twice is harmless
    }
    if (q.status !== 'sent') throw conflict('This quote is no longer open.', 'quote_closed');
    if (q.valid_until && Date.parse(q.valid_until) < Date.now()) throw conflict('This quote has expired. Ask Tony for a new one.', 'quote_expired');
    if (!q.event_starts_at || !q.event_ends_at || !q.event_date) throw conflict('Tony still has to set the event time.', 'quote_incomplete');
    const [c] = await tx.query<{ full_name: string }>('select full_name from app.customers where id = $1', [q.customer_id]);
    const b = await bookFromQuote(tx, q, c.full_name);
    return { bookingId: b.id };
  });
}

/** An accepted quote becomes a booking: truck held, agreement issued, the team told. Shared by quote acceptance and instant booking. */
export async function bookFromQuote(tx: Queryable, q: Row<'quotes'>, customerName: string, instant = false): Promise<Booking> {
  await tx.query(`update app.quotes set status = 'accepted', accepted_at = now() where id = $1`, [q.id]);
  const [b] = await tx.query<Booking>(
    `insert into app.bookings (customer_id, request_id, quote_id, package_id, status, event_type, event_date, event_starts_at, event_ends_at, guest_count,
       venue_name, venue_address, venue_city, total_cents, deposit_cents, balance_due_on, booked_instantly)
     values ($1, $2, $3, $4, 'pending_review', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) returning *`,
    [q.customer_id, q.request_id, q.id, q.package_id, q.event_type, q.event_date, q.event_starts_at, q.event_ends_at, q.guest_count, q.venue_name, q.venue_address, q.venue_city, q.total_cents, q.deposit_cents, q.balance_due_on, instant]);
  await holdDate(tx, b);
  await createContract(tx, b, q.language === 'es' ? 'es' : 'en', customerName);
  if (!(await paymentsReady(tx))) {
    await tx.query(`update app.bookings set attention = 'Quote accepted. Online payment is off: collect the deposit and record it here to reserve the date.' where id = $1`, [b.id]);
  }
  if (!instant) await emit(tx, 'quote.accepted', 'quote', q.id, { booking_id: b.id, booking_no: b.booking_no, total_cents: q.total_cents });
  await emit(tx, 'booking.created', 'booking', b.id, { booking_no: b.booking_no, event_date: b.event_date });
  return b;
}

export function declineQuote(db: Db, p: Principal, quoteId: string, reason: string | null, requestId: string): Promise<void> {
  return asCustomer(db, p, requestId, quoteOf(quoteId), async (tx, q) => {
    const done = await tx.query(`update app.quotes set status = 'declined', declined_at = now(), decline_reason = $2 where id = $1 and status = 'sent' returning id`, [q.id, reason]);
    if (!done.length) throw conflict('This quote is no longer open.', 'quote_closed');
    await emit(tx, 'quote.declined', 'quote', q.id, { request_id: q.request_id });
  });
}

export function signAgreement(db: Db, p: Principal, contractId: string, signer: { name: string; ip: string | null; userAgent: string | null; sha256: string }, requestId: string): Promise<void> {
  return asCustomer(db, p, requestId, (tx) => tx.query<Row<'contracts'>>('select * from app.contracts where id = $1', [contractId]), async (tx, c) => {
    if (c.status === 'signed') return;
    if (c.status !== 'sent') throw conflict('This agreement is no longer open.', 'agreement_closed');
    // The customer signs the exact text they were shown.
    if (c.document_sha256 !== signer.sha256) throw conflict('The agreement changed. Please read it again.', 'agreement_changed');
    await tx.query(`update app.contracts set status = 'signed', signed_at = now(), signer_name = $2, signer_ip = $3, signer_user_agent = $4 where id = $1`,
      [c.id, signer.name, signer.ip, signer.userAgent?.slice(0, 300) ?? null]);
    await emit(tx, 'contract.signed', 'contract', c.id, { booking_id: c.booking_id });
  });
}

/** Net money received for a booking. */
export async function paidCents(tx: Queryable, bookingId: string): Promise<number> {
  const [r] = await tx.query<{ n: number }>(
    `select coalesce(sum(case when kind = 'refund' then case when status = 'succeeded' then -amount_cents else 0 end
                              when status in ('succeeded','refunded') then amount_cents else 0 end), 0)::int as n from app.payments where booking_id = $1`, [bookingId]);
  return r.n;
}

/**
 * Give the booking a truck and confirm it. Used by a paid deposit and by
 * Tony's own confirmation. Returns the problem instead of throwing, so a
 * payment that already happened is never lost.
 */
export async function confirmBooking(tx: Queryable, bookingId: string, opts: { by?: string | null; truckId?: string; team?: boolean } = {}): Promise<{ confirmed: boolean; problem: string | null }> {
  const [b] = await tx.query<Booking>('select * from app.bookings where id = $1 for update', [bookingId]);
  const no = (problem: string) => ({ confirmed: false, problem });
  if (b.status === 'confirmed' || b.status === 'completed') return { confirmed: true, problem: null };
  if (b.status === 'cancelled') return no('The booking is cancelled.');
  if (b.total_cents === null) return no('The booking has no total yet.');
  await lockDate(tx, b.event_date);
  await tx.query(`update app.reservation_holds set status = 'expired' where status = 'active' and expires_at <= now()`);
  const [existing] = await tx.query<{ id: string }>(`select id from app.resource_allocations where booking_id = $1 and resource_type = 'truck' and status <> 'released' limit 1`, [b.id]);
  if (!existing) {
    const [hold] = await tx.query<{ truck_id: string; from: string; to: string }>(
      `select truck_id, lower(period) as "from", upper(period) as "to" from app.reservation_holds where booking_id = $1 and status = 'active'`, [b.id]);
    const wanted = opts.truckId && opts.truckId !== hold?.truck_id ? opts.truckId : undefined;
    let spot = hold && !wanted ? { truckId: hold.truck_id, from: hold.from, to: hold.to } : null;
    if (!spot) {
      const place = await placeEvent(tx, { startsAt: b.event_starts_at, endsAt: b.event_ends_at }, { ignoreBooking: b.id, truckId: wanted, team: opts.team });
      if (place.problem) return no('No truck is free on that date any more.');
      spot = { truckId: place.truckId!, from: place.period.startsAt, to: place.period.endsAt };
    }
    await tx.query(`insert into app.resource_allocations (booking_id, resource_type, truck_id, period, status) values ($1, 'truck', $2, tstzrange($3::timestamptz, $4::timestamptz), 'confirmed')`,
      [b.id, spot.truckId, spot.from, spot.to]);
  }
  await tx.query(`update app.resource_allocations set status = 'confirmed' where booking_id = $1 and status = 'planned'`, [b.id]);
  await tx.query(`update app.reservation_holds set status = 'converted' where booking_id = $1 and status = 'active'`, [b.id]);
  await tx.query(`update app.bookings set status = 'confirmed', confirmed_at = now(), confirmed_by = $2, attention = null where id = $1`, [b.id, opts.by ?? null]);
  await tx.query(`update app.customer_requests set status = 'booked' where id = $1`, [b.request_id]);
  await emit(tx, 'booking.confirmed', 'booking', b.id, { booking_no: b.booking_no, event_date: b.event_date, total_cents: b.total_cents });
  return { confirmed: true, problem: null };
}

/** Something only Tony can resolve. Shown on the booking and on the home screen. */
export async function flag(tx: Queryable, bookingId: string, text: string): Promise<void> {
  await tx.query('update app.bookings set attention = $2 where id = $1', [bookingId, text.slice(0, 500)]);
  await emit(tx, 'booking.attention', 'booking', bookingId, {}, `booking.attention:${bookingId}:${createHash('sha256').update(text).digest('hex').slice(0, 12)}`);
}

// ------------------------------------------------------------ Manager actions
const text = (max: number) => v.optional(v.nullable(v.string({ max })));
const INPUT = {
  confirm: v.object({ truckId: v.optional(v.uuid()) }),
  assign: v.object({ truckId: v.optional(v.uuid()), staffIds: v.optional(v.array(v.uuid(), { max: 20 })) }),
  reschedule: v.object({ date: v.date(), startTime: v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ }), durationMinutes: v.integer({ min: 30, max: 1440 }), truckId: v.optional(v.uuid()) }),
  cancel: v.object({ reason: v.string({ min: 1, max: 500 }) }),
  edit: v.object({ guests: v.optional(v.integer({ min: 1, max: 5000 })), venueName: text(160), address: text(240), city: v.optional(v.string({ min: 2, max: 80 })), notes: text(2000), crewNotes: text(2000) }),
};
export const BOOKING_ACTIONS = ['confirm', 'assign', 'reschedule', 'cancel', 'complete', 'resolve', 'edit'] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

const RELEASE_HOLDS = `update app.reservation_holds set status = 'released' where booking_id = $1 and status = 'active'`;
const ADD_TRUCK = `insert into app.resource_allocations (booking_id, resource_type, truck_id, period, status) values ($1, 'truck', $2, tstzrange($3::timestamptz, $4::timestamptz), $5)`;

async function assignTruck(tx: Queryable, b: Booking, truckId: string): Promise<void> {
  const place = await placeEvent(tx, { startsAt: b.event_starts_at, endsAt: b.event_ends_at }, { ignoreBooking: b.id, truckId, team: true });
  assertPlaced(place);
  await tx.query(`update app.resource_allocations set status = 'released' where booking_id = $1 and resource_type = 'truck' and status <> 'released'`, [b.id]);
  await tx.query(RELEASE_HOLDS, [b.id]);
  await tx.query(ADD_TRUCK, [b.id, truckId, place.period.startsAt, place.period.endsAt, b.status === 'confirmed' ? 'confirmed' : 'planned']);
}

async function assignStaff(tx: Queryable, b: Booking, staffIds: string[]): Promise<void> {
  const { policy } = await loadRules(tx);
  const from = new Date(Date.parse(b.event_starts_at) - (policy.setup_minutes ?? 0) * 60_000).toISOString();
  const to = new Date(Date.parse(b.event_ends_at) + (policy.teardown_minutes ?? 0) * 60_000).toISOString();
  await tx.query(`update app.resource_allocations set status = 'released' where booking_id = $1 and resource_type = 'staff' and status <> 'released' and not (staff_id = any($2::uuid[]))`, [b.id, staffIds]);
  for (const s of new Set(staffIds)) {
    const [m] = await tx.query<{ full_name: string; is_active: boolean; already: boolean; off: boolean; busy: boolean }>(
      `select s.full_name, s.is_active,
              exists (select 1 from app.resource_allocations a where a.booking_id = $2 and a.staff_id = s.id and a.status <> 'released') as already,
              exists (select 1 from app.availability_blocks k where k.staff_id = s.id and k.period && tstzrange($3::timestamptz, $4::timestamptz)) as off,
              exists (select 1 from app.resource_allocations a where a.booking_id <> $2 and a.staff_id = s.id and a.status <> 'released' and a.period && tstzrange($3::timestamptz, $4::timestamptz)) as busy
         from app.staff_members s where s.id = $1`, [s, b.id, from, to]);
    if (!m || !m.is_active) throw gone();
    if (m.already) continue;
    if (m.off) throw conflict(`${m.full_name} has time off then.`, 'staff_off');
    if (m.busy) throw conflict(`${m.full_name} is already working another event then.`, 'staff_busy');
    await tx.query(`insert into app.resource_allocations (booking_id, resource_type, staff_id, period, status) values ($1, 'staff', $2, tstzrange($3::timestamptz, $4::timestamptz), $5)`,
      [b.id, s, from, to, b.status === 'confirmed' ? 'confirmed' : 'planned']);
  }
}

export async function changeBooking(db: Db, p: Principal, id: string, action: BookingAction, raw: unknown, requestId: string): Promise<void> {
  await withPrincipal(db, p, async (tx) => {
    const [b] = await tx.query<Booking>('select * from app.bookings where id = $1 for update', [id]);
    if (!b) throw gone();
    const open = b.status === 'pending_review' || b.status === 'confirmed';
    const needOpen = () => { if (!open) throw conflict('This booking is already closed.', 'booking_closed'); };
    switch (action) {
      case 'confirm': {
        const i = parse(INPUT.confirm, raw);
        const r = await confirmBooking(tx, id, { by: p.userId, truckId: i.truckId, team: true });
        if (!r.confirmed) throw conflict(r.problem!, 'cannot_confirm');
        await tx.query('reset role');                        // the commission ledger is written by the server only
        await accrueCommission(tx, id);
        break;
      }
      case 'assign': {
        const i = parse(INPUT.assign, raw);
        needOpen();
        await lockDate(tx, b.event_date);
        if (i.truckId) await assignTruck(tx, b, i.truckId);
        if (i.staffIds) await assignStaff(tx, b, i.staffIds);
        break;
      }
      case 'reschedule': {
        const i = parse(INPUT.reschedule, raw);
        needOpen();
        if (i.date < today()) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'date', issue: 'has already passed' }]);
        const w = eventWindow(i.date, i.startTime, i.durationMinutes);
        for (const d of [...new Set([b.event_date, i.date])].sort()) await lockDate(tx, d);        // fixed order: no deadlocks
        const place = await placeEvent(tx, w, { ignoreBooking: id, truckId: i.truckId, team: true });
        assertPlaced(place);
        const freed = await tx.query<{ resource_type: string }>(`update app.resource_allocations set status = 'released' where booking_id = $1 and status <> 'released' returning resource_type`, [id]);
        await tx.query(RELEASE_HOLDS, [id]);
        await tx.query(`update app.bookings set event_date = $2, event_starts_at = $3, event_ends_at = $4, attention = $5 where id = $1`,
          [id, i.date, w.startsAt, w.endsAt, freed.some((x) => x.resource_type === 'staff') ? 'The date changed: assign the crew again.' : b.attention]);
        await tx.query(ADD_TRUCK, [id, place.truckId, place.period.startsAt, place.period.endsAt, b.status === 'confirmed' ? 'confirmed' : 'planned']);
        await cancelScheduled(tx, id);
        await emit(tx, 'booking.rescheduled', 'booking', id, { booking_no: b.booking_no, event_date: i.date }, `booking.rescheduled:${id}:${requestId}`);
        break;
      }
      case 'cancel': {
        const i = parse(INPUT.cancel, raw);
        needOpen();
        await lockDate(tx, b.event_date);
        await tx.query(`update app.resource_allocations set status = 'released' where booking_id = $1 and status <> 'released'`, [id]);
        await tx.query(RELEASE_HOLDS, [id]);
        await tx.query(`update app.payments set status = 'cancelled' where booking_id = $1 and status = 'pending' and kind <> 'refund'`, [id]);
        const paid = await paidCents(tx, id);
        await tx.query(`update app.bookings set status = 'cancelled', cancelled_at = now(), cancel_reason = $2, attention = $3 where id = $1`,
          [id, i.reason, paid > 0 ? `${formatMoney(paid)} was paid. Decide whether to refund it.` : null]);
        await tx.query(`update app.customer_requests set status = 'closed', close_reason = 'Booking cancelled' where id = $1`, [b.request_id]);
        await cancelScheduled(tx, id);
        await emit(tx, 'booking.cancelled', 'booking', id, { booking_no: b.booking_no, event_date: b.event_date });
        break;
      }
      case 'complete': {
        if (b.status !== 'confirmed') throw conflict('Only a confirmed booking can be completed.', 'not_confirmed');
        if (b.event_date > today()) throw conflict('This event has not happened yet.', 'event_in_future');
        await tx.query(`update app.bookings set status = 'completed', completed_at = now() where id = $1`, [id]);
        await emit(tx, 'booking.completed', 'booking', id, { booking_no: b.booking_no });
        break;
      }
      case 'resolve': await tx.query('update app.bookings set attention = null where id = $1', [id]); break;
      case 'edit': {
        const i = parse(INPUT.edit, raw);
        const map = { guests: 'guest_count', venueName: 'venue_name', address: 'venue_address', city: 'venue_city', notes: 'notes', crewNotes: 'crew_notes' } as const;
        const set = (Object.keys(map) as (keyof typeof map)[]).filter((k) => i[k] !== undefined);
        if (set.length) await tx.query(`update app.bookings set ${set.map((k, n) => `${map[k]} = $${n + 2}`).join(', ')} where id = $1`, [id, ...set.map((k) => i[k])]);
        break;
      }
    }
  }, requestId);
}
