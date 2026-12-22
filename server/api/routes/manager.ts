/** TC Tacos Manager (owner + administrator), staff schedule and agency earnings. */
import { apiHandler, type ApiContext, type ApiResult } from '../handler.ts';
import { parse, v } from '../validate.ts';
import type { Db, Queryable } from '../../db/client.ts';
import type { Row } from '../../db/tables.ts';
import { withPrincipal, type Permission, type Principal } from '../../auth/authz.ts';
import { availability } from '../../domain/availability.ts';
import { BOOKING_ACTIONS, changeBooking, conflict, gone, paidCents } from '../../domain/bookings.ts';
import { changePayout, PAYOUT_METHODS, recordPayout, statement } from '../../domain/commission.ts';
import { recordPayment, refundPayment } from '../../domain/payments.ts';
import { changeRequest, saveQuote, sendQuote, suggestQuote, writeMessage } from '../../domain/quotes.ts';
import { addBlock, approveAgreement, changePolicy, listRecords, readPolicy, RECORD_TYPES, removeBlock, removeRecord, saveRecord, type RecordType } from '../../domain/records.ts';
import { automationStatus, businessReport } from '../../domain/reports.ts';
import { createPortalLink, enterRequest } from '../../domain/requests.ts';
import { addDays, today } from '../../domain/time.ts';
import { describe, REQUIREMENTS } from '../../integrations/registry.ts';
import { lastTest, statusOf, testConnection, TESTABLE, walletStatus } from '../../integrations/check.ts';
import { isPushEndpoint } from '../../integrations/push.ts';
import { processNow } from '../../messaging/jobs.ts';
import { preferences, wants, type Channel } from '../../messaging/queue.ts';
import { TEMPLATES, TOPICS } from '../../messaging/templates.ts';
import { savePreference } from './portal.ts';
import { query } from './public.ts';

interface Call { db: Db; p: Principal; q: Record<string, string>; ctx: ApiContext; read: <T>(fn: (tx: Queryable) => Promise<T>) => Promise<T> }
type Verb = (c: Call) => Promise<unknown>;
/** One endpoint: a function per method. Writes run follow-up messages before answering. */
function endpoint(verbs: Partial<Record<'GET' | 'POST' | 'PATCH' | 'DELETE', Verb>>, permission: Permission = 'operations.manage', bodyLimit?: number) {
  return apiHandler(Object.keys(verbs) as 'GET'[], async (ctx): Promise<ApiResult> => {
    const db = await ctx.db(), p = ctx.principal!, method = ctx.req.method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
    const body = await verbs[method]!({ db, p, ctx, q: query(ctx.req.url), read: (fn) => withPrincipal(db, p, fn, ctx.requestId) });
    if (method !== 'GET') await processNow(db);
    return { status: method === 'POST' ? 201 : 200, body: body ?? { ok: true } };
  }, { permission, bodyLimit });
}
const id = (q: Record<string, string>) => parse(v.object({ id: v.uuid() }), { id: q.id }).id;

const EVENT = `b.id, b.booking_no as "no", b.status, b.event_type as "eventType", b.event_date as "eventDate", b.event_starts_at as "startsAt", b.event_ends_at as "endsAt", b.guest_count as guests,
  b.venue_name as "venueName", b.venue_address as address, b.venue_city as city, b.total_cents as "totalCents", b.deposit_cents as "depositCents", b.attention, b.balance_due_on as "balanceDueOn", b.customer_id as "customerId", c.full_name as customer,
  coalesce((select sum(case when p.kind = 'refund' then -p.amount_cents else p.amount_cents end) from app.payments p where p.booking_id = b.id and (p.status = 'succeeded' or (p.status = 'refunded' and p.kind <> 'refund'))), 0)::int as "paidCents",
  (select json_build_object('id', t.id, 'name', t.name) from app.resource_allocations a join app.trucks t on t.id = a.truck_id where a.booking_id = b.id and a.status <> 'released' limit 1) as truck,
  coalesce((select json_agg(json_build_object('id', s.id, 'name', s.full_name) order by s.full_name) from app.resource_allocations a join app.staff_members s on s.id = a.staff_id where a.booking_id = b.id and a.status <> 'released'), '[]'::json) as crew`;
