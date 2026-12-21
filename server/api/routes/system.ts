/** Server-to-server endpoints: payment webhooks and the n8n automation jobs. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { apiHandler } from '../handler.ts';
import { ApiError } from '../errors.ts';
import { parse, v } from '../validate.ts';
import { handleWebhook } from '../../domain/payments.ts';
import { alertTeam, JOBS, processNow, weeklyReport } from '../../messaging/jobs.ts';
import { automationStatus } from '../../domain/reports.ts';

const webhook = (name: 'stripe' | 'paypal') => apiHandler(['POST'], async (ctx) => {
  const db = await ctx.db();
  // Anything but 200 makes the provider try again later, which is what we want on an error.
  const result = await handleWebhook(db, name, await ctx.text(), ctx.req.headers, ctx.requestId);
  await processNow(db);
  return { body: { received: true, result } };
}, { machine: true, bodyLimit: 256 * 1024 });
export const stripeWebhook = webhook('stripe');
export const paypalWebhook = webhook('paypal');

const digest = (s: string) => createHash('sha256').update(s).digest();
function checkSecret(header: string | undefined): void {
  // Pasted values often carry a stray space or line break: ignore those, compare the rest exactly.
  const secret = (process.env.AUTOMATION_SECRET ?? '').trim();
  if (secret.length < 32) throw new ApiError('SERVICE_UNAVAILABLE', 'Automation is not set up.', undefined, 'automation_not_configured');
  const given = (header ?? '').trim().replace(/^Bearer\s+/i, 'Bearer ').replace(/\s+$/, '');
  if (!timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) throw new ApiError('UNAUTHORIZED', 'Not allowed.', undefined, 'bad_secret');
}

/** POST /api/automation/run { job } — called by n8n on a schedule. Responses hold counts, never customer data. */
export const runAutomation = apiHandler(['POST'], async (ctx) => {
  checkSecret(ctx.req.headers.authorization);
  const { job, workflow } = parse(v.object({ job: v.oneOf(['events', 'upkeep', 'reconcile', 'report', 'status', 'alert']), workflow: v.optional(v.string({ max: 120 })) }), await ctx.json());
  const db = await ctx.db();
  if (job === 'status') return { body: { job, result: await automationStatus(db) } };
  if (job === 'report') return { body: { job, result: await weeklyReport(db) } };
  if (job === 'alert') return { body: { job, result: await alertTeam(db, workflow || 'n8n') } };
  return { body: { job, result: await JOBS[job](db, ctx.requestId) } };
}, { machine: true });
