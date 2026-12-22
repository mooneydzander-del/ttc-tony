/**
 * Payments. Every result, from a webhook, a demo checkout or a manual
 * entry, goes through `settle`, which is safe to repeat: the provider's
 * event id is stored once and a payment is applied once.
 */
import type { Db, Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { ApiError } from '../api/errors.ts';
import { parse, v } from '../api/validate.ts';
import { withPrincipal, type Principal } from '../auth/authz.ts';
import { allowedOrigins, readAppEnv } from '../env.ts';
import { activeProvider, providerByName, type PaymentProvider, type ProviderEvent } from '../integrations/payments.ts';
import { asCustomer, conflict, confirmBooking, flag, gone, holdDate, paidCents, type Booking } from './bookings.ts';
import { accrueCommission, commissionTerms, reverseCommission } from './commission.ts';
import { emit } from './events.ts';
import { loadRules } from './policy.ts';
import { formatDate, formatMoney } from './time.ts';

type Payment = Row<'payments'>;
const CHECKOUT_MINUTES = 35;                                   // longer than the shortest checkout Stripe allows (30)

/** Why this customer cannot pay the deposit yet, or null. Also used to explain it in the portal. */
export async function depositBlocker(tx: Queryable, b: Booking): Promise<string | null> {
  if (b.status === 'cancelled') return 'booking_closed';
  if (b.total_cents === null) return 'total_missing';
  if (b.status !== 'pending_review') return 'already_paid';
  if (b.deposit_cents === 0) return 'no_deposit';
  if (await paidCents(tx, b.id) >= b.deposit_cents) return 'already_paid';
  const { policy } = await loadRules(tx);
  if (policy.require_agreement) {
    const contracts = await tx.query<{ status: string }>(`select status from app.contracts where booking_id = $1 and status <> 'void'`, [b.id]);
    if (!contracts.some((c) => c.status === 'signed')) return contracts.some((c) => c.status === 'sent') ? 'agreement_required' : 'agreement_not_ready';
  }
  return null;
}
const BLOCKERS: Record<string, string> = {
  booking_closed: 'This booking is closed.', total_missing: 'Tony still has to confirm the total.', already_paid: 'This is already paid.', no_deposit: 'This booking needs no deposit.',
  agreement_required: 'Please sign the agreement first.', agreement_not_ready: 'Tony still has to finish your agreement. He will contact you.',
};

export async function startCheckout(db: Db, p: Principal, input: { bookingId: string; kind: 'deposit' | 'balance'; language: 'en' | 'es' }, requestId: string): Promise<{ url: string; paymentId: string }> {
  const made = await asCustomer(db, p, requestId, (tx) => tx.query<{ id: string }>('select id from app.bookings where id = $1', [input.bookingId]), async (tx, seen) => {
    const [b] = await tx.query<Booking>('select * from app.bookings where id = $1 for update', [seen.id]);
    const provider = await activeProvider(tx);
    const paid = await paidCents(tx, b.id);
    let amount: number;
    if (input.kind === 'deposit') {
      const why = await depositBlocker(tx, b);
      if (why) throw conflict(BLOCKERS[why], why);
      amount = b.deposit_cents - paid;
    } else {
      if (b.status !== 'confirmed' && b.status !== 'completed') throw conflict('The deposit comes first.', 'deposit_first');
      amount = (b.total_cents ?? 0) - paid;
      if (amount <= 0) throw conflict(BLOCKERS.already_paid, 'already_paid');
    }
    const holdId = input.kind === 'deposit' ? await holdDate(tx, b, CHECKOUT_MINUTES) : null;
    const [open] = await tx.query<{ id: string; checkout_url: string }>(
      `select id, checkout_url from app.payments where booking_id = $1 and kind = $2 and status = 'pending' and provider = $3 and amount_cents = $4
          and checkout_url is not null and checkout_expires_at > now() + interval '2 minutes' order by created_at desc limit 1`, [b.id, input.kind, provider.name, amount]);
    if (open) return { open, provider, payment: null, email: null, title: '' };
    const t = await commissionTerms(tx);
    const [earned] = await tx.query(`select 1 from app.commission_entries where booking_id = $1 and kind = 'earned'`, [b.id]);
    const commission = t.is_active && provider.collectsCommission && input.kind === 'deposit' && !earned && amount > t.amount_cents ? t.amount_cents : 0;
    const [payment] = await tx.query<Payment>(
      `insert into app.payments (booking_id, hold_id, quote_id, kind, status, amount_cents, provider, commission_cents, checkout_expires_at)
       values ($1, $2, $3, $4, 'pending', $5, $6, $7, now() + make_interval(mins => $8)) returning *`,
      [b.id, holdId, b.quote_id, input.kind, amount, provider.name, commission, CHECKOUT_MINUTES]);
    const [c] = await tx.query<{ email: string | null }>('select email from app.customers where id = $1', [b.customer_id]);
    const es = input.language === 'es', label = input.kind === 'deposit' ? (es ? 'Depósito' : 'Deposit') : (es ? 'Saldo' : 'Balance');
    return { open: null, provider, payment, email: c.email, title: `TC Tacos Catering · ${label} #${b.booking_no} · ${formatDate(b.event_date, input.language)}` };
  });
  if (made.open) return { url: made.open.checkout_url, paymentId: made.open.id };
  const { provider, payment } = made as { provider: PaymentProvider; payment: Payment };
  const origin = allowedOrigins()[0] ?? '';
  try {
    // Outside the transaction: a slow provider must not hold database locks.
    const c = await provider.createCheckout({
      paymentId: payment.id, amountCents: payment.amount_cents, commissionCents: payment.commission_cents, description: made.title, customerEmail: made.email, language: input.language,
      successUrl: `${origin}/portal#/paid/${payment.id}`, cancelUrl: `${origin}/portal#/booking/${input.bookingId}`, expiresAt: payment.checkout_expires_at!,
    });
    await db.query(`update app.payments set checkout_url = $2, provider_payment_id = $3 where id = $1 and status = 'pending'`, [payment.id, c.url, c.reference]);
    return { url: c.url, paymentId: payment.id };
  } catch (err) {
    console.error(`[payments] ${requestId} checkout failed:`, (err as Error).message);
    await db.query(`update app.payments set status = 'failed', failure_reason = 'The payment page could not be opened.' where id = $1 and status = 'pending'`, [payment.id]);
    throw new ApiError('SERVICE_UNAVAILABLE', 'The payment page could not be opened. Please try again.', undefined, 'provider_unavailable');
  }
}

/** Money arrived: confirm the booking, earn the commission, tell everyone. Never throws the payment away. */
async function afterPaid(tx: Queryable, pay: Payment, team: string | null): Promise<void> {
  await emit(tx, 'payment.succeeded', 'payment', pay.id, { booking_id: pay.booking_id, kind: pay.kind, amount_cents: pay.amount_cents, provider: pay.provider });
  if (!pay.booking_id) return;
  const [b] = await tx.query<Booking>('select * from app.bookings where id = $1', [pay.booking_id]);
  if (b.status === 'cancelled') {
    await flag(tx, b.id, `${formatMoney(pay.amount_cents)} was paid after the booking was cancelled. Refund it or contact the customer.`);
  } else if (b.status === 'pending_review' && await paidCents(tx, b.id) >= b.deposit_cents) {
    const r = await confirmBooking(tx, b.id, { by: team, team: team !== null });
    if (!r.confirmed) await flag(tx, b.id, `The deposit is paid, but: ${r.problem} Choose another date or refund it.`);
  }
  await accrueCommission(tx, b.id);
}

async function afterRefund(tx: Queryable, original: Payment, refund: Payment): Promise<void> {
  const [{ n }] = await tx.query<{ n: number }>(`select coalesce(sum(amount_cents), 0)::int as n from app.payments where refund_of = $1 and status = 'succeeded'`, [original.id]);
  if (n >= original.amount_cents) await tx.query(`update app.payments set status = 'refunded' where id = $1`, [original.id]);
  await emit(tx, 'payment.refunded', 'payment', refund.id, { booking_id: original.booking_id, amount_cents: refund.amount_cents });
  if (original.booking_id) {
    await reverseCommission(tx, original.booking_id);
    if (await paidCents(tx, original.booking_id) <= 0) {
      await tx.query(`update app.bookings set attention = null where id = $1 and status = 'cancelled'`, [original.booking_id]);
      await tx.query(`update app.bookings set attention = 'Everything paid was refunded, but the event is still on the calendar.' where id = $1 and status = 'confirmed'`, [original.booking_id]);
    }
  }
}

export type SettleResult = 'applied' | 'ignored' | 'unmatched' | 'duplicate';

export function settle(db: Db, provider: 'stripe' | 'paypal' | 'simulated', e: ProviderEvent, requestId: string): Promise<SettleResult> {
  return db.transaction(async (tx) => {
    const [first] = await tx.query<{ id: string }>(
      `insert into app.payment_events (provider, provider_event_id, event_type, outcome) values ($1, $2, $3, 'ignored') on conflict (provider, provider_event_id) do nothing returning id`,
      [provider, e.id, e.type.slice(0, 120)]);
    if (!first) return 'duplicate';
    const done = async (outcome: 'applied' | 'ignored' | 'unmatched', detail: string | null = null, paymentId: string | null = null) => {
      await tx.query('update app.payment_events set outcome = $2, detail = $3, payment_id = $4 where id = $1', [first.id, outcome, detail, paymentId]);
      return outcome;
    };
    if (e.outcome === 'ignored' || e.outcome === 'needs_capture') return done('ignored', e.reason ?? null);
    const [pay] = e.paymentId
      ? await tx.query<Payment>(`select * from app.payments where id = $1 and provider = $2 and kind <> 'refund' for update`, [e.paymentId, provider])
      : e.reference ? await tx.query<Payment>(`select * from app.payments where provider = $1 and provider_payment_id = $2 and kind <> 'refund' for update`, [provider, e.reference]) : [];
    if (!pay) return done('unmatched', 'No payment matches this event.');

    if (e.outcome === 'succeeded') {
      if (pay.status === 'succeeded' || pay.status === 'refunded') return done('ignored', 'Already applied.', pay.id);
      if (e.amountCents !== pay.amount_cents) {
        if (pay.booking_id) await flag(tx, pay.booking_id, `${provider} reported a payment with a different amount than expected. Check it in ${provider} before doing anything else.`);
        return done('ignored', `Amount mismatch: expected ${pay.amount_cents}, received ${e.amountCents}.`, pay.id);
      }
      const [paid] = await tx.query<Payment>(
        `update app.payments set status = 'succeeded', paid_at = now(), provider_payment_id = coalesce($2, provider_payment_id), method = $3, failure_reason = null where id = $1 returning *`,
        [pay.id, e.reference, provider === 'paypal' ? 'paypal' : 'card']);
      await afterPaid(tx, paid, null);
      return done('applied', null, pay.id);
    }
    if (e.outcome === 'failed' || e.outcome === 'expired') {
      if (pay.status !== 'pending') return done('ignored', `Payment is ${pay.status}.`, pay.id);
      await tx.query('update app.payments set status = $2, failure_reason = $3 where id = $1', [pay.id, e.outcome === 'failed' ? 'failed' : 'cancelled', e.reason ?? (e.outcome === 'failed' ? 'The payment was declined.' : 'The payment page expired.')]);
      if (e.outcome === 'failed') await emit(tx, 'payment.failed', 'payment', pay.id, { booking_id: pay.booking_id, amount_cents: pay.amount_cents });
      return done('applied', null, pay.id);
    }
    // Refund. The provider reports the running total, so one started here and its notification are never counted twice.
    // Providers do not promise order: a refund can arrive before the payment it belongs to. Refuse it without
    // recording it (the transaction rolls back), so the provider delivers it again once the payment is in.
    if (pay.status === 'pending') throw new ApiError('CONFLICT', 'The payment this refund belongs to has not arrived yet. Send it again later.', undefined, 'retry_later');
    if (pay.status !== 'succeeded' && pay.status !== 'refunded') {
      if (pay.booking_id) await flag(tx, pay.booking_id, `${provider} reported a refund for a payment marked ${pay.status}. Check it in ${provider}.`);
      return done('ignored', `Payment is ${pay.status}.`, pay.id);
    }
    const known = await tx.query<Payment>(`select * from app.payments where refund_of = $1 and status in ('pending','succeeded') order by created_at`, [pay.id]);
    const extra = Math.min(e.amountCents ?? 0, pay.amount_cents) - known.reduce((a, r) => a + r.amount_cents, 0);
    if (extra <= 0) return done('ignored', 'Refund already recorded.', pay.id);
    const [refund] = await tx.query<Payment>(
      `insert into app.payments (booking_id, quote_id, kind, status, amount_cents, provider, paid_at, refund_of, note) values ($1, $2, 'refund', 'succeeded', $3, $4, now(), $5, $6) returning *`,
      [pay.booking_id, pay.quote_id, extra, provider, pay.id, `Refunded in ${provider}`]);
    await afterRefund(tx, pay, refund);
    return done('applied', null, pay.id);
  }, { actorType: 'integration', requestId });
}

/** Verified webhook -> settle. PayPal needs one extra step: capture the approved order. */
export async function handleWebhook(db: Db, name: 'stripe' | 'paypal', raw: string, headers: Record<string, string | string[] | undefined>, requestId: string): Promise<SettleResult> {
  const provider = await providerByName(db, name);
  const event = await provider.parseWebhook(raw, headers);
  if (event.outcome === 'needs_capture' && event.reference && provider.capture) {
    const [pending] = await db.query(`select 1 from app.payments where id = $1 and status = 'pending'`, [event.paymentId]);
    if (pending) return settle(db, name, await provider.capture(event.reference), requestId);
  }
  return settle(db, name, event, requestId);
}

/** Demo only: the customer presses Pay, Decline or Cancel on the simulated payment page. */
export async function finishDemoCheckout(db: Db, p: Principal, paymentId: string, outcome: 'succeeded' | 'failed', requestId: string): Promise<SettleResult> {
  if (readAppEnv() !== 'demo') throw new ApiError('NOT_FOUND', 'Not found.');
  const pay = await withPrincipal(db, p, async (tx) => (await tx.query<Payment>(`select * from app.payments where id = $1 and provider = 'simulated'`, [paymentId]))[0], requestId);
  if (!pay) throw gone();
  return settle(db, 'simulated', { id: `sim_evt_${paymentId}_${outcome}`, type: `checkout.${outcome}`, outcome, paymentId, reference: outcome === 'succeeded' ? `sim_pi_${paymentId}` : null, amountCents: pay.amount_cents, reason: outcome === 'failed' ? 'Simulated decline.' : undefined }, requestId);
}

// ------------------------------------------------------------ Manager
const KEY = v.string({ min: 16, max: 80, pattern: /^[A-Za-z0-9-]+$/ });
const manualInput = v.object({
  key: KEY, bookingId: v.uuid(), kind: v.oneOf(['deposit', 'balance']), amountCents: v.cents({ min: 1, max: 10_000_000 }),
  method: v.oneOf(['cash', 'check', 'transfer', 'card', 'paypal', 'other']), note: v.optional(v.string({ max: 500 })),
});

/** Tony received money outside the website. */
export function recordPayment(db: Db, p: Principal, raw: unknown, requestId: string): Promise<{ paymentId: string }> {
  const i = parse(manualInput, raw);
  return withPrincipal(db, p, async (tx) => {
    const [dup] = await tx.query<{ id: string }>('select id from app.payments where idempotency_key = $1', [i.key]);
    if (dup) return { paymentId: dup.id };
    const [b] = await tx.query<Booking>('select * from app.bookings where id = $1 for update', [i.bookingId]);
    if (!b) throw gone();
    if (b.status === 'cancelled') throw conflict('This booking is cancelled.', 'booking_closed');
    if (b.total_cents === null) throw conflict('Set the total first.', 'total_missing');
    const left = b.total_cents - await paidCents(tx, b.id);
    if (i.amountCents > left) throw conflict(left > 0 ? `Only ${formatMoney(left)} is still owed.` : 'This booking is already paid in full.', 'over_balance');
    const [pay] = await tx.query<Payment>(
      `insert into app.payments (booking_id, quote_id, kind, status, amount_cents, provider, paid_at, recorded_by, method, note, idempotency_key)
       values ($1, $2, $3, 'succeeded', $4, $5, now(), $6, $7, $8, $9) returning *`,
      [b.id, b.quote_id, i.kind, i.amountCents, readAppEnv() === 'demo' ? 'simulated' : 'manual', p.userId, i.method, i.note || null, i.key]);
    await tx.query('reset role');                              // the commission ledger is written by the server only
    await afterPaid(tx, pay, p.userId);
    return { paymentId: pay.id };
  }, requestId);
}

const refundInput = v.object({ key: KEY, paymentId: v.uuid(), amountCents: v.cents({ min: 1, max: 10_000_000 }), reason: v.string({ min: 1, max: 500 }) });

export async function refundPayment(db: Db, p: Principal, raw: unknown, requestId: string): Promise<{ refundId: string }> {
  const i = parse(refundInput, raw);
  const made = await withPrincipal(db, p, async (tx) => {
    const [dup] = await tx.query<Payment>('select * from app.payments where idempotency_key = $1', [i.key]);
    if (dup) return { refund: dup, original: null };
    const [original] = await tx.query<Payment>(`select * from app.payments where id = $1 and kind <> 'refund' for update`, [i.paymentId]);
    if (!original) throw gone();
    const [{ n }] = await tx.query<{ n: number }>(`select coalesce(sum(amount_cents), 0)::int as n from app.payments where refund_of = $1 and status in ('pending','succeeded')`, [original.id]);
    const left = ['succeeded', 'refunded'].includes(original.status) ? original.amount_cents - n : 0;
    if (i.amountCents > left) throw conflict(left > 0 ? `Only ${formatMoney(left)} can still be refunded.` : 'There is nothing left to refund.', 'over_refund');
    const [refund] = await tx.query<Payment>(
      `insert into app.payments (booking_id, quote_id, kind, status, amount_cents, provider, recorded_by, refund_of, note, idempotency_key, method)
       values ($1, $2, 'refund', 'pending', $3, $4, $5, $6, $7, $8, $9) returning *`,
      [original.booking_id, original.quote_id, i.amountCents, original.provider, p.userId, original.id, i.reason, i.key, original.method]);
    return { refund, original };
  }, requestId);
  if (!made.original) return { refundId: made.refund.id };
  const { refund, original } = made;
  let reference: string | null = null;
  if (original.provider === 'stripe' || original.provider === 'paypal') {
    try {
      const provider = await providerByName(db, original.provider);
      reference = (await provider.refund({ reference: original.provider_payment_id!, amountCents: refund.amount_cents, fullRefund: refund.amount_cents === original.amount_cents, idempotencyKey: `refund-${refund.id}` })).reference;
    } catch (err) {
      console.error(`[payments] ${requestId} refund failed:`, (err as Error).message);
      await db.query(`update app.payments set status = 'failed', failure_reason = 'The provider did not accept the refund.' where id = $1`, [refund.id]);
      throw new ApiError('SERVICE_UNAVAILABLE', 'The refund did not go through. Nothing was refunded.', undefined, 'provider_unavailable');
    }
  }
  await db.transaction(async (tx) => {
    const [r] = await tx.query<Payment>(`update app.payments set status = 'succeeded', paid_at = now(), provider_payment_id = $2 where id = $1 and status = 'pending' returning *`, [refund.id, reference]);
    if (r) await afterRefund(tx, original, r);
  }, { actorType: 'user', actorId: p.userId, requestId });
  return { refundId: refund.id };
}