const FROM = 'from app.bookings b join app.customers c on c.id = b.customer_id';
const REQUEST = `r.id, r.request_no as "no", r.status, r.source, r.event_type as "eventType", r.event_date as "eventDate", r.start_time as "startTime", r.duration_minutes as "durationMinutes", r.guest_count as guests, r.venue_city as city, r.created_at as "createdAt",
  r.customer_id as "customerId", c.full_name as customer, (select name_en from app.packages k where k.id = r.package_id) as package`;

export const home = endpoint({
  GET: ({ read, ctx }) => read(async (tx) => ({
    today: today(), environment: ctx.environment,
    requests: await tx.query(`select ${REQUEST} from app.customer_requests r join app.customers c on c.id = r.customer_id where r.status in ('received','in_review') order by r.created_at limit 6`),
    attention: await tx.query(`select ${EVENT} ${FROM} where b.attention is not null order by b.event_date limit 10`),
    awaiting: await tx.query(`select ${EVENT} ${FROM} where b.status = 'pending_review' and b.attention is null order by b.event_date limit 10`),
    upcoming: await tx.query(`select ${EVENT} ${FROM} where b.status = 'confirmed' and b.event_date >= $1 order by b.event_starts_at limit 6`, [today()]),
    counts: (await tx.query(`select (select count(*)::int from app.customer_requests where status in ('received','in_review')) as requests, (select count(*)::int from app.messages where direction = 'inbound' and read_at is null) as messages,
        (select count(*)::int from app.bookings where status = 'confirmed' and event_date between $1 and $2) as week, (select count(*)::int from app.bookings where attention is not null) as attention,
        (select count(*)::int from app.notifications where user_id = app.claim_user_id() and channel = 'in_app' and status <> 'read') as notifications`, [today(), addDays(today(), 7)]))[0],
    website: (await tx.query(`select operating_status as status, status_message_en as "messageEn", status_message_es as "messageEs", status_resumes_on as "resumesOn", (select requests_enabled from app.booking_policy) as "requestsEnabled" from app.business_settings`))[0],
  })),
});

export const calendar = endpoint({
  GET: ({ read, q }) => {
    const { from, to } = parse(v.object({ from: v.date(), to: v.date() }), { from: q.from, to: q.to });
    return read(async (tx) => ({
      today: today(), days: await availability(tx, from, to),
      events: await tx.query(`select ${EVENT} ${FROM} where b.event_date between $1 and $2 and b.status <> 'cancelled' order by b.event_starts_at`, [from, to]),
      blocks: await tx.query(`select k.id, k.scope, k.kind, k.reason, lower(k.period) as "from", upper(k.period) as "to", coalesce(t.name, s.full_name) as target, coalesce(k.truck_id, k.staff_id) as "targetId"
          from app.availability_blocks k left join app.trucks t on t.id = k.truck_id left join app.staff_members s on s.id = k.staff_id
         where k.period && tstzrange(($1::date)::timestamp at time zone 'America/Los_Angeles', ($2::date + 1)::timestamp at time zone 'America/Los_Angeles') order by lower(k.period)`, [from, to]),
      holds: await tx.query(`select h.event_date as "eventDate", h.expires_at as "expiresAt", h.booking_id as "bookingId", c.full_name as customer from app.reservation_holds h left join app.customers c on c.id = h.customer_id where h.status = 'active' and h.expires_at > now() and h.event_date between $1 and $2`, [from, to]),
    }));
  },
});

