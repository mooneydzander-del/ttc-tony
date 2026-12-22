/** Customer portal. Every read runs as the signed-in customer under Row Level Security. */
import { apiHandler, type ApiContext } from '../handler.ts';
import { parse, v } from '../validate.ts';
import type { Queryable } from '../../db/client.ts';
import { withPrincipal } from '../../auth/authz.ts';
import { validIp } from '../../auth/session.ts';
import { acceptQuote, asCustomer, conflict, declineQuote, paidCents, signAgreement, type Booking } from '../../domain/bookings.ts';
import { emit } from '../../domain/events.ts';
import { depositBlocker, finishDemoCheckout, startCheckout } from '../../domain/payments.ts';
import { limitRate } from '../../domain/requests.ts';
import { loadRules } from '../../domain/policy.ts';
import { paymentsReady } from '../../integrations/payments.ts';
import { processNow } from '../../messaging/jobs.ts';
import { preferences, wants, type Channel } from '../../messaging/queue.ts';
import { demoOnly } from './public.ts';

const options = { permission: 'portal.self' } as const;
const PREF_TOPICS = ['requests', 'quotes', 'bookings', 'payments', 'messages', 'reminders', 'marketing'] as const;

/** Columns a customer may see. Internal notes are never selected. */
const QUOTE = `id, quote_no as "no", request_id as "requestId", status, event_type as "eventType", event_date as "eventDate", event_starts_at as "startsAt", event_ends_at as "endsAt", guest_count as guests,
  venue_name as "venueName", venue_address as address, venue_city as city, subtotal_cents as "subtotalCents", discount_cents as "discountCents", fee_cents as "feeCents", tax_cents as "taxCents",
  total_cents as "totalCents", deposit_cents as "depositCents", balance_due_on as "balanceDueOn", valid_until as "validUntil", sent_at as "sentAt", message_to_customer as message`;

async function overview(ctx: ApiContext) {
  const db = await ctx.db(), p = ctx.principal!;
  const data = await withPrincipal(db, p, async (tx) => {
    const [customer] = await tx.query(`select full_name as "fullName", email, phone, preferred_language as language from app.customers where id = $1`, [p.customerId]);
    const requests = await tx.query(`select id, request_no as "no", status, event_type as "eventType", event_date as "eventDate", start_time as "startTime", guest_count as guests, venue_city as city, venue_address as address,
        message, dietary_notes as dietary, selections, estimate, created_at as "createdAt" from app.customer_requests order by created_at desc limit 50`);
    const quotes = await tx.query<{ id: string; validUntil: string | null; status: string }>(`select ${QUOTE} from app.quotes where status <> 'superseded' order by sent_at desc nulls last limit 50`);
    const lines = await tx.query(`select quote_id as "quoteId", kind, description, quantity, unit_price_cents as "unitPriceCents", line_total_cents as "lineTotalCents" from app.quote_lines order by sort_order`);
    const bookings = await tx.query<Booking>('select * from app.bookings order by event_date desc limit 50');
    const payments = await tx.query(`select id, booking_id as "bookingId", kind, status, amount_cents as "amountCents", provider, method, paid_at as "paidAt", created_at as "createdAt", checkout_url as "checkoutUrl"
        from app.payments where status <> 'cancelled' order by created_at`);
    const contracts = await tx.query(`select id, booking_id as "bookingId", status, title, body, document_sha256 as sha256, signed_at as "signedAt", signer_name as "signerName" from app.contracts where body is not null order by version`);
    const messages = await tx.query(`select id, direction, body, occurred_at as at from app.messages where channel <> 'note' and direction <> 'internal' order by occurred_at desc limit 100`);
    const prefs = await preferences(tx, { customerId: p.customerId! });
    return { customer, requests, quotes: quotes.map((q) => ({ ...q, expired: q.status === 'sent' && !!q.validUntil && Date.parse(q.validUntil) < Date.now(), lines: lines.filter((l) => l.quoteId === q.id) })),
      rows: bookings, payments, contracts, messages: messages.reverse(),
      preferences: PREF_TOPICS.flatMap((topic) => (['email', 'sms'] as Channel[]).map((channel) => ({ topic, channel, enabled: wants(prefs, 'customer', channel, topic) }))) };
  }, ctx.requestId);
  // Payment state needs rules customers cannot read; the bookings above are already proven theirs.
  const online = await paymentsReady(db), { policy } = await loadRules(db);
  const { rows, ...rest } = data;
  const bookings = [];
  for (const b of rows) {
    const paid = await paidCents(db, b.id);
    const [hold] = b.status === 'pending_review' ? await db.query<{ expires_at: string }>(`select expires_at from app.reservation_holds where booking_id = $1 and status = 'active' and expires_at > now()`, [b.id]) : [];
    bookings.push({
      id: b.id, no: b.booking_no, requestId: b.request_id, status: b.status, eventType: b.event_type, eventDate: b.event_date, startsAt: b.event_starts_at, endsAt: b.event_ends_at, guests: b.guest_count,
      venueName: b.venue_name, address: b.venue_address, city: b.venue_city, totalCents: b.total_cents, depositCents: b.deposit_cents, paidCents: paid,
      balanceCents: b.total_cents === null ? null : Math.max(0, b.total_cents - paid), balanceDueOn: b.balance_due_on, depositBlocker: await depositBlocker(db, b), payOnline: online,
      instant: b.booked_instantly, heldUntil: hold?.expires_at ?? null,
    });
  }
  await markRead(db, p.customerId!);
  return { ...rest, bookings, cancellationPolicy: policy.cancellation_policy_en ? { en: policy.cancellation_policy_en, es: policy.cancellation_policy_es } : null, environment: ctx.environment };
}
const markRead = (db: Queryable, customerId: string) => db.query(`update app.messages set read_at = now() where customer_id = $1 and direction = 'outbound' and read_at is null`, [customerId]);

