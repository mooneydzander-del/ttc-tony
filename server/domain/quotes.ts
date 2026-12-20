/** Tony's side of a request: suggested price, draft quote, send, close. */
import type { Db, Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { ApiError } from '../api/errors.ts';
import { parse, v } from '../api/validate.ts';
import { withPrincipal, type Principal } from '../auth/authz.ts';
import { assertPlaced, eventWindow, placeEvent } from './availability.ts';
import { conflict, gone } from './bookings.ts';
import { emit } from './events.ts';
import { loadRules } from './policy.ts';
import { loadCatalog, priceEvent, promotionUses, totalLines, type LineKind } from './pricing.ts';
import { EVENT_KINDS, TIME } from './requests.ts';
import { addDays, today } from './time.ts';

type Request = Row<'customer_requests'>;
const LINE_KINDS = ['package', 'menu_item', 'add_on', 'guests', 'surcharge', 'travel', 'fee', 'discount', 'tax', 'adjustment'] as const;

/** Starting point for a quote, from the pricing engine. Tony can change every line. */
export async function suggestQuote(tx: Queryable, r: Request) {
  const { policy } = await loadRules(tx);
  const slug = r.package_id ? (await tx.query<{ slug: string }>('select slug from app.packages where id = $1', [r.package_id]))[0]?.slug ?? null : null;
  const addOns = ((r.selections as { addOns?: { id: string }[] }).addOns ?? []).map((a) => a.id);
  const price = priceEvent({ packageSlug: slug, guestCount: r.guest_count, eventDate: r.event_date, city: r.venue_city, durationMinutes: r.duration_minutes ?? policy.default_event_minutes, addOns, promoCode: r.promo_code },
    await loadCatalog(tx), today(), await promotionUses(tx));
  const lang = r.language === 'es' ? 'es' : 'en';
  return {
    lines: price.lines.map((l) => ({ kind: l.kind, description: l.description[lang], quantity: l.quantity, unitPriceCents: l.unitPriceCents })),
    depositCents: price.depositCents, totalCents: price.totalCents, open: price.open, promotionId: price.promotionId,
    durationMinutes: r.duration_minutes ?? policy.default_event_minutes,
    balanceDueOn: r.event_date && policy.balance_due_days !== null ? addDays(r.event_date, -policy.balance_due_days) : null,
  };
}

const quoteInput = v.object({
  requestId: v.uuid(),
  lines: v.array(v.object({ kind: v.oneOf(LINE_KINDS), description: v.string({ min: 1, max: 200 }), quantity: v.integer({ min: 1, max: 10_000 }), unitPriceCents: v.cents({ max: 10_000_000 }) }), { max: 60 }),
  event: v.object({
    type: v.nullable(v.oneOf(EVENT_KINDS)), date: v.date(), startTime: TIME, durationMinutes: v.integer({ min: 30, max: 1440 }), guests: v.integer({ min: 1, max: 5000 }),
    venueName: v.nullable(v.string({ max: 160 })), address: v.nullable(v.string({ max: 240 })), city: v.nullable(v.string({ max: 80 })),
  }),
  depositCents: v.cents({ max: 10_000_000 }), balanceDueOn: v.nullable(v.date()), message: v.nullable(v.string({ max: 2000 })), notes: v.nullable(v.string({ max: 2000 })),
});

/** Create or replace the draft for a request. A request has one draft at a time. */
export function saveQuote(db: Db, p: Principal, raw: unknown, requestId: string): Promise<{ quoteId: string }> {
  const i = parse(quoteInput, raw);
  return withPrincipal(db, p, async (tx) => {
    const [r] = await tx.query<Request>('select * from app.customer_requests where id = $1 for update', [i.requestId]);
    if (!r) throw gone();
    if (r.status === 'booked') throw conflict('This request already has a booking. Change the booking instead.', 'already_booked');
    const t = totalLines(i.lines.map((l) => ({ ...l, kind: (l.kind === 'menu_item' ? 'add_on' : l.kind) as LineKind })), i.depositCents);
    if (t.discountCents > t.subtotalCents) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'lines', issue: 'discounts are larger than the price' }]);
    if (i.balanceDueOn && i.balanceDueOn > i.event.date) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'balanceDueOn', issue: 'must be on or before the event' }]);
    const w = eventWindow(i.event.date, i.event.startTime, i.event.durationMinutes);
    const [draft] = await tx.query<{ id: string }>(`select id from app.quotes where request_id = $1 and status = 'draft'`, [r.id]);
    const promo = i.lines.some((l) => l.kind === 'discount') ? (await suggestQuote(tx, r)).promotionId : null;
    const cols: Record<string, unknown> = {
      customer_id: r.customer_id, request_id: r.id, package_id: r.package_id, event_date: i.event.date, guest_count: i.event.guests, event_type: i.event.type,
      event_starts_at: w.startsAt, event_ends_at: w.endsAt, venue_name: i.event.venueName || null, venue_address: i.event.address || null, venue_city: i.event.city || null,
      subtotal_cents: t.subtotalCents, discount_cents: t.discountCents, fee_cents: t.feeCents, tax_cents: t.taxCents, total_cents: t.totalCents, deposit_cents: t.depositCents,
      balance_due_on: i.balanceDueOn, message_to_customer: i.message || null, notes: i.notes || null, language: r.language, promotion_id: promo, created_by: p.userId,
    };
    const names = Object.keys(cols), vals = Object.values(cols);
    const [q] = draft
      ? await tx.query<{ id: string }>(`update app.quotes set ${names.map((n, k) => `${n} = $${k + 2}`).join(', ')} where id = $1 returning id`, [draft.id, ...vals])
      : await tx.query<{ id: string }>(`insert into app.quotes (${names.join(', ')}) values (${names.map((_, k) => `$${k + 1}`).join(', ')}) returning id`, vals);
    await tx.query('delete from app.quote_lines where quote_id = $1', [q.id]);
    for (const [k, l] of i.lines.entries()) {
      await tx.query('insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order) values ($1, $2, $3, $4, $5, $6, $7, $8)',
        [q.id, l.kind, l.kind === 'package' ? r.package_id : null, l.description, l.quantity, l.unitPriceCents, l.quantity * l.unitPriceCents, k + 1]);
    }
    if (r.status === 'received') await tx.query(`update app.customer_requests set status = 'in_review' where id = $1`, [r.id]);
    return { quoteId: q.id };
  }, requestId);
}