const QUOTE = `q.id, q.quote_no as "no", q.status, q.total_cents as "totalCents", q.subtotal_cents as "subtotalCents", q.discount_cents as "discountCents", q.fee_cents as "feeCents", q.tax_cents as "taxCents", q.deposit_cents as "depositCents", q.valid_until as "validUntil", q.sent_at as "sentAt",
  q.decline_reason as "declineReason", q.message_to_customer as message, q.notes, q.balance_due_on as "balanceDueOn", q.event_date as "eventDate", q.event_starts_at as "startsAt", q.event_ends_at as "endsAt", q.guest_count as guests, q.venue_name as "venueName", q.venue_address as address, q.venue_city as city,
  coalesce((select json_agg(json_build_object('kind', l.kind, 'description', l.description, 'quantity', l.quantity, 'unitPriceCents', l.unit_price_cents) order by l.sort_order) from app.quote_lines l where l.quote_id = q.id), '[]'::json) as lines`;
const CUSTOMER = `id, full_name as "fullName", email, phone, preferred_language as language, notes`;

export const requests = endpoint({
  GET: ({ read, q }) => read(async (tx) => {
    if (!q.id) {
      const closed = q.status === 'closed';
      return { requests: await tx.query(`select ${REQUEST} from app.customer_requests r join app.customers c on c.id = r.customer_id where r.status = any($1::text[]) order by r.created_at desc limit 200`, [closed ? ['booked', 'closed'] : ['received', 'in_review', 'quoted']]) };
    }
    const [r] = await tx.query<Row<'customer_requests'>>('select * from app.customer_requests where id = $1', [id(q)]);
    if (!r) throw gone();
    const [head] = await tx.query(`select ${REQUEST}, r.venue_name as "venueName", r.venue_address as address, r.message, r.dietary_notes as dietary, r.promo_code as "promoCode", r.selections, r.estimate, r.attribution, r.manager_notes as "managerNotes", r.close_reason as "closeReason", r.language from app.customer_requests r join app.customers c on c.id = r.customer_id where r.id = $1`, [r.id]);
    return {
      request: head, customer: (await tx.query(`select ${CUSTOMER} from app.customers where id = $1`, [r.customer_id]))[0], quotes: await tx.query(`select ${QUOTE} from app.quotes q where q.request_id = $1 order by q.created_at desc`, [r.id]),
      suggestion: await suggestQuote(tx, r), day: r.event_date && r.event_date >= today() ? (await availability(tx, r.event_date, r.event_date))[0] : null,
      booking: (await tx.query(`select id, booking_no as "no", status from app.bookings where request_id = $1 order by created_at desc limit 1`, [r.id]))[0] ?? null,
    };
  }),
  POST: async ({ db, p, ctx }) => enterRequest(db, p, await ctx.json(), ctx.requestId),
  PATCH: async ({ db, p, ctx }) => changeRequest(db, p, await ctx.json(), ctx.requestId),
});

export const quotes = endpoint({
  POST: async ({ db, p, ctx }) => saveQuote(db, p, await ctx.json(), ctx.requestId),
  PATCH: async ({ db, p, ctx }) => sendQuote(db, p, parse(v.object({ id: v.uuid(), action: v.oneOf(['send']) }), await ctx.json()).id, ctx.requestId),
});

