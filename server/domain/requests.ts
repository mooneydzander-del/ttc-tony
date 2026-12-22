/** Event requests from the website, and the private customer links that go with them. */
import { createHash } from 'node:crypto';
import type { Db, Queryable } from '../db/client.ts';
import { ApiError, type FieldIssue } from '../api/errors.ts';
import { parse, v, type Infer } from '../api/validate.ts';
import { createSession, hashToken, newToken, validIp, type SessionMeta } from '../auth/session.ts';
import { withPrincipal, type Principal } from '../auth/authz.ts';
import { readAppEnv } from '../env.ts';
import { queueMessage, type Person } from '../messaging/queue.ts';
import { availability } from './availability.ts';
import { bookInstantly } from './instant.ts';
import { emit } from './events.ts';
import { loadRules } from './policy.ts';
import { loadCatalog, priceEvent, promotionUses, type PriceInput } from './pricing.ts';
import { addDays, today } from './time.ts';

export const EVENT_KINDS = ['wedding', 'birthday', 'graduation', 'corporate', 'private', 'other'] as const;
export const TIME = v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ });
const slugs = v.array(v.string({ min: 1, max: 80, pattern: /^[a-z0-9-]+$/ }), { max: 40 });
const short = v.optional(v.string({ max: 255 }));

export const eventShape = {
  type: v.oneOf(EVENT_KINDS), date: v.date(), startTime: TIME, durationMinutes: v.optional(v.nullable(v.integer({ min: 30, max: 1440 }))),
  guests: v.integer({ min: 1, max: 5000 }), city: v.string({ min: 2, max: 80 }), address: v.optional(v.string({ max: 240 })), venueName: v.optional(v.string({ max: 160 })),
};
export const choicesShape = { packageId: v.optional(v.nullable(v.string({ max: 80, pattern: /^[a-z0-9-]+$/ }))), menuItems: v.optional(slugs), addOns: v.optional(slugs), promoCode: v.optional(v.string({ max: 20 })) };
export const estimateInput = v.object({
  ...choicesShape, date: v.optional(v.nullable(v.date())), guests: v.optional(v.nullable(v.integer({ min: 1, max: 5000 }))), city: v.optional(v.string({ max: 80 })),
  durationMinutes: v.optional(v.nullable(v.integer({ min: 30, max: 1440 }))),
});
export const requestInput = v.object({
  submissionKey: v.string({ min: 16, max: 80, pattern: /^[A-Za-z0-9-]+$/ }),
  contact: v.object({ name: v.string({ min: 2, max: 120 }), email: v.email(), phone: v.phone(), language: v.oneOf(['en', 'es']), textsOk: v.boolean() }),
  event: v.object(eventShape), ...choicesShape,
  dietary: v.optional(v.string({ max: 1000 })), message: v.optional(v.string({ max: 3000 })),
  attribution: v.optional(v.object({ utmSource: short, utmMedium: short, utmCampaign: short, utmContent: short, utmTerm: short })),
  website: v.optional(v.string({ max: 200 })),                     // honeypot: people never see this field
});
export type RequestInput = Infer<typeof requestInput>;

/** Fixed-window limiter in the database, so it also works across server instances. */
export async function limitRate(db: Queryable, action: string, who: string | null, max: number, minutes: number): Promise<void> {
  const bucket = `${action}:${createHash('sha256').update(who ?? 'unknown').digest('hex').slice(0, 32)}`;
  const [r] = await db.query<{ hits: number }>(
    `insert into app.rate_counters (bucket, window_start) values ($1, date_bin(make_interval(mins => $2), now(), 'epoch'::timestamptz))
     on conflict (bucket, window_start) do update set hits = app.rate_counters.hits + 1 returning hits`, [bucket, minutes]);
  if (r.hits > max) throw new ApiError('RATE_LIMITED', 'Too many tries. Please wait a little and try again.', undefined, 'too_many_requests');
  if (r.hits === 1) await db.query(`delete from app.rate_counters where window_start < now() - interval '2 days'`);
}

