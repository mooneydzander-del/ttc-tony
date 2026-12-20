/**
 * Native availability. One source for the public calendar, quotes,
 * checkout and the Manager.
 *
 * A date's capacity is the lower of "events per day" and the trucks that
 * are active and not blocked. Confirmed and planned truck assignments and
 * unexpired checkout holds use it up. The database's exclusion
 * constraints are the last line of defence against double booking; the
 * per-day advisory lock keeps two checkouts from racing for the last truck.
 */
import type { Queryable } from '../db/client.ts';
import { ApiError } from '../api/errors.ts';
import { businessDate } from '../api/validate.ts';
import { addDays, dayBounds, daysBetween, localInstant, today } from './time.ts';
import { loadRules, type Rules } from './policy.ts';

export type DayState = 'open' | 'limited' | 'full' | 'closed' | 'too_soon' | 'too_far' | 'past';
export interface Day { date: string; state: DayState; capacity: number; used: number }
export interface Window { startsAt: string; endsAt: string }

interface Span { truck_id: string | null; from: string; to: string }
const overlaps = (s: { from: string; to: string }, from: string, to: string) => Date.parse(s.from) < Date.parse(to) && Date.parse(s.to) > Date.parse(from);

/** The time a truck is unavailable because of an event. */
export function occupied(w: Window, rules: Rules): Window {
  if (rules.policy.one_event_per_truck_day) {
    const [startsAt] = dayBounds(businessDate(w.startsAt));
    const lastDay = businessDate(new Date(Date.parse(w.endsAt) - 1).toISOString());
    // An event that runs past midnight still belongs to its own day, plus the hours after midnight.
    const [, firstEnd] = dayBounds(businessDate(w.startsAt));
    return { startsAt, endsAt: lastDay === businessDate(w.startsAt) ? firstEnd : new Date(Math.max(Date.parse(firstEnd), Date.parse(w.endsAt))).toISOString() };
  }
  return {
    startsAt: new Date(Date.parse(w.startsAt) - (rules.policy.setup_minutes ?? 0) * 60_000).toISOString(),
    endsAt: new Date(Date.parse(w.endsAt) + (rules.policy.teardown_minutes ?? 0) * 60_000).toISOString(),
  };
}

async function load(tx: Queryable, from: string, to: string, ignoreBooking?: string) {
  const range = 'tstzrange($1::timestamptz, $2::timestamptz)';
  const trucks = await tx.query<{ id: string; name: string; code: string }>('select id, name, code from app.trucks where is_active order by code');
  const blocks = await tx.query<Span & { scope: string }>(
    `select scope, truck_id, lower(period) as "from", upper(period) as "to" from app.availability_blocks where scope in ('business','truck') and period && ${range}`, [from, to]);
  const busy = await tx.query<Span & { booking_id: string | null }>(
    `select truck_id, booking_id, lower(period) as "from", upper(period) as "to" from app.resource_allocations
      where resource_type = 'truck' and status <> 'released' and period && ${range} and ($3::uuid is null or booking_id <> $3::uuid)
     union all
     select truck_id, booking_id, lower(period), upper(period) from app.reservation_holds
      where status = 'active' and expires_at > now() and period && ${range} and ($3::uuid is null or booking_id is distinct from $3::uuid)`, [from, to, ignoreBooking ?? null]);
  return { trucks, blocks, busy };
}

function dateGate(date: string, rules: Rules): DayState | null {
  const { policy, settings } = rules, now = today();
  if (date < now) return 'past';
  if (settings.operating_status === 'paused' || settings.operating_status === 'closed') {
    if (!settings.status_resumes_on || date < settings.status_resumes_on) return 'closed';
  }
  const ahead = daysBetween(now, date);
  if (policy.min_notice_days !== null && ahead < policy.min_notice_days) return 'too_soon';
  if (policy.max_advance_days !== null && ahead > policy.max_advance_days) return 'too_far';
  return null;
}