const FILTERS: Record<string, string> = {
  upcoming: `b.status in ('pending_review','confirmed') and b.event_date >= $1 order by b.event_starts_at`, past: `(b.status = 'completed' or (b.status <> 'cancelled' and b.event_date < $1)) order by b.event_starts_at desc`,
  cancelled: `b.status = 'cancelled' and $1::date is not null order by b.cancelled_at desc`,
};
export const bookings = endpoint({
  GET: ({ read, q }) => read(async (tx) => {
    if (!q.id) return { bookings: await tx.query(`select ${EVENT} ${FROM} where ${FILTERS[q.filter] && Object.hasOwn(FILTERS, q.filter) ? FILTERS[q.filter] : FILTERS.upcoming} limit 200`, [today()]) };
    const [b] = await tx.query<{ customerId: string; requestId: string | null }>(`select ${EVENT}, b.request_id as "requestId", b.notes, b.crew_notes as "crewNotes", b.confirmed_at as "confirmedAt", b.cancel_reason as "cancelReason", (select name_en from app.packages k where k.id = b.package_id) as package ${FROM} where b.id = $1`, [id(q)]);
    if (!b) throw gone();
    return {
      booking: b, paidCents: await paidCents(tx, q.id), customer: (await tx.query(`select ${CUSTOMER} from app.customers where id = $1`, [b.customerId]))[0],
      payments: await tx.query(`select p.id, p.kind, p.status, p.amount_cents as "amountCents", p.provider, p.method, p.note, p.paid_at as "paidAt", p.created_at as "createdAt", p.refund_of as "refundOf", p.failure_reason as "failureReason",
          coalesce((select sum(r.amount_cents) from app.payments r where r.refund_of = p.id and r.status in ('pending','succeeded')), 0)::int as "refundedCents" from app.payments p where p.booking_id = $1 order by p.created_at`, [q.id]),
      contracts: await tx.query(`select id, status, title, body, signed_at as "signedAt", signer_name as "signerName" from app.contracts where booking_id = $1 order by version desc`, [q.id]),
      quote: (await tx.query(`select ${QUOTE} from app.quotes q where q.id = (select quote_id from app.bookings where id = $1)`, [q.id]))[0] ?? null,
      hold: (await tx.query(`select expires_at as "expiresAt" from app.reservation_holds where booking_id = $1 and status = 'active' and expires_at > now()`, [q.id]))[0] ?? null,
      calendarSync: (await tx.query('select status, error, synced_at as "syncedAt" from app.calendar_syncs where booking_id = $1', [q.id]))[0] ?? null,
      trucks: await tx.query('select id, name from app.trucks where is_active order by code'), staff: await tx.query(`select id, full_name as name from app.staff_members where is_active order by full_name`),
    };
  }),
  PATCH: async ({ db, p, ctx }) => {
    const body = (await ctx.json() ?? {}) as Record<string, unknown>, { id: bookingId, action, ...rest } = body;
    const i = parse(v.object({ id: v.uuid(), action: v.oneOf(BOOKING_ACTIONS) }), { id: bookingId, action });
    return changeBooking(db, p, i.id, i.action, rest, ctx.requestId);
  },
});

export const payments = endpoint({
  GET: ({ read }) => read(async (tx) => ({
    payments: await tx.query(`select p.id, p.kind, p.status, p.amount_cents as "amountCents", p.provider, p.method, p.paid_at as "paidAt", p.created_at as "createdAt", p.booking_id as "bookingId", b.booking_no as "bookingNo", c.full_name as customer, b.event_date as "eventDate"
        from app.payments p join app.bookings b on b.id = p.booking_id join app.customers c on c.id = b.customer_id where p.status <> 'cancelled' order by coalesce(p.paid_at, p.created_at) desc limit 200`),
    owed: await tx.query(`select * from (select ${EVENT} ${FROM} where b.status = 'confirmed') x where "totalCents" > "paidCents" order by coalesce("balanceDueOn", "eventDate")`),
  })),
  POST: async ({ db, p, ctx }) => {
    const { action, ...rest } = (await ctx.json() ?? {}) as Record<string, unknown>;
    return parse(v.oneOf(['record', 'refund']), action) === 'record' ? recordPayment(db, p, rest, ctx.requestId) : refundPayment(db, p, rest, ctx.requestId);
  },
});

