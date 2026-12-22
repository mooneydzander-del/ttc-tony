/**
 * Records Tony configures in the Manager: booking rules, price rules,
 * promotions, agreement text, message wording, trucks, staff, days off.
 * Every write runs as the signed-in user under Row Level Security.
 */
import type { Db, Queryable } from '../db/client.ts';
import { ApiError, type FieldIssue } from '../api/errors.ts';
import { parse, v, type Validator } from '../api/validate.ts';
import { withPrincipal, type Principal } from '../auth/authz.ts';
import { TEMPLATES, type TemplateKey } from '../messaging/templates.ts';
import { conflict, gone } from './bookings.ts';
import { dayBounds, localInstant } from './time.ts';

type Cols = Record<string, unknown>;
type Fields = Record<string, [column: string, check: Validator<unknown>, required?: boolean]>;
const text = (max: number) => v.string({ min: 1, max });
const maybe = (max: number) => v.nullable(v.string({ max }));
const num = (min: number, max: number) => v.nullable(v.integer({ min, max }));
const bad = (...issues: FieldIssue[]) => new ApiError('VALIDATION_ERROR', 'Some details need fixing.', issues);

const TYPES = {
  pricing_rule: {
    table: 'pricing_rules', order: 'rule_type, priority', remove: true, fields: {
      name: ['name', text(120), true], labelEn: ['label_en', text(120), true], labelEs: ['label_es', text(120), true],
      ruleType: ['rule_type', v.oneOf(['package_base', 'guest_count', 'travel', 'date', 'day_of_week', 'discount', 'fee', 'tax']), true],
      packageId: ['package_id', v.nullable(v.uuid())], amountCents: ['amount_cents', num(0, 10_000_000)], percentBps: ['percent_bps', num(0, 10_000)],
      minGuests: ['min_guests', num(0, 5000)], maxGuests: ['max_guests', num(0, 5000)], validFrom: ['valid_from', v.nullable(v.date())], validTo: ['valid_to', v.nullable(v.date())],
      conditions: ['conditions', v.object({ days: v.optional(v.array(v.integer({ min: 0, max: 6 }), { max: 7 })), cities: v.optional(v.array(text(60), { max: 20 })), per_guest_over: v.optional(v.integer({ min: 0, max: 5000 })) })],
      priority: ['priority', v.integer({ min: 0, max: 1000 })], isActive: ['is_active', v.boolean()],
    },
  },
  promotion: {
    table: 'promotions', order: 'created_at desc', remove: true, fields: {
      code: ['code', v.string({ min: 3, max: 20, pattern: /^[A-Z0-9]+$/ }), true], nameEn: ['name_en', text(120), true], nameEs: ['name_es', text(120), true],
      amountCents: ['amount_cents', num(1, 10_000_000)], percentBps: ['percent_bps', num(1, 10_000)], packageId: ['package_id', v.nullable(v.uuid())], minSubtotalCents: ['min_subtotal_cents', num(0, 10_000_000)],
      startsOn: ['starts_on', v.nullable(v.date())], endsOn: ['ends_on', v.nullable(v.date())], maxRedemptions: ['max_redemptions', num(1, 100_000)], isActive: ['is_active', v.boolean()],
    },
  },
  contract_template: {
    table: 'contract_templates', order: 'created_at desc', remove: true, fields: {
      name: ['name', text(120), true], titleEn: ['title_en', text(160), true], titleEs: ['title_es', text(160), true], bodyEn: ['body_en', text(40_000), true], bodyEs: ['body_es', text(40_000), true],
    },
  },
  message_template: {
    table: 'message_templates', order: 'key', remove: true, fields: {
      key: ['key', v.oneOf(Object.keys(TEMPLATES) as TemplateKey[]), true], subjectEn: ['subject_en', text(200), true], subjectEs: ['subject_es', text(200), true], bodyEn: ['body_en', text(5000), true], bodyEs: ['body_es', text(5000), true], isEnabled: ['is_enabled', v.boolean()],
    },
  },
  truck: { table: 'trucks', order: 'code', remove: false, fields: { code: ['code', v.string({ min: 1, max: 40, pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/ }), true], name: ['name', text(80), true], notes: ['notes', maybe(1000)], isActive: ['is_active', v.boolean()] } },
  staff: { table: 'staff_members', order: 'full_name', remove: false, fields: { fullName: ['full_name', text(120), true], phone: ['phone', v.nullable(v.phone())], jobTitle: ['job_title', maybe(80)], isActive: ['is_active', v.boolean()] } },
} as const satisfies Record<string, { table: string; order: string; remove: boolean; fields: Fields }>;
export type RecordType = keyof typeof TYPES;
export const RECORD_TYPES = Object.keys(TYPES) as RecordType[];