export async function availability(tx: Queryable, from: string, to: string, rules?: Rules): Promise<Day[]> {
  const r = rules ?? await loadRules(tx);
  const n = daysBetween(from, to);
  if (n < 0 || n > 100) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'to', issue: 'choose up to 100 days' }]);
  const data = await load(tx, dayBounds(from)[0], dayBounds(to)[1]);
  return Array.from({ length: n + 1 }, (_, i) => {
    const date = addDays(from, i), [a, b] = dayBounds(date);
    const blocked = new Set(data.blocks.filter((x) => x.scope === 'truck' && overlaps(x, a, b)).map((x) => x.truck_id));
    const used = data.busy.filter((x) => overlaps(x, a, b) && businessDate(x.from) === date).length;
    const unavailable = new Set([...blocked, ...data.busy.filter((x) => overlaps(x, a, b)).map((x) => x.truck_id)]);
    const free = data.trucks.filter((t) => !unavailable.has(t.id)).length;
    const unassigned = data.busy.filter((x) => overlaps(x, a, b) && x.truck_id === null).length;
    const max = Math.min(r.settings.max_events_per_day, data.trucks.filter((t) => !blocked.has(t.id)).length);
    const closed = data.blocks.some((x) => x.scope === 'business' && overlaps(x, a, b));
    const left = Math.min(max - used, r.policy.one_event_per_truck_day ? free - unassigned : max - used);
    const state = dateGate(date, r) ?? (closed || max === 0 ? 'closed' : left <= 0 ? 'full' : left === 1 && max > 1 ? 'limited' : 'open');
    return { date, state, capacity: max, used };
  });
}

/** Serialize changes to one date until the transaction ends. */
export async function lockDate(tx: Queryable, date: string): Promise<void> {
  await tx.query(`select pg_advisory_xact_lock(hashtext('tct-date-' || $1))`, [date]);
}

export interface Placement { truckId: string | null; period: Window; problem: 'closed' | 'full' | 'truck_busy' | 'past' | null }

/** Find a truck for an event (call after lockDate when writing). */
export async function placeEvent(tx: Queryable, w: Window, opts: { ignoreBooking?: string; truckId?: string; rules?: Rules; team?: boolean } = {}): Promise<Placement> {
  const rules = opts.rules ?? await loadRules(tx);
  const period = occupied(w, rules), date = businessDate(w.startsAt);
  const none = (problem: Placement['problem']): Placement => ({ truckId: null, period, problem });
  const gate = dateGate(date, rules);
  if (gate === 'past' && !opts.team) return none('past');
  if (gate && gate !== 'past' && !opts.team) return none('closed');          // the team may book outside the website's limits
  const [a, b] = dayBounds(date);
  const from = new Date(Math.min(Date.parse(a), Date.parse(period.startsAt))).toISOString(), to = new Date(Math.max(Date.parse(b), Date.parse(period.endsAt))).toISOString();
  const data = await load(tx, from, to, opts.ignoreBooking);
  if (data.blocks.some((x) => x.scope === 'business' && overlaps(x, w.startsAt, w.endsAt))) return none('closed');
  if (data.busy.filter((x) => businessDate(x.from) === date || overlaps(x, w.startsAt, w.endsAt)).length >= rules.settings.max_events_per_day) return none('full');
  const isFree = (id: string) => !data.busy.some((x) => x.truck_id === id && overlaps(x, period.startsAt, period.endsAt))
    && !data.blocks.some((x) => x.truck_id === id && overlaps(x, rules.policy.one_event_per_truck_day ? w.startsAt : period.startsAt, rules.policy.one_event_per_truck_day ? w.endsAt : period.endsAt));
  if (opts.truckId) return isFree(opts.truckId) && data.trucks.some((t) => t.id === opts.truckId) ? { truckId: opts.truckId, period, problem: null } : none('truck_busy');
  const truck = data.trucks.find((t) => isFree(t.id));
  return truck ? { truckId: truck.id, period, problem: null } : none('full');
}

export const PLACEMENT_ERRORS: Record<NonNullable<Placement['problem']>, [string, string]> = {
  past: ['That date has already passed.', 'date_past'],
  closed: ['TC Tacos is not taking events on that date.', 'date_closed'],
  full: ['That date is fully booked.', 'date_full'],
  truck_busy: ['That truck is already booked or blocked at that time.', 'truck_unavailable'],
};
export function assertPlaced(p: Placement): asserts p is Placement & { truckId: string } {
  if (p.problem) throw new ApiError('CONFLICT', PLACEMENT_ERRORS[p.problem][0], undefined, PLACEMENT_ERRORS[p.problem][1]);
}

/** Holds whose time ran out stop blocking the date. Safe to run any time. */
export async function expireHolds(tx: Queryable): Promise<number> {
  const rows = await tx.query(`update app.reservation_holds set status = 'expired' where status = 'active' and expires_at <= now() returning id`);
  return rows.length;
}

/** Event window from a date, start time and length. */
export function eventWindow(date: string, time: string, minutes: number): Window {
  const startsAt = localInstant(date, time);
  return { startsAt, endsAt: new Date(Date.parse(startsAt) + minutes * 60_000).toISOString() };
}