export const messages = endpoint({
  GET: ({ read, q }) => read(async (tx) => {
    if (!q.customerId) return { conversations: await tx.query(`select distinct on (m.customer_id) m.customer_id as "customerId", c.full_name as customer, left(m.body, 140) as body, m.direction, m.occurred_at as at,
        (select count(*)::int from app.messages u where u.customer_id = m.customer_id and u.direction = 'inbound' and u.read_at is null) as unread from app.messages m join app.customers c on c.id = m.customer_id order by m.customer_id, m.occurred_at desc`) };
    const customerId = parse(v.object({ customerId: v.uuid() }), { customerId: q.customerId }).customerId;
    const [customer] = await tx.query(`select ${CUSTOMER} from app.customers where id = $1`, [customerId]);
    if (!customer) throw gone();
    await tx.query(`update app.messages set read_at = now() where customer_id = $1 and direction = 'inbound' and read_at is null`, [customerId]);
    return { customer, messages: await tx.query(`select id, channel, direction, body, occurred_at as at, read_at as "readAt" from app.messages where customer_id = $1 order by occurred_at limit 500`, [customerId]),
      bookings: await tx.query(`select id, booking_no as "no", event_date as "eventDate", status from app.bookings where customer_id = $1 order by event_date desc limit 10`, [customerId]),
      requests: await tx.query(`select id, request_no as "no", event_date as "eventDate", status from app.customer_requests where customer_id = $1 order by created_at desc limit 10`, [customerId]) };
  }),
  POST: async ({ db, p, ctx }) => writeMessage(db, p, await ctx.json(), ctx.requestId),
});

/** A private link Tony can send himself while email is not connected. */
export const customerLink = endpoint({
  POST: async ({ db, p, ctx }) => {
    const { customerId } = parse(v.object({ customerId: v.uuid() }), await ctx.json());
    return withPrincipal(db, p, async (tx) => {
      if (!(await tx.query('select 1 from app.customers where id = $1', [customerId])).length) throw gone();
      await tx.query('reset role');
      const link = await createPortalLink(tx, customerId, p.userId);
      await tx.query(`insert into app.auth_events (event, user_id, request_id) values ('portal_link_created', $1, $2)`, [p.userId, ctx.requestId]);
      return { link };
    }, ctx.requestId);
  },
});

export const resources = endpoint({
  GET: ({ read }) => read(async (tx) => ({
    trucks: await tx.query(`select id, code, name, notes, is_active as "isActive" from app.trucks order by code`),
    staff: await tx.query(`select s.id, s.full_name as "fullName", s.phone, s.job_title as "jobTitle", s.is_active as "isActive", u.email from app.staff_members s left join app.users u on u.id = s.user_id order by s.full_name`),
    blocks: await tx.query(`select k.id, k.scope, k.kind, k.reason, lower(k.period) as "from", upper(k.period) as "to", coalesce(t.name, s.full_name) as target from app.availability_blocks k left join app.trucks t on t.id = k.truck_id left join app.staff_members s on s.id = k.staff_id where upper(k.period) > now() order by lower(k.period) limit 200`),
  })),
  POST: async ({ db, p, ctx }) => addBlock(db, p, await ctx.json(), ctx.requestId),
  DELETE: ({ db, p, ctx, q }) => removeBlock(db, p, id(q), ctx.requestId),
});

export const policy = endpoint({ GET: ({ read }) => read(readPolicy), PATCH: async ({ db, p, ctx }) => changePolicy(db, p, await ctx.json(), ctx.requestId) });

const type = v.oneOf(RECORD_TYPES as [RecordType, ...RecordType[]]);
export const records = endpoint({
  GET: async ({ db, p, q, ctx }) => {
    const t = parse(type, q.type);
    return { records: await listRecords(db, p, t, ctx.requestId), ...(t === 'message_template' ? { defaults: Object.entries(TEMPLATES).map(([key, x]) => ({ key, ...x })) } : {}) };
  },
  POST: async ({ db, p, ctx }) => { const b = (await ctx.json() ?? {}) as Record<string, unknown>; return { record: await saveRecord(db, p, parse(type, b.type), null, b.values, ctx.requestId) }; },
  PATCH: async ({ db, p, ctx }) => {
    const b = (await ctx.json() ?? {}) as Record<string, unknown>, t = parse(type, b.type), rid = parse(v.uuid(), b.id);
    if (b.action === 'approve' && t === 'contract_template') { await approveAgreement(db, p, rid, ctx.requestId); return { ok: true }; }
    return { record: await saveRecord(db, p, t, rid, b.values, ctx.requestId) };
  },
  DELETE: ({ db, p, q, ctx }) => removeRecord(db, p, parse(type, q.type), id(q), ctx.requestId),
}, 'operations.manage', 128 * 1024);