function columns(type: RecordType, input: unknown, creating: boolean): Cols {
  const fields: Fields = TYPES[type].fields;
  const shape: Record<string, Validator<unknown>> = {};
  for (const [k, [, check, required]] of Object.entries(fields)) if (creating || !['code', 'key'].includes(k) || type === 'promotion') shape[k] = creating && required ? check : v.optional(check);
  const values = parse(v.object(shape), input) as Cols;
  if (!Object.keys(values).length) throw bad({ field: '(body)', issue: 'has nothing to change' });
  return Object.fromEntries(Object.entries(values).map(([k, x]) => [fields[k][0], x === '' ? null : x]));
}
const param = (x: unknown) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x);

/** Rules across fields, explained in plain words before the database refuses them. */
function checkWhole(type: RecordType, row: Cols): void {
  if ((type === 'pricing_rule' || type === 'promotion') && (row.amount_cents == null) === (row.percent_bps == null)) throw bad({ field: 'amountCents', issue: 'enter either an amount or a percentage' });
  for (const [a, b, f] of [['valid_from', 'valid_to', 'validTo'], ['starts_on', 'ends_on', 'endsOn']]) if (row[a] && row[b] && String(row[a]) > String(row[b])) throw bad({ field: f, issue: 'must be after the start' });
  if (row.min_guests != null && row.max_guests != null && Number(row.min_guests) > Number(row.max_guests)) throw bad({ field: 'maxGuests', issue: 'must be higher than the minimum' });
}

export function listRecords(db: Db, p: Principal, type: RecordType, requestId?: string): Promise<Cols[]> {
  return withPrincipal(db, p, (tx) => tx.query<Cols>(`select * from app.${TYPES[type].table} order by ${TYPES[type].order} limit 200`), requestId);
}
export function saveRecord(db: Db, p: Principal, type: RecordType, id: string | null, input: unknown, requestId: string): Promise<Cols> {
  return withPrincipal(db, p, async (tx) => {
    const t = TYPES[type], cols = columns(type, input, id === null);
    if (id === null) {
      checkWhole(type, cols);
      const keys = Object.keys(cols);
      return (await tx.query<Cols>(`insert into app.${t.table} (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning *`, keys.map((k) => param(cols[k]))))[0];
    }
    const [row] = await tx.query<Cols>(`select * from app.${t.table} where id = $1 for update`, [id]);
    if (!row) throw gone();
    if (type === 'contract_template' && row.status !== 'draft') throw conflict('An approved agreement cannot be edited. Make a new version.', 'template_approved');
    checkWhole(type, { ...row, ...cols });
    const keys = Object.keys(cols);
    return (await tx.query<Cols>(`update app.${t.table} set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1 returning *`, [id, ...keys.map((k) => param(cols[k]))]))[0];
  }, requestId);
}
export function removeRecord(db: Db, p: Principal, type: RecordType, id: string, requestId: string): Promise<void> {
  return withPrincipal(db, p, async (tx) => {
    if (!TYPES[type].remove) throw conflict('Turn it off instead, so past events keep their history.', 'not_removable');
    if (type === 'contract_template') {
      const [t] = await tx.query<{ status: string }>('select status from app.contract_templates where id = $1', [id]);
      if (t?.status === 'approved') throw conflict('This agreement is in use.', 'template_approved');
    }
    if (!(await tx.query(`delete from app.${TYPES[type].table} where id = $1 returning id`, [id])).length) throw gone();
  }, requestId);
}

/** Put one agreement into use. The previous one is kept for the bookings that signed it. */
export function approveAgreement(db: Db, p: Principal, id: string, requestId: string): Promise<void> {
  return withPrincipal(db, p, async (tx) => {
    const [t] = await tx.query<{ status: string }>('select status from app.contract_templates where id = $1 for update', [id]);
    if (!t) throw gone();
    if (t.status === 'approved') return;
    await tx.query(`update app.contract_templates set status = 'retired' where status = 'approved'`);
    await tx.query(`update app.contract_templates set status = 'approved', approved_at = now(), approved_by = $2, version = (select coalesce(max(version), 0) + 1 from app.contract_templates where status = 'retired') where id = $1`, [id, p.userId]);
  }, requestId);
}

// ------------------------------------------------------------ booking rules
const POLICY: Fields = {
  requestsEnabled: ['requests_enabled', v.boolean()], instantBooking: ['instant_booking', v.boolean()], oneEventPerTruckDay: ['one_event_per_truck_day', v.boolean()], defaultEventMinutes: ['default_event_minutes', num(30, 1440)], setupMinutes: ['setup_minutes', num(0, 720)], teardownMinutes: ['teardown_minutes', num(0, 720)],
  minNoticeDays: ['min_notice_days', num(0, 365)], maxAdvanceDays: ['max_advance_days', num(1, 1095)], minGuests: ['min_guests', num(1, 5000)], maxGuests: ['max_guests', num(1, 5000)], quoteValidDays: ['quote_valid_days', num(1, 365)],
  balanceDueDays: ['balance_due_days', num(0, 365)], depositRefundDays: ['deposit_refund_days', num(0, 365)], requireAgreement: ['require_agreement', v.boolean()], reminderDays: ['reminder_days', v.array(v.integer({ min: 0, max: 60 }), { max: 5 })], followupDays: ['followup_days', num(1, 60)],
  cancellationPolicyEn: ['cancellation_policy_en', maybe(4000)], cancellationPolicyEs: ['cancellation_policy_es', maybe(4000)],
};
const CAPACITY: Fields = { maxEventsPerDay: ['max_events_per_day', v.integer({ min: 0, max: 50 })], holdMinutes: ['hold_duration_minutes', num(5, 10_080)], defaultLanguage: ['default_language', v.oneOf(['en', 'es'])] };