export async function estimate(tx: Queryable, input: PriceInput) {
  const r = priceEvent(input, await loadCatalog(tx), today(), await promotionUses(tx));
  const { promotionId, ...out } = r;
  return { ...out, promoApplied: promotionId !== null, lines: r.lines.map(({ packageId: _p, addOnId: _a, ...l }) => l) };
}

const DATE_ERRORS: Record<string, string> = { full: 'is fully booked', closed: 'is not available', too_soon: 'is too soon to book online', too_far: 'is too far ahead', past: 'has already passed' };

export interface SubmittedRequest { requestId: string; requestNo: number; customerId: string; duplicate: boolean; bookingId?: string | null; bookingNo?: number | null; newCustomer?: boolean }
interface KnownCustomer { id: string; full_name: string; phone: string | null }

async function insertRequest(tx: Queryable, input: Omit<RequestInput, 'website' | 'attribution'> & Partial<Pick<RequestInput, 'attribution'>>, customer: KnownCustomer, source: string, compare: boolean): Promise<SubmittedRequest> {
  const rules = await loadRules(tx);
  const e = input.event;
  const est = await estimate(tx, { packageSlug: input.packageId ?? null, guestCount: e.guests, eventDate: e.date, city: e.city, durationMinutes: e.durationMinutes ?? null, addOns: input.addOns ?? [], promoCode: input.promoCode || null });
  type Named = { slug: string; name_en: string; name_es: string };
  const items = await tx.query<Named>('select slug, name_en, name_es from app.menu_items where slug = any($1::text[]) and is_active order by sort_order', [input.menuItems ?? []]);
  const addOns = await tx.query<Named>('select slug, name_en, name_es from app.add_ons where slug = any($1::text[]) and is_approved and is_active order by sort_order', [input.addOns ?? []]);
  const named = (l: Named[]) => l.map((x) => ({ id: x.slug, en: x.name_en, es: x.name_es }));
  const inArea = rules.settings.service_area.some((c) => c.toLowerCase() === e.city.toLowerCase());
  const differs = compare && (customer.full_name !== input.contact.name || (customer.phone ?? '').replace(/\D/g, '') !== input.contact.phone.replace(/\D/g, ''));
  const [r] = await tx.query<{ id: string; request_no: number }>(
    `insert into app.customer_requests (customer_id, source, event_type, event_date, start_time, duration_minutes, guest_count, package_id, venue_name, venue_address, venue_city,
       message, dietary_notes, promo_code, language, selections, estimate, attribution, submission_key, manager_notes)
     values ($1, $2, $3, $4, $5, $6, $7, (select id from app.packages where slug = $8 and is_active), $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17::jsonb, $18::jsonb, $19, $20)
     returning id, request_no`,
    [customer.id, source, e.type, e.date, e.startTime, e.durationMinutes ?? null, e.guests, input.packageId ?? null, e.venueName || null, e.address || null, e.city,
      input.message || null, input.dietary || null, input.promoCode?.trim().toUpperCase() || null, input.contact.language,
      JSON.stringify({ menuItems: named(items), addOns: named(addOns), outsideArea: !inArea }), JSON.stringify(est), JSON.stringify(input.attribution ?? {}), input.submissionKey,
      differs ? `Sent as ${input.contact.name}, ${input.contact.phone}. The saved contact details were not changed.` : null]);
  await emit(tx, 'request.received', 'request', r.id, { request_no: r.request_no, event_date: e.date, source });
  return { requestId: r.id, requestNo: r.request_no, customerId: customer.id, duplicate: false };
}

