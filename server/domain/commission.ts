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
import { paidCents } from './bookings.ts';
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

export interface Statement {
  terms: { agencyName: string; amountCents: number; isActive: boolean; agreedAt: string | null };
  totals: { earnedCents: number; reversedCents: number; netCents: number; bookings: number; outstandingCents: number };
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
    return { terms: { agencyName: t.agency_name, amountCents: t.amount_cents, isActive: t.is_active, agreedAt: t.agreed_at }, totals, months, entries, environment: readAppEnv() };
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
