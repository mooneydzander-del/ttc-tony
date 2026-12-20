/** Numbers for the Manager. Counts and money only; safe to send to n8n. */
import type { Queryable } from '../db/client.ts';
import { dayBounds } from './time.ts';

export interface Report {
  from: string; to: string;
  requests: number; quotesSent: number; quotesAccepted: number; bookingsConfirmed: number; cancelled: number;
  receivedCents: number; refundedCents: number; bookedCents: number; outstandingCents: number;
  months: { month: string; receivedCents: number; events: number }[];
  byType: { type: string; events: number }[]; byPackage: { en: string; es: string; events: number }[]; sources: { source: string; requests: number }[];
}

export async function businessReport(tx: Queryable, from: string, to: string): Promise<Report> {
  const span = [dayBounds(from)[0], dayBounds(to)[1]];
  const [a] = await tx.query<Omit<Report, 'from' | 'to' | 'months' | 'byType' | 'byPackage' | 'sources'>>(
    `select (select count(*)::int from app.customer_requests where created_at >= $1 and created_at < $2) as requests,
            (select count(*)::int from app.quotes where sent_at >= $1 and sent_at < $2) as "quotesSent",
            (select count(*)::int from app.quotes where accepted_at >= $1 and accepted_at < $2) as "quotesAccepted",
            (select count(*)::int from app.bookings where confirmed_at >= $1 and confirmed_at < $2) as "bookingsConfirmed",
            (select count(*)::int from app.bookings where cancelled_at >= $1 and cancelled_at < $2) as cancelled,
            (select coalesce(sum(amount_cents), 0)::int from app.payments where kind <> 'refund' and status in ('succeeded','refunded') and paid_at >= $1 and paid_at < $2) as "receivedCents",
            (select coalesce(sum(amount_cents), 0)::int from app.payments where kind = 'refund' and status = 'succeeded' and paid_at >= $1 and paid_at < $2) as "refundedCents",
            (select coalesce(sum(total_cents), 0)::int from app.bookings where status in ('confirmed','completed') and confirmed_at >= $1 and confirmed_at < $2) as "bookedCents",
            (select coalesce(sum(greatest(0, b.total_cents - coalesce((select sum(case when p.kind = 'refund' then -p.amount_cents else p.amount_cents end) from app.payments p
                 where p.booking_id = b.id and (p.status = 'succeeded' or (p.status = 'refunded' and p.kind <> 'refund'))), 0))), 0)::int
               from app.bookings b where b.status in ('confirmed','completed')) as "outstandingCents"`, span);
  const months = await tx.query<Report['months'][number]>(
    `select to_char(m, 'YYYY-MM') as month,
            coalesce((select sum(case when kind = 'refund' then -amount_cents else amount_cents end) from app.payments where (status = 'succeeded' or (status = 'refunded' and kind <> 'refund'))
                       and to_char(app.business_date(paid_at), 'YYYY-MM') = to_char(m, 'YYYY-MM')), 0)::int as "receivedCents",
            (select count(*)::int from app.bookings where status in ('confirmed','completed') and to_char(event_date, 'YYYY-MM') = to_char(m, 'YYYY-MM')) as events
       from generate_series(date_trunc('month', $1::date) - interval '5 months', date_trunc('month', $1::date) + interval '3 months', interval '1 month') m order by m`, [to]);
  const byType = await tx.query<Report['byType'][number]>(`select coalesce(event_type, 'other') as type, count(*)::int as events from app.bookings where status in ('confirmed','completed') and event_date between $1 and $2 group by 1 order by 2 desc`, [from, to]);
  const byPackage = await tx.query<Report['byPackage'][number]>(`select p.name_en as en, p.name_es as es, count(*)::int as events from app.bookings b join app.packages p on p.id = b.package_id where b.status in ('confirmed','completed') and b.event_date between $1 and $2 group by 1, 2 order by 3 desc`, [from, to]);
  const sources = await tx.query<Report['sources'][number]>(`select source, count(*)::int as requests from app.customer_requests where created_at >= $1 and created_at < $2 group by 1 order by 2 desc`, span);
  return { from, to, ...a, months, byType, byPackage, sources };
}

export interface AutomationStatus { waiting: number; failed: number; stuck: number; messagesWaiting: number; messagesFailed: number; messagesBlocked: number; oldestWaitingMinutes: number }
export async function automationStatus(tx: Queryable): Promise<AutomationStatus> {
  const [r] = await tx.query<AutomationStatus & Record<string, unknown>>(
    `select (count(*) filter (where status in ('pending','processing')))::int as waiting, (count(*) filter (where status = 'failed' and attempts < 6))::int as failed, (count(*) filter (where status = 'failed' and attempts >= 6))::int as stuck,
            coalesce(extract(epoch from now() - min(created_at) filter (where status = 'pending' and available_at <= now())) / 60, 0)::int as "oldestWaitingMinutes",
            (select count(*)::int from app.notifications where status = 'pending' and scheduled_for <= now()) as "messagesWaiting",
            (select count(*)::int from app.notifications where status = 'failed' and created_at > now() - interval '7 days') as "messagesFailed",
            (select count(*)::int from app.notifications where status = 'blocked' and created_at > now() - interval '7 days') as "messagesBlocked"
       from app.automation_events`);
  return r;
}