/** A visitor's request. Never reveals whether the email was already known. */
export async function submitRequest(db: Db, raw: unknown, meta: { ip: string | null; requestId: string }): Promise<SubmittedRequest> {
  const input = parse(requestInput, raw);
  if (input.website) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'website', issue: 'must be empty' }]);
  await limitRate(db, 'request', meta.ip, readAppEnv() === 'demo' ? 60 : 8, 60);
  return db.transaction(async (tx) => {
    const [dup] = await tx.query<{ id: string; request_no: number; customer_id: string }>('select id, request_no, customer_id from app.customer_requests where submission_key = $1', [input.submissionKey]);
    if (dup) {
      const [b] = await tx.query<{ id: string; booking_no: number }>('select id, booking_no from app.bookings where request_id = $1 and booked_instantly', [dup.id]);
      return { requestId: dup.id, requestNo: dup.request_no, customerId: dup.customer_id, duplicate: true, bookingId: b?.id ?? null, bookingNo: b?.booking_no ?? null, newCustomer: false };
    }
    const rules = await loadRules(tx), { policy } = rules, e = input.event;
    if (!policy.requests_enabled) throw new ApiError('SERVICE_UNAVAILABLE', 'Online requests are not open yet. Please chat with us.', undefined, 'requests_disabled');
    const issues: FieldIssue[] = [];
    const day = e.date < today() || e.date > addDays(today(), 1095) ? null : (await availability(tx, e.date, e.date, rules))[0];
    if (!day) issues.push({ field: 'event.date', issue: 'is not available' });
    else if (DATE_ERRORS[day.state]) issues.push({ field: 'event.date', issue: DATE_ERRORS[day.state] });
    if (policy.min_guests !== null && e.guests < policy.min_guests) issues.push({ field: 'event.guests', issue: `must be at least ${policy.min_guests}` });
    if (policy.max_guests !== null && e.guests > policy.max_guests) issues.push({ field: 'event.guests', issue: `must be at most ${policy.max_guests}` });
    if (issues.length) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', issues);
    const c = input.contact;
    const [found] = await tx.query<KnownCustomer>('select id, full_name, phone from app.customers where lower(email) = $1', [c.email]);
    const customer = found ?? (await tx.query<KnownCustomer>('insert into app.customers (full_name, email, phone, preferred_language) values ($1, $2, $3, $4) returning id, full_name, phone', [c.name, c.email, c.phone, c.language]))[0];
    // Texts only with consent, and only to a number saved from this same form.
    if (c.textsOk && !found) {
      for (const topic of ['requests', 'quotes', 'bookings', 'reminders']) {
        await tx.query(`insert into app.notification_preferences (customer_id, topic, channel, enabled) values ($1, $2, 'sms', true) on conflict do nothing`, [customer.id, topic]);
      }
    }
    const saved = await insertRequest(tx, input, customer, 'website', !!found);
    const booking = await bookInstantly(tx, saved.requestId);         // standard events: reserved now, confirmed by the deposit
    return { ...saved, bookingId: booking?.id ?? null, bookingNo: booking?.booking_no ?? null, newCustomer: !found };
  }, { actorType: 'system', requestId: meta.requestId });
}

const enteredInput = v.object({
  customerId: v.optional(v.uuid()), source: v.oneOf(['phone', 'email', 'chat', 'manager']),
  contact: v.optional(v.object({ name: v.string({ min: 2, max: 120 }), email: v.optional(v.nullable(v.email())), phone: v.optional(v.nullable(v.phone())), language: v.oneOf(['en', 'es']) })),
  event: v.object(eventShape), ...choicesShape, dietary: v.optional(v.string({ max: 1000 })), message: v.optional(v.string({ max: 3000 })),
});

/** Tony enters a request that came by phone, text or in person. */
export function enterRequest(db: Db, p: Principal, raw: unknown, requestId: string): Promise<SubmittedRequest> {
  const { customerId, source, contact: c, ...input } = parse(enteredInput, raw);
  return withPrincipal(db, p, async (tx) => {
    type C = KnownCustomer & { language: 'en' | 'es' };
    const pick = 'id, full_name, phone, preferred_language as language';
    let customer: C | undefined;
    if (customerId) {
      [customer] = await tx.query<C>(`select ${pick} from app.customers where id = $1`, [customerId]);
      if (!customer) throw new ApiError('NOT_FOUND', 'That customer was not found.');
    } else {
      if (!c || (!c.email && !c.phone)) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'contact', issue: 'needs a name and an email or phone number' }]);
      if (c.email) [customer] = await tx.query<C>(`select ${pick} from app.customers where lower(email) = $1`, [c.email]);
      if (!customer) [customer] = await tx.query<C>(`insert into app.customers (full_name, email, phone, preferred_language) values ($1, $2, $3, $4) returning ${pick}`, [c.name, c.email ?? null, c.phone ?? null, c.language]);
    }
    return insertRequest(tx, { ...input, submissionKey: `manager-${newToken()}`, contact: { name: customer.full_name, email: '', phone: customer.phone ?? '', language: customer.language, textsOk: false } }, customer, source, false);
  }, requestId);
}