export async function readPolicy(tx: Queryable): Promise<{ policy: Cols; capacity: Cols }> {
  const [policy] = await tx.query<Cols>('select * from app.booking_policy where id');
  const [s] = await tx.query<Cols>('select * from app.business_settings where id');
  const out = (f: Fields, row: Cols) => Object.fromEntries(Object.entries(f).map(([k, [c]]) => [k, row[c]]));
  return { policy: out(POLICY, policy), capacity: out(CAPACITY, s) };
}
export function changePolicy(db: Db, p: Principal, input: unknown, requestId: string): Promise<{ policy: Cols; capacity: Cols }> {
  const all = { ...POLICY, ...CAPACITY };
  const values = parse(v.object(Object.fromEntries(Object.entries(all).map(([k, [, c]]) => [k, v.optional(c)]))), input) as Cols;
  return withPrincipal(db, p, async (tx) => {
    const now = await readPolicy(tx), next = { ...now.policy, ...now.capacity, ...values };
    for (const [low, high] of [['minGuests', 'maxGuests'], ['minNoticeDays', 'maxAdvanceDays']]) {
      if (next[low] != null && next[high] != null && Number(next[low]) > Number(next[high])) throw bad({ field: high, issue: 'must be higher than the minimum' });
    }
    for (const [fields, table] of [[POLICY, 'booking_policy'], [CAPACITY, 'business_settings']] as const) {
      const keys = Object.keys(values).filter((k) => k in fields);
      if (keys.length) await tx.query(`update app.${table} set ${keys.map((k, i) => `${fields[k][0]} = $${i + 1}`).join(', ')} where id`, keys.map((k) => (values[k] === '' ? null : values[k])));
    }
    return readPolicy(tx);
  }, requestId);
}

// ------------------------------------------------------------ closures, truck maintenance, days off
const blockInput = v.object({
  scope: v.oneOf(['business', 'truck', 'staff']), targetId: v.optional(v.nullable(v.uuid())), kind: v.oneOf(['closed', 'blackout', 'maintenance', 'time_off', 'other']),
  from: v.date(), to: v.date(), startTime: v.optional(v.nullable(v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ }))), endTime: v.optional(v.nullable(v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ }))), reason: v.optional(v.nullable(v.string({ max: 300 }))),
});
/** Whole days unless times are given. Returns events already booked in that time, so Tony can act on them. */
export function addBlock(db: Db, p: Principal, raw: unknown, requestId: string): Promise<{ id: string; affected: Cols[] }> {
  const i = parse(blockInput, raw);
  const from = i.startTime ? localInstant(i.from, i.startTime) : dayBounds(i.from)[0], to = i.endTime ? localInstant(i.to, i.endTime) : dayBounds(i.to)[1];
  if (Date.parse(to) <= Date.parse(from)) throw bad({ field: 'to', issue: 'must be after the start' });
  if ((i.scope === 'business') !== !i.targetId) throw bad({ field: 'targetId', issue: 'choose who or what is unavailable' });
  return withPrincipal(db, p, async (tx) => {
    const [b] = await tx.query<{ id: string }>(
      `insert into app.availability_blocks (scope, truck_id, staff_id, kind, period, reason, created_by) values ($1, $2, $3, $4, tstzrange($5::timestamptz, $6::timestamptz), $7, $8) returning id`,
      [i.scope, i.scope === 'truck' ? i.targetId : null, i.scope === 'staff' ? i.targetId : null, i.kind, from, to, i.reason || null, p.userId]);
    const affected = await tx.query<Cols>(
      `select distinct b.id, b.booking_no as "no", b.event_date as "eventDate", c.full_name as customer from app.bookings b join app.customers c on c.id = b.customer_id
         left join app.resource_allocations a on a.booking_id = b.id and a.status <> 'released'
        where b.status in ('pending_review','confirmed') and tstzrange(b.event_starts_at, b.event_ends_at) && tstzrange($1::timestamptz, $2::timestamptz)
          and ($3 = 'business' or a.truck_id = $4::uuid or a.staff_id = $4::uuid) order by 3`, [from, to, i.scope, i.targetId ?? null]);
    return { id: b.id, affected };
  }, requestId);
}
export function removeBlock(db: Db, p: Principal, id: string, requestId: string): Promise<void> {
  return withPrincipal(db, p, async (tx) => { if (!(await tx.query('delete from app.availability_blocks where id = $1 returning id', [id])).length) throw gone(); }, requestId);
}