const PREF_TOPICS = TOPICS.filter((t) => t !== 'account' && t !== 'marketing' && t !== 'reminders');
export const notifications = endpoint({
  GET: ({ read, p, q }) => read(async (tx) => {
    if (q.outbox) return { outbox: await tx.query(`select n.id, n.recipient_type as "recipient", n.channel, n.template, n.topic, n.status, n.subject, n.body, n.to_address as "to", n.scheduled_for as "scheduledFor", n.sent_at as "sentAt", n.error, n.attempts, n.created_at as "createdAt", coalesce(c.full_name, u.full_name) as name
        from app.notifications n left join app.customers c on c.id = n.customer_id left join app.users u on u.id = n.user_id where n.channel <> 'in_app' and n.body is not null order by n.created_at desc limit 200`) };
    const prefs = await preferences(tx, { userId: p.userId });
    return {
      notifications: await tx.query(`select id, template, subject, body, link, status, created_at as at from app.notifications where user_id = $1 and channel = 'in_app' and subject is not null order by created_at desc limit 60`, [p.userId]),
      preferences: PREF_TOPICS.flatMap((topic) => (['push', 'email', 'sms'] as Channel[]).map((channel) => ({ topic, channel, enabled: wants(prefs, 'team', channel, topic) }))),
    };
  }),
  PATCH: async ({ read, p, ctx }) => {
    const i = parse(v.object({ readAll: v.optional(v.boolean()), read: v.optional(v.uuid()), preferences: v.optional(v.array(v.object({ topic: v.oneOf(TOPICS), channel: v.oneOf(['push', 'email', 'sms']), enabled: v.boolean() }), { max: 40 })) }), await ctx.json());
    return read(async (tx) => {
      if (i.readAll || i.read) await tx.query(`update app.notifications set status = 'read', read_at = now() where user_id = $1 and channel = 'in_app' and status <> 'read' and ($2::uuid is null or id = $2)`, [p.userId, i.readAll ? null : i.read]);
      for (const x of i.preferences ?? []) await savePreference(tx, { userId: p.userId }, x);
    });
  },
});

