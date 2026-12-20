/**
 * Agency commission: a fixed amount per qualifying booking.
 *
 * Qualifies: the booking is confirmed AND at least its full deposit has
 * been received. Earned once per booking, whatever is paid later.
 * Reversed once if everything the customer paid is refunded. The
 * database enforces both limits (unique booking + kind) and the ledger is
 * append-only. Demo entries are marked 'simulated'; no money moves.
 */
import type { Db, Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { withPrincipal, type Principal } from '../auth/authz.ts';
import { readAppEnv } from '../env.ts';
import { conflict, paidCents } from './bookings.ts';
import { emit } from './events.ts';

export async function commissionTerms(tx: Queryable): Promise<Row<'commission_terms'>> {
  return (await tx.query<Row<'commission_terms'>>('select * from app.commission_terms where id'))[0];
}

/** Server rights required. Safe to call any number of times. */
export async function accrueCommission(tx: Queryable, bookingId: string): Promise<boolean> {
  const t = await commissionTerms(tx);
  if (!t.is_active || t.amount_cents === 0) return false;
  const [b] = await tx.query<{ status: string; deposit_cents: number; booking_no: number }>('select status, deposit_cents, booking_no from app.bookings where id = $1', [bookingId]);
  if (!b || !['confirmed', 'completed'].includes(b.status)) return false;
  const paid = await paidCents(tx, bookingId);
  if (paid <= 0 || paid < b.deposit_cents) return false;
  const [pay] = await tx.query<{ id: string; commission_cents: number; provider: string }>(
    `select id, commission_cents, provider from app.payments where booking_id = $1 and kind <> 'refund' and status in ('succeeded','refunded') order by commission_cents desc, paid_at limit 1`, [bookingId]);
  const [{ name }] = await tx.query<{ name: string }>('select app.current_environment() as name');
  const collected = pay.provider === 'stripe' && pay.commission_cents > 0;        // Stripe already moved it with the charge
  const rows = await tx.query<{ id: string }>(
    `insert into app.commission_entries (booking_id, payment_id, kind, amount_cents, status, reason) values ($1, $2, 'earned', $3, $4, $5)
     on conflict (booking_id, kind) do nothing returning id`,
    [bookingId, pay.id, t.amount_cents, name === 'demo' ? 'simulated' : collected ? 'collected' : 'accrued', `Paid booking #${b.booking_no}`]);
  if (rows[0]) await emit(tx, 'commission.earned', 'commission', rows[0].id, { booking_no: b.booking_no, amount_cents: t.amount_cents });
  return rows.length > 0;
}

export async function reverseCommission(tx: Queryable, bookingId: string): Promise<boolean> {
  if (await paidCents(tx, bookingId) > 0) return false;
  const [e] = await tx.query<Row<'commission_entries'>>(`select * from app.commission_entries where booking_id = $1 and kind = 'earned'`, [bookingId]);
  if (!e) return false;
  const rows = await tx.query<{ id: string }>(
    `insert into app.commission_entries (booking_id, payment_id, kind, amount_cents, status, reason) values ($1, $2, 'reversal', $3, $4, 'Everything paid was refunded')
     on conflict (booking_id, kind) do nothing returning id`, [bookingId, e.payment_id, -e.amount_cents, e.status]);
  if (rows[0]) await emit(tx, 'commission.reversed', 'commission', rows[0].id, { amount_cents: -e.amount_cents });
  return rows.length > 0;
}

export type Settlement = 'outstanding' | 'paid' | 'collected' | 'failed' | 'reversed' | 'reversed_after_payment';
export interface Statement {
  terms: { agencyName: string; amountCents: number; isActive: boolean; agreedAt: string | null };
  totals: { earnedCents: number; reversedCents: number; netCents: number; bookings: number; outstandingCents: number; paidCents: number; collectedCents: number; failedCount: number; owedBackCents: number };
  settlement: { entryNo: number; bookingNo: number; eventDate: string; amountCents: number; ledgerStatus: string; settlement: Settlement; payoutNo: number | null; paidOn: string | null }[];
  payouts: { no: number; amountCents: number; method: string; reference: string; paidOn: string; status: string; verification: string; note: string | null; recordedAt: string; recordedBy: string | null; statusChangedAt: string | null; statusChangedBy: string | null; statusReason: string | null; entryNos: number[] }[];
  months: { month: string; netCents: number; bookings: number }[];
  entries: { no: number; kind: string; amountCents: number; status: string; reason: string; at: string; bookingNo: number; eventDate: string; bookingStatus: string }[];
  environment: string | null;
}

/** The same statement for the agency and for TC Tacos. Contains no customer details. */
export function statement(db: Db, p: Principal, requestId?: string): Promise<Statement> {
  return withPrincipal(db, p, async (tx) => {
    const t = await commissionTerms(tx);
    const entries = await tx.query<Statement['entries'][number]>(
      `select entry_no as no, kind, amount_cents as "amountCents", status, reason, created_at as at, booking_no as "bookingNo", event_date as "eventDate", booking_status as "bookingStatus"
         from app.commission_statement order by entry_no desc limit 500`);
    const [totals] = await tx.query<Statement['totals']>(
      `select coalesce(sum(amount_cents) filter (where kind = 'earned'), 0)::int as "earnedCents", coalesce(sum(amount_cents) filter (where kind = 'reversal'), 0)::int as "reversedCents",
              coalesce(sum(amount_cents), 0)::int as "netCents", (count(*) filter (where kind = 'earned'))::int as bookings,
              coalesce(sum(amount_cents) filter (where status = 'accrued'), 0)::int as "outstandingCents" from app.commission_statement`);
    const months = await tx.query<Statement['months'][number]>(
      `select to_char(app.business_date(created_at), 'YYYY-MM') as month, sum(amount_cents)::int as "netCents", (count(*) filter (where kind = 'earned'))::int as bookings
         from app.commission_statement group by 1 order by 1 desc limit 12`);
    const settlement = await tx.query<Statement['settlement'][number]>(
      `select entry_no as "entryNo", booking_no as "bookingNo", event_date as "eventDate", amount_cents as "amountCents", ledger_status as "ledgerStatus", settlement, payout_no as "payoutNo", paid_on as "paidOn"
         from app.commission_settlement order by entry_no desc limit 500`);
    const payouts = await tx.query<Statement['payouts'][number]>(
      `select payout_no as no, amount_cents as "amountCents", method, reference, paid_on as "paidOn", status, verification, note, recorded_at as "recordedAt", recorded_by_name as "recordedBy",
              status_changed_at as "statusChangedAt", status_changed_by_name as "statusChangedBy", status_reason as "statusReason", coalesce(entry_nos, '{}') as "entryNos"
         from app.commission_payout_statement order by payout_no desc limit 200`);
    const sum = (k: Settlement) => settlement.filter((x) => x.settlement === k).reduce((a, x) => a + x.amountCents, 0);
    Object.assign(totals, { outstandingCents: sum('outstanding') + sum('failed'), paidCents: sum('paid'), collectedCents: sum('collected'), failedCount: settlement.filter((x) => x.settlement === 'failed').length, owedBackCents: sum('reversed_after_payment') });
    return { terms: { agencyName: t.agency_name, amountCents: t.amount_cents, isActive: t.is_active, agreedAt: t.agreed_at }, totals, settlement, payouts, months, entries, environment: readAppEnv() };
  }, requestId);
}

export interface Reconciliation { checked: number; missing: number; unexpected: number; repaired: number }

/** Ledger check: every qualifying booking has exactly one commission, and nothing else does. */
export function reconcileCommission(db: Db, repair: boolean, requestId: string): Promise<Reconciliation> {
  return db.transaction(async (tx) => {
    const t = await commissionTerms(tx);
    const rows = await tx.query<{ id: string; deposit_cents: number; status: string; earned: boolean; reversed: boolean }>(
      `select b.id, b.deposit_cents, b.status, exists (select 1 from app.commission_entries e where e.booking_id = b.id and kind = 'earned') as earned,
              exists (select 1 from app.commission_entries e where e.booking_id = b.id and kind = 'reversal') as reversed
         from app.bookings b where exists (select 1 from app.payments p where p.booking_id = b.id and p.status in ('succeeded','refunded'))
                                or exists (select 1 from app.commission_entries e where e.booking_id = b.id)`);
    const out: Reconciliation = { checked: rows.length, missing: 0, unexpected: 0, repaired: 0 };
    for (const r of rows) {
      const paid = await paidCents(tx, r.id);
      if (!r.earned && t.is_active && ['confirmed', 'completed'].includes(r.status) && paid > 0 && paid >= r.deposit_cents) {
        out.missing++;
        if (repair && await accrueCommission(tx, r.id)) out.repaired++;
      }
      if (r.earned && !r.reversed && paid <= 0) {
        out.unexpected++;
        if (repair && await reverseCommission(tx, r.id)) out.repaired++;
      }
    }
    return out;
  }, { actorType: 'system', requestId });
}

// ------------------------------------------------------------ settlement (owner, by hand)
export const PAYOUT_METHODS = ['paypal', 'zelle', 'check', 'bank_transfer', 'cash', 'other'] as const;
export interface PayoutInput { entryNos: number[]; amountCents: number; method: typeof PAYOUT_METHODS[number]; reference: string; paidOn: string; note?: string | null }

/**
 * Records that TC Tacos paid outstanding commissions by hand. Runs with the
 * owner's own rights (RLS: owner only). The amount must equal the chosen
 * commissions; each commission can stand in one payment only; the same
 * reference cannot be used twice. It is a record, not a verified transfer.
 */
export async function recordPayout(tx: Queryable, userId: string, i: PayoutInput): Promise<{ payoutNo: number }> {
  const nos = [...new Set(i.entryNos)];
  if (!nos.length) throw conflict('Choose at least one commission.', 'nothing_chosen');
  const rows = await tx.query<{ id: string; entry_no: number; amount_cents: number; settlement: Settlement }>(
    `select id, entry_no, amount_cents, settlement from app.commission_settlement where entry_no = any($1::bigint[])`, [nos]);  // a race ends at the unique index: one standing payment per commission
  if (rows.length !== nos.length) throw conflict('A chosen commission does not exist.', 'unknown_commission');
  const blocked = rows.find((r) => !['outstanding', 'failed'].includes(r.settlement));
  if (blocked) throw conflict(`Commission ${blocked.entry_no} is not outstanding (${blocked.settlement.replaceAll('_', ' ')}).`, 'not_outstanding');
  const total = rows.reduce((a, r) => a + r.amount_cents, 0);
  if (total !== i.amountCents) throw conflict(`The amount must equal the chosen commissions (${(total / 100).toFixed(2)}).`, 'amount_mismatch');
  const [{ name }] = await tx.query<{ name: string }>('select app.current_environment() as name');
  const [p] = await tx.query<{ id: string; payout_no: number }>(
    `insert into app.commission_payouts (amount_cents, method, reference, paid_on, verification, note, recorded_by) values ($1, $2, btrim($3), $4, $5, $6, $7) returning id, payout_no`,
    [i.amountCents, i.method, i.reference, i.paidOn, name === 'demo' ? 'simulated' : 'manual', i.note ?? null, userId]);
  for (const r of rows) await tx.query('insert into app.commission_payout_items (payout_id, entry_id, amount_cents) values ($1, $2, $3)', [p.id, r.id, r.amount_cents]);
  await emit(tx, 'commission.payout_recorded', 'commission_payout', p.id, { payout_no: p.payout_no, amount_cents: i.amountCents, entries: nos.length });
  return { payoutNo: Number(p.payout_no) };
}

/** A recorded payment bounced (failed) or was entered by mistake (voided): its commissions are owed again. */
export async function changePayout(tx: Queryable, userId: string, payoutNo: number, status: 'failed' | 'voided', reason: string): Promise<void> {
  const [p] = await tx.query<{ id: string; status: string }>('select id, status from app.commission_payouts where payout_no = $1 for update', [payoutNo]);
  if (!p) throw conflict('That payment does not exist.', 'unknown_payout');
  if (p.status !== 'paid') throw conflict('That payment was already marked failed or voided.', 'already_changed');
  await tx.query(`update app.commission_payouts set status = $2, status_reason = btrim($3), status_changed_at = now(), status_changed_by = $4 where id = $1`, [p.id, status, reason, userId]);
  await tx.query('update app.commission_payout_items set active = false where payout_id = $1 and active', [p.id]);
  await emit(tx, `commission.payout_${status}`, 'commission_payout', p.id, { payout_no: payoutNo });
}