/** Tony approves the draft: the customer can now see and accept it. */
export function sendQuote(db: Db, p: Principal, quoteId: string, requestId: string): Promise<void> {
  return withPrincipal(db, p, async (tx) => {
    const [q] = await tx.query<Row<'quotes'>>('select * from app.quotes where id = $1 for update', [quoteId]);
    if (!q) throw gone();
    if (q.status === 'sent') return;
    if (q.status !== 'draft') throw conflict('This quote was already answered.', 'quote_closed');
    if (q.total_cents <= 0) throw conflict('Add a price before sending.', 'quote_empty');
    if (!q.event_starts_at || !q.event_ends_at) throw conflict('Set the event time first.', 'quote_incomplete');
    const place = await placeEvent(tx, { startsAt: q.event_starts_at, endsAt: q.event_ends_at }, { team: true });
    assertPlaced(place);
    if (q.event_date! < today()) throw conflict('That date has already passed.', 'date_past');
    const { policy } = await loadRules(tx);
    await tx.query(`update app.quotes set status = 'superseded' where request_id = $1 and status in ('sent','declined','expired') and id <> $2`, [q.request_id, q.id]);
    await tx.query(`update app.quotes set status = 'sent', sent_at = now(), valid_until = now() + make_interval(days => $2) where id = $1`, [q.id, policy.quote_valid_days]);
    await tx.query(`update app.customer_requests set status = 'quoted' where id = $1`, [q.request_id]);
    await emit(tx, 'quote.sent', 'quote', q.id, { request_id: q.request_id, total_cents: q.total_cents });
  }, requestId);
}

const requestChange = v.object({ id: v.uuid(), action: v.oneOf(['close', 'reopen', 'note']), reason: v.optional(v.string({ max: 500 })), notes: v.optional(v.nullable(v.string({ max: 5000 }))) });
export function changeRequest(db: Db, p: Principal, raw: unknown, requestId: string): Promise<void> {
  const i = parse(requestChange, raw);
  return withPrincipal(db, p, async (tx) => {
    const [r] = await tx.query<Request>('select * from app.customer_requests where id = $1 for update', [i.id]);
    if (!r) throw gone();
    if (i.action === 'note') { await tx.query('update app.customer_requests set manager_notes = $2 where id = $1', [r.id, i.notes || null]); return; }
    if (r.status === 'booked') throw conflict('This request already has a booking. Change the booking instead.', 'already_booked');
    if (i.action === 'close') {
      await tx.query(`update app.customer_requests set status = 'closed', close_reason = $2 where id = $1`, [r.id, i.reason || null]);
      await tx.query(`update app.quotes set status = 'superseded' where request_id = $1 and status in ('draft','sent')`, [r.id]);
      await emit(tx, 'request.closed', 'request', r.id, {}, `request.closed:${r.id}:${requestId}`);
    } else {
      await tx.query(`update app.customer_requests set status = 'in_review', close_reason = null where id = $1 and status = 'closed'`, [r.id]);
    }
  }, requestId);
}

/** A message in the customer's conversation. Notes stay inside the team. */
export function writeMessage(db: Db, p: Principal, raw: unknown, requestId: string): Promise<void> {
  const i = parse(v.object({ customerId: v.uuid(), bookingId: v.optional(v.nullable(v.uuid())), body: v.string({ min: 1, max: 4000 }), internal: v.optional(v.boolean()) }), raw);
  return withPrincipal(db, p, async (tx) => {
    const [c] = await tx.query('select 1 from app.customers where id = $1', [i.customerId]);
    if (!c) throw gone();
    const [m] = await tx.query<{ id: string }>(
      `insert into app.messages (customer_id, booking_id, channel, direction, status, body, author_user_id) values ($1, (select id from app.bookings where id = $2 and customer_id = $1), $3, $4, $5, $6, $7) returning id`,
      [i.customerId, i.bookingId ?? null, i.internal ? 'note' : 'chat', i.internal ? 'internal' : 'outbound', i.internal ? 'logged' : 'sent', i.body, p.userId]);
    if (!i.internal) await emit(tx, 'message.sent', 'message', m.id, {});
  }, requestId);
}