export const getPortal = apiHandler(['GET'], async (ctx) => ({ body: await overview(ctx) }), options);

/** POST /api/portal/quote { id, action: accept | decline, reason? } */
export const postQuote = apiHandler(['POST'], async (ctx) => {
  const i = parse(v.object({ id: v.uuid(), action: v.oneOf(['accept', 'decline']), reason: v.optional(v.string({ max: 500 })) }), await ctx.json());
  const db = await ctx.db();
  const body = i.action === 'accept' ? await acceptQuote(db, ctx.principal!, i.id, ctx.requestId) : (await declineQuote(db, ctx.principal!, i.id, i.reason || null, ctx.requestId), { ok: true });
  await processNow(db);
  return { body };
}, options);

/** POST /api/portal/agreement { id, name, agree: true, sha256 } */
export const postAgreement = apiHandler(['POST'], async (ctx) => {
  const i = parse(v.object({ id: v.uuid(), name: v.string({ min: 3, max: 120 }), agree: v.boolean(), sha256: v.string({ pattern: /^[0-9a-f]{64}$/ }) }), await ctx.json());
  if (!i.agree) throw conflict('Please confirm that you agree.', 'agreement_required');
  const db = await ctx.db();
  await signAgreement(db, ctx.principal!, i.id, { name: i.name, ip: validIp(ctx.ip), userAgent: ctx.userAgent, sha256: i.sha256 }, ctx.requestId);
  await processNow(db);
  return { body: { ok: true } };
}, options);

/** POST /api/portal/checkout { bookingId, kind, language } → { url } */
export const postCheckout = apiHandler(['POST'], async (ctx) => {
  const i = parse(v.object({ bookingId: v.uuid(), kind: v.oneOf(['deposit', 'balance']), language: v.oneOf(['en', 'es']) }), await ctx.json());
  return { body: await startCheckout(await ctx.db(), ctx.principal!, i, ctx.requestId) };
}, options);

/** POST /api/demo/checkout { paymentId, outcome } — the simulated payment page (demo only). */
export const postDemoCheckout = apiHandler(['POST'], async (ctx) => {
  demoOnly();
  const i = parse(v.object({ paymentId: v.uuid(), outcome: v.oneOf(['succeeded', 'failed']) }), await ctx.json());
  const db = await ctx.db();
  const result = await finishDemoCheckout(db, ctx.principal!, i.paymentId, i.outcome, ctx.requestId);
  await processNow(db);
  return { body: { result } };
}, options);

export const postMessage = apiHandler(['POST'], async (ctx) => {
  const i = parse(v.object({ body: v.string({ min: 1, max: 4000 }), bookingId: v.optional(v.nullable(v.uuid())) }), await ctx.json());
  const db = await ctx.db(), p = ctx.principal!;
  await limitRate(db, 'portal-message', p.userId, 30, 60);
  await asCustomer(db, p, ctx.requestId, (tx) => tx.query<{ id: string }>('select id from app.customers where id = $1', [p.customerId]), async (tx, c) => {
    const [m] = await tx.query<{ id: string }>(
      `insert into app.messages (customer_id, booking_id, channel, direction, status, body) values ($1, (select id from app.bookings where id = $2 and customer_id = $1), 'chat', 'inbound', 'received', $3) returning id`,
      [c.id, i.bookingId ?? null, i.body]);
    await emit(tx, 'message.received', 'message', m.id, {});
  });
  await processNow(db);
  return { status: 201, body: { ok: true } };
}, options);

/** PATCH /api/portal/preferences { language? , preferences?: [{topic, channel, enabled}] } */
export const patchPreferences = apiHandler(['PATCH'], async (ctx) => {
  const i = parse(v.object({ language: v.optional(v.oneOf(['en', 'es'])), preferences: v.optional(v.array(v.object({ topic: v.oneOf(PREF_TOPICS), channel: v.oneOf(['email', 'sms']), enabled: v.boolean() }), { max: 20 })) }), await ctx.json());
  const p = ctx.principal!;
  await withPrincipal(await ctx.db(), p, async (tx) => {
    if (i.language) await tx.query('update app.customers set preferred_language = $2 where id = $1', [p.customerId, i.language]);
    for (const x of i.preferences ?? []) await savePreference(tx, { customerId: p.customerId! }, x);
  }, ctx.requestId);
  return { body: { ok: true } };
}, options);

export async function savePreference(tx: Queryable, who: { userId?: string; customerId?: string }, x: { topic: string; channel: string; enabled: boolean }): Promise<void> {
  await tx.query(`insert into app.notification_preferences (user_id, customer_id, topic, channel, enabled) values ($1, $2, $3, $4, $5)
     on conflict (user_id, customer_id, topic, channel) do update set enabled = excluded.enabled`, [who.userId ?? null, who.customerId ?? null, x.topic, x.channel, x.enabled]);
}
