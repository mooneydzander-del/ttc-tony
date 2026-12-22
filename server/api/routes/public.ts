/** Anonymous website endpoints: calendar, estimate, request, assistant, private links. */
import { adTags } from '../../integrations/registry.ts';
import { apiHandler } from '../handler.ts';
import { ApiError } from '../errors.ts';
import { parse, v } from '../validate.ts';
import { sessionCookie } from '../../auth/session.ts';
import { readAppEnv } from '../../env.ts';
import { availability } from '../../domain/availability.ts';
import { reply } from '../../domain/assistant.ts';
import { instantBlocker, instantReady } from '../../domain/instant.ts';
import { loadRules } from '../../domain/policy.ts';
import { loadCatalog, priceEvent, promotionUses } from '../../domain/pricing.ts';
import { createPortalLink, estimate, estimateInput, limitRate, openPortalLink, requestPortalLink, submitRequest } from '../../domain/requests.ts';
import { addDays, today } from '../../domain/time.ts';
import { processNow } from '../../messaging/jobs.ts';

export const query = (url: string | undefined): Record<string, string> => Object.fromEntries(new URL(url ?? '/', 'http://x').searchParams.entries());

/** GET /api/availability?from=2027-06-01&to=2027-06-30 — states only, never who booked. */
export const getAvailability = apiHandler(['GET'], async (ctx) => {
  const q = query(ctx.req.url);
  const { from, to } = parse(v.object({ from: v.date(), to: v.date() }), { from: q.from ?? today(), to: q.to ?? addDays(q.from ?? today(), 41) });
  const db = await ctx.db(), rules = await loadRules(db), p = rules.policy;
  const days = await availability(db, from, to, rules);
  return {
    body: {
      today: today(), days: days.map((d) => ({ date: d.date, state: d.state })),
      rules: { requestsEnabled: p.requests_enabled, minGuests: p.min_guests, maxGuests: p.max_guests, minNoticeDays: p.min_notice_days, maxAdvanceDays: p.max_advance_days, instantBooking: await instantReady(db, rules) },
      ads: await adTags(db), environment: ctx.environment,
    },
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=10' },
  };
});

/** POST /api/estimate — price preview. `instant`: these details can be reserved and paid now (the price is final); otherwise Tony sends the total. */
export const postEstimate = apiHandler(['POST'], async (ctx) => {
  const i = parse(estimateInput, await ctx.json()), db = await ctx.db();
  const input = { packageSlug: i.packageId ?? null, guestCount: i.guests ?? null, eventDate: i.date ?? null, city: i.city || null, durationMinutes: i.durationMinutes ?? null, addOns: i.addOns ?? [], promoCode: i.promoCode || null };
  const price = priceEvent(input, await loadCatalog(db), today(), await promotionUses(db));
  const instant = !!input.guestCount && !(await instantBlocker(db, price, input));
  return { body: { estimate: await estimate(db, input), instant } };
});

/** POST /api/requests — a request for Tony, or (instant booking) a held reservation the customer finishes by signing and paying. */
export const postRequest = apiHandler(['POST'], async (ctx) => {
  const db = await ctx.db();
  const r = await submitRequest(db, await ctx.json(), { ip: ctx.ip, requestId: ctx.requestId });
  // Demo emails are simulated, so the link the email would carry is shown on screen instead.
  const demoLink = ctx.environment === 'demo' ? await createPortalLink(db, r.customerId) : undefined;
  // Instant booking: a brand-new customer goes straight on to sign and pay. A returning email gets the link by
  // email instead, so typing someone else's address never opens their events.
  const next = r.bookingId && r.newCustomer && !r.duplicate ? demoLink ?? await createPortalLink(db, r.customerId) : undefined;
  if (!r.duplicate) await processNow(db);
  return { status: r.duplicate ? 200 : 201, body: { requestNo: r.requestNo, bookingNo: r.bookingNo ?? undefined, demoLink, instant: !!r.bookingId, next } };
});

/** POST /api/portal/link { token } → customer session. */
export const postPortalLink = apiHandler(['POST'], async (ctx) => {
  const { token } = parse(v.object({ token: v.string({ min: 1, max: 100 }) }), await ctx.json());
  const s = await openPortalLink(await ctx.db(), token, { ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId });
  return { body: { ok: true }, headers: { 'Set-Cookie': sessionCookie(s.token, (Date.parse(s.expiresAt) - Date.now()) / 1000) } };
});

/** POST /api/portal/request-link { email } → always 200, so nobody can test which emails exist. */
export const postRequestLink = apiHandler(['POST'], async (ctx) => {
  const { email } = parse(v.object({ email: v.email() }), await ctx.json());
  const db = await ctx.db();
  await requestPortalLink(db, email, { ip: ctx.ip, requestId: ctx.requestId });
  await processNow(db);
  return { body: { ok: true } };
});

/** POST /api/assistant { message, language } */
export const postAssistant = apiHandler(['POST'], async (ctx) => {
  const i = parse(v.object({ message: v.string({ min: 1, max: 800 }), language: v.oneOf(['en', 'es']) }), await ctx.json());
  const db = await ctx.db();
  await limitRate(db, 'assistant', ctx.ip, readAppEnv() === 'demo' ? 300 : 60, 60);
  return { body: await reply(db, i.message, i.language) };
});

export const demoOnly = (): void => { if (readAppEnv() !== 'demo') throw new ApiError('NOT_FOUND', 'Not found.'); };
