/**
 * Instant booking: a standard website request is reserved without a manual quote.
 *
 * Nothing here replaces the existing steps. The pricing engine prices the event,
 * the system writes and accepts the quote Tony would otherwise send, and
 * `bookFromQuote` holds a truck and issues the agreement exactly as a customer's
 * acceptance does. The booking is confirmed only by a verified deposit
 * (payments.settle -> confirmBooking), and the hold expires on its own.
 *
 * Eligible only when every price is known: the package, guest pricing rules and
 * approved add-ons cover the event, the city is served, online payment and the
 * agreement are ready, and Tony switched instant booking on. Anything else stays
 * a request for Tony.
 */
import type { Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { ApiError } from '../api/errors.ts';
import { paymentsReady } from '../integrations/payments.ts';
import { eventWindow } from './availability.ts';
import { bookFromQuote, type Booking } from './bookings.ts';
import { loadRules, type Rules } from './policy.ts';
import { loadCatalog, priceEvent, promotionUses, type PriceInput, type PriceResult } from './pricing.ts';
import { addDays, today } from './time.ts';

export type InstantBlocker = 'off' | 'no_package' | 'needs_review' | 'outside_area' | 'payments_off' | 'agreement_not_ready';

/** Is the whole site ready to book instantly (before any event details)? */
export async function instantReady(tx: Queryable, rules?: Rules): Promise<boolean> {
  const { policy } = rules ?? await loadRules(tx);
  if (!policy.instant_booking || !policy.requests_enabled) return false;
  if (!(await paymentsReady(tx))) return false;
  if (policy.require_agreement && !(await tx.query(`select 1 from app.contract_templates where status = 'approved'`)).length) return false;
  return true;
}

/** Why this event cannot be booked instantly, or null when it can. */
export async function instantBlocker(tx: Queryable, price: Pick<PriceResult, 'open' | 'totalCents'>, input: Pick<PriceInput, 'packageSlug' | 'city'>, rules?: Rules): Promise<InstantBlocker | null> {
  const r = rules ?? await loadRules(tx);
  if (!r.policy.instant_booking) return 'off';
  if (!input.packageSlug || price.totalCents <= 0) return 'no_package';
  // 'review' is always listed (a quote is normally reviewed); any other open item means a price is unknown.
  if (price.open.some((o) => o !== 'review')) return 'needs_review';
  if (!r.settings.service_area.some((c) => c.toLowerCase() === (input.city ?? '').trim().toLowerCase())) return 'outside_area';
  if (!(await instantReady(tx, r))) return (await paymentsReady(tx)) ? 'agreement_not_ready' : 'payments_off';
  return null;
}

const dateTaken = () => new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'event.date', issue: 'is fully booked' }]);

/**
 * Turn a just-saved website request into a booking when it qualifies. Runs in the
 * request's transaction, so a date taken by a simultaneous checkout rolls the whole
 * request back and the customer is asked to pick another date.
 */
export async function bookInstantly(tx: Queryable, requestId: string): Promise<Booking | null> {
  const rules = await loadRules(tx);
  const [r] = await tx.query<Row<'customer_requests'>>('select * from app.customer_requests where id = $1', [requestId]);
  if (!r?.event_date || !r.start_time || !r.package_id) return null;
  const [pack] = await tx.query<{ slug: string }>('select slug from app.packages where id = $1', [r.package_id]);
  const minutes = r.duration_minutes ?? rules.policy.default_event_minutes ?? 180;
  const addOns = ((r.selections as { addOns?: { id: string }[] }).addOns ?? []).map((a) => a.id);
  const input: PriceInput = { packageSlug: pack?.slug ?? null, guestCount: r.guest_count, eventDate: r.event_date, city: r.venue_city, durationMinutes: minutes, addOns, promoCode: r.promo_code };
  const price = priceEvent(input, await loadCatalog(tx), today(), await promotionUses(tx));
  if (await instantBlocker(tx, price, input, rules)) return null;

  const lang = r.language === 'es' ? 'es' : 'en';
  const w = eventWindow(r.event_date, r.start_time.slice(0, 5), minutes);
  const balanceDueOn = rules.policy.balance_due_days !== null ? addDays(r.event_date, -rules.policy.balance_due_days) : null;
  const [q] = await tx.query<Row<'quotes'>>(
    `insert into app.quotes (customer_id, request_id, package_id, status, event_date, guest_count, event_type, event_starts_at, event_ends_at, venue_name, venue_address, venue_city,
       subtotal_cents, discount_cents, fee_cents, tax_cents, total_cents, deposit_cents, balance_due_on, language, promotion_id, sent_at, valid_until, notes)
     values ($1, $2, $3, 'sent', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, now(), now() + interval '1 day', 'Instant booking: priced by your rules, no manual quote.')
     returning *`,
    [r.customer_id, r.id, r.package_id, r.event_date, r.guest_count, r.event_type, w.startsAt, w.endsAt, r.venue_name, r.venue_address, r.venue_city,
      price.subtotalCents, price.discountCents, price.feeCents, price.taxCents, price.totalCents, price.depositCents, balanceDueOn && balanceDueOn < r.event_date ? balanceDueOn : r.event_date, lang, price.promotionId]);
  for (const [k, l] of price.lines.entries()) {
    await tx.query('insert into app.quote_lines (quote_id, kind, package_id, description, quantity, unit_price_cents, line_total_cents, sort_order) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [q.id, l.kind, l.packageId ?? null, l.description[lang], l.quantity, l.unitPriceCents, l.lineTotalCents, k + 1]);
  }
  await tx.query(`update app.customer_requests set status = 'quoted' where id = $1`, [r.id]);
  const [c] = await tx.query<{ full_name: string }>('select full_name from app.customers where id = $1', [r.customer_id]);
  try {
    return await bookFromQuote(tx, q, c.full_name, true);
  } catch (err) {
    if (err instanceof ApiError && err.code === 'CONFLICT') throw dateTaken();   // the last truck went to someone else a moment ago
    throw err;
  }
}