export const push = endpoint({
  GET: ({ read, p }) => read(async (tx) => {
    const [row] = await tx.query<Row<'integration_settings'>>(`select * from app.integration_settings where provider = 'web_push'`);
    const i = describe(row);
    return { mode: i.effective, publicKey: i.effective === 'live' ? process.env.VAPID_PUBLIC_KEY : null, devices: await tx.query(`select id, device, created_at as "createdAt", last_sent_at as "lastSentAt" from app.push_subscriptions where user_id = $1 order by created_at`, [p.userId]) };
  }),
  POST: async ({ db, p, ctx }) => {
    const i = parse(v.object({ endpoint: v.string({ min: 10, max: 1000 }), p256dh: v.string({ min: 80, max: 100, pattern: /^[A-Za-z0-9_-]+$/ }), auth: v.string({ min: 16, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), device: v.optional(v.string({ max: 200 })) }), await ctx.json());
    if (!isPushEndpoint(i.endpoint)) throw conflict('This browser cannot receive notifications.', 'push_unsupported');
    // One phone, one person: holding the browser's subscription (endpoint + keys) proves it is this device, so it moves to
    // whoever turned alerts on last. A shared phone must never keep showing the previous person's notifications.
    await db.transaction((tx) => tx.query(
      `insert into app.push_subscriptions (user_id, endpoint, p256dh, auth, device) values ($1, $2, $3, $4, $5)
       on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, failures = 0`,
      [p.userId, i.endpoint, i.p256dh, i.auth, i.device ?? null]), { actorType: 'user', actorId: p.userId, requestId: ctx.requestId });
  },
  DELETE: ({ read, p, q }) => read(async (tx) => { await tx.query('delete from app.push_subscriptions where id = $1 and user_id = $2', [id(q), p.userId]); }),
});

export const integrationsRoute = endpoint({
  GET: ({ read, p, ctx }) => read(async (tx) => ({
    environment: ctx.environment, canEdit: p.role === 'owner', automation: await automationStatus(tx), automationSecret: (process.env.AUTOMATION_SECRET ?? '').length >= 32,
    ...(await (async () => {
      const list = (await tx.query<Row<'integration_settings'>>(`select * from app.integration_settings where provider in (${Object.keys(REQUIREMENTS).map((k) => `'${k}'`).join(', ')}) order by display_name`)).map((r) => {
        const d = describe(r), { lastTest: _t, ...config } = d.config;
        return { ...d, config, env: REQUIREMENTS[r.provider].env, status: statusOf(d), lastTest: lastTest(d), testable: (TESTABLE as readonly string[]).includes(r.provider) };
      });
      const st = (k: string) => list.find((x) => x.provider === k)?.status ?? 'not_configured';
      return { integrations: list, wallets: walletStatus(st('stripe'), st('paypal')) };
    })()),
  })),
  POST: async ({ read, p, ctx }) => {
    const body = await ctx.json();
    if (p.role !== 'owner') throw conflict('Only the owner can test connections.', 'owner_only');
    if ((body as { action?: unknown })?.action === 'retry_stuck') {
      // Work that gave up after every retry goes back in the queue once, on the owner's word.
      return read(async (tx) => {
        const events = await tx.query(`update app.automation_events set status = 'pending', attempts = 0, available_at = now(), lease_until = null where status = 'failed' and attempts >= 6 returning id`);
        const messages = await tx.query(`update app.notifications set status = 'pending', attempts = 0, scheduled_for = now(), error = null where status = 'failed' and created_at > now() - interval '7 days' returning id`);
        return { retried: { events: events.length, messages: messages.length } };
      });
    }
    const i = parse(v.object({ provider: v.oneOf([...TESTABLE]), action: v.oneOf(['test']) }), body);
    const [row] = await read((tx) => tx.query<Row<'integration_settings'>>('select * from app.integration_settings where provider = $1', [i.provider]));
    if (!row) throw conflict('That service is not set up here.', 'unknown_setting');
    const result = await testConnection(describe(row));
    return read(async (tx) => {
      await tx.query(`update app.integration_settings set config = jsonb_set(coalesce(config, '{}'::jsonb), '{lastTest}', $2::jsonb) where provider = $1`, [i.provider, JSON.stringify(result)]);
      const [after] = await tx.query<Row<'integration_settings'>>('select * from app.integration_settings where provider = $1', [i.provider]);
      return { result, status: statusOf(describe(after)) };
    });
  },
  PATCH: async ({ read, p, ctx }) => {
    const i = parse(v.object({ provider: v.oneOf(Object.keys(REQUIREMENTS)), mode: v.optional(v.oneOf(['disabled', 'simulated', 'live'])), config: v.optional({ run: (x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : undefined) }) }), await ctx.json());
    if (p.role !== 'owner') throw conflict('Only the owner can change connections.', 'owner_only');
    return read(async (tx) => {
      const [row] = await tx.query<Row<'integration_settings'>>('select * from app.integration_settings where provider = $1 for update', [i.provider]);
      const config = { ...(row.config as Record<string, unknown>) };
      for (const [k, x] of Object.entries(i.config ?? {})) {
        if (!REQUIREMENTS[i.provider].config.includes(k)) throw conflict('That setting does not exist here.', 'unknown_setting');
        if (typeof x !== 'string' || x.length > 200 || /\b(sk|rk|whsec|xox|key)[-_]/i.test(x)) throw conflict('Secret keys do not belong here. Add them to the server settings.', 'looks_like_secret');
        if (x) config[k] = x; else delete config[k];
      }
      const mode = i.mode ?? row.mode, next = describe({ ...row, mode, config: config as typeof row.config });
      if (mode === 'live' && i.mode && next.missing.length) throw conflict(`Still missing: ${next.missing.join(', ')}.`, 'not_ready');
      if (ctx.environment === 'demo' && mode === 'live') throw conflict('The demo cannot use real services.', 'demo_only_simulated');
      if (ctx.environment === 'live' && mode === 'simulated') throw conflict('The live system cannot use simulated services.', 'live_never_simulated');
      const strip = (c: Record<string, unknown>) => JSON.stringify(Object.entries(c).filter(([k]) => k !== 'lastTest').sort());
      if (strip(config) !== strip(row.config as Record<string, unknown>)) delete config.lastTest;
      await tx.query('update app.integration_settings set mode = $2, config = $3::jsonb where provider = $1', [i.provider, mode, JSON.stringify(config)]);
      return { integration: next };
    });
  },
}, 'integrations.read');

export const reports = endpoint({
  GET: ({ read, q }) => {
    const i = parse(v.object({ from: v.date(), to: v.date() }), { from: q.from ?? addDays(today(), -30), to: q.to ?? today() });
    if (i.from > i.to) throw conflict('Choose a start date before the end date.', 'bad_range');
    return read((tx) => businessReport(tx, i.from, i.to));
  },
});

export const commissions = endpoint({
  GET: ({ db, p, ctx }) => statement(db, p, ctx.requestId),
  /** Owner records a commission payment made by hand (PayPal, Zelle, check...). */
  POST: async ({ read, p, ctx }) => {
    const i = parse(v.object({ entryNos: v.array(v.integer({ min: 1, max: 1e12 }), { max: 200 }), amountCents: v.cents(), method: v.oneOf([...PAYOUT_METHODS]),
      reference: v.string({ min: 1, max: 200 }), paidOn: v.date(), note: v.optional(v.string({ max: 500 })) }), await ctx.json());
    if (p.role !== 'owner') throw conflict('Only the owner can record commission payments.', 'owner_only');
    if (i.paidOn > today()) throw conflict('The payment date cannot be in the future.', 'future_date');
    return read((tx) => recordPayout(tx, p.userId, i));
  },
  PATCH: async ({ read, p, ctx }) => {
    const body = await ctx.json() as Record<string, unknown>;
    if (body && 'payoutNo' in body) {
      const i = parse(v.object({ payoutNo: v.integer({ min: 1, max: 1e12 }), status: v.oneOf(['failed', 'voided'] as const), reason: v.string({ min: 3, max: 300 }) }), body);
      if (p.role !== 'owner') throw conflict('Only the owner can change commission payments.', 'owner_only');
      return read(async (tx) => { await changePayout(tx, p.userId, i.payoutNo, i.status, i.reason); });
    }
    const { isActive } = parse(v.object({ isActive: v.boolean() }), body);
    if (p.role !== 'owner') throw conflict('Only the owner can approve the commission agreement.', 'owner_only');
    return read(async (tx) => { await tx.query(`update app.commission_terms set is_active = $1, agreed_at = case when $1 then now() else agreed_at end, agreed_by = case when $1 then $2 else agreed_by end where id`, [isActive, p.userId]); });
  },
}, 'commissions.read');

export const agencyEarnings = endpoint({ GET: ({ db, p, ctx }) => statement(db, p, ctx.requestId) }, 'agency.read');

export const staffSchedule = endpoint({
  GET: ({ read, p }) => read(async (tx) => ({
    shifts: await tx.query(`select booking_no as "no", event_type as "eventType", event_date as "eventDate", event_starts_at as "startsAt", event_ends_at as "endsAt", guest_count as guests, venue_name as "venueName", venue_address as address, venue_city as city,
        customer_name as customer, customer_phone as "customerPhone", truck_name as truck, booking_status as status from app.staff_assignments where event_date >= $1 and ($2::uuid is null or allocation_id in (select id from app.resource_allocations where staff_id = $2)) order by event_starts_at limit 100`, [addDays(today(), -1), p.staffId]),
    timeOff: await tx.query(`select kind, lower(period) as "from", upper(period) as "to" from app.availability_blocks where staff_id = $1 and upper(period) > now() order by lower(period)`, [p.staffId]),
  })),
}, 'schedule.read');