// ------------------------------------------------------------ private links
export const LINK_DAYS = 7;

/** Create a private link (server rights: app_user cannot touch this table). */
export async function createPortalLink(tx: Queryable, customerId: string, createdBy: string | null = null): Promise<string> {
  const token = newToken();
  await tx.query(`insert into app.portal_links (customer_id, token_hash, expires_at, created_by) values ($1, $2, now() + make_interval(days => $3), $4)`, [customerId, hashToken(token), LINK_DAYS, createdBy]);
  return `/portal#t=${token}`;                                  // after the #: never sent to servers or logs
}

/** Exchange a private link for a customer session. */
export async function openPortalLink(db: Db, token: string, meta: SessionMeta & { requestId: string }) {
  await limitRate(db, 'portal-link', meta.ip ?? null, 40, 15);
  const invalid = () => new ApiError('UNAUTHORIZED', 'This link has expired. Ask for a new one.', undefined, 'link_invalid');
  const [link] = /^[A-Za-z0-9_-]{43}$/.test(token) ? await db.query<{ id: string; customer_id: string }>(
    `select id, customer_id from app.portal_links where token_hash = $1 and revoked_at is null and expires_at > now()`, [hashToken(token)]) : [];
  if (!link) {
    await db.query(`insert into app.auth_events (event, ip, request_id) values ('portal_link_failed', $1, $2)`, [validIp(meta.ip), meta.requestId]);
    throw invalid();
  }
  return db.transaction(async (tx) => {
    const [c] = await tx.query<{ id: string; full_name: string; email: string | null; phone: string | null }>('select id, full_name, email, phone from app.customers where id = $1 for update', [link.customer_id]);
    let [u] = await tx.query<{ id: string; is_active: boolean }>('select id, is_active from app.users where customer_id = $1', [c.id]);
    if (!u) {
      // A team member may use the same email: the portal account then gets an internal address.
      const taken = !c.email || (await tx.query('select 1 from app.users where lower(email) = lower($1)', [c.email])).length > 0;
      [u] = await tx.query<{ id: string; is_active: boolean }>(
        `insert into app.users (email, full_name, phone, role_code, customer_id) values ($1, $2, $3, 'customer', $4) returning id, is_active`,
        [taken ? `customer-${c.id}@portal.invalid` : c.email, c.full_name, c.phone, c.id]);
    }
    if (!u.is_active) throw invalid();
    await tx.query('update app.portal_links set last_used_at = now() where id = $1', [link.id]);
    await tx.query(`insert into app.auth_events (event, user_id, ip, request_id) values ('portal_link_used', $1, $2, $3)`, [u.id, validIp(meta.ip), meta.requestId]);
    return createSession(tx, u.id, 'customer', meta);
  }, { actorType: 'customer', requestId: meta.requestId });
}

/** "Email me my link": always the same answer, whether or not the email is known. */
export async function requestPortalLink(db: Db, email: string, meta: { ip: string | null; requestId: string }): Promise<void> {
  await limitRate(db, 'link-email', meta.ip, 10, 60);
  await limitRate(db, 'link-email-to', email, 4, 60);
  await db.transaction(async (tx) => {
    const [c] = await tx.query<CustomerRow>('select id, full_name, email, phone, preferred_language from app.customers where lower(email) = $1', [email]);
    if (c) await queueMessage(tx, 'customer.portal_link', customerPerson(c), { data: { first: firstName(c.full_name) }, dedupe: meta.requestId });
  }, { actorType: 'system', requestId: meta.requestId });
}

export interface CustomerRow { id: string; full_name: string; email: string | null; phone: string | null; preferred_language: string }
export const firstName = (full: string): string => full.trim().split(/\s+/)[0];
export const customerPerson = (c: CustomerRow): Person => ({ customerId: c.id, email: c.email, phone: c.phone, language: c.preferred_language === 'es' ? 'es' : 'en' });
