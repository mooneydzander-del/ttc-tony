/**
 * Connection center: one honest status per service and a safe "Test connection".
 *
 * Tests only read or ask for a token: no payment, message, calendar entry or
 * AI answer is ever created by a test. Answers keep no secret and no customer data.
 * A simulated service is never reported as connected.
 */
import { createHmac, createPublicKey } from 'node:crypto';
import { call, env, type Integration } from './registry.ts';
import { paypalSandbox } from '../sandbox.ts';

export type Status = 'not_configured' | 'configured_unverified' | 'demo' | 'connected' | 'failed' | 'live';
export interface TestResult { ok: boolean; at: string; message: string; sandbox?: boolean }

/** Services that a connection test can check. */
export const TESTABLE = ['stripe', 'paypal', 'email', 'sms', 'google_calendar', 'web_push', 'assistant', 'n8n'] as const;

export function lastTest(i: Pick<Integration, 'config'>): TestResult | null {
  const t = i.config.lastTest as TestResult | undefined;
  return t && typeof t === 'object' && typeof t.ok === 'boolean' ? t : null;
}

/**
 * - demo: the demo database, switched to simulated (nothing real happens)
 * - not_configured: a server setting or a required option is missing
 * - failed: the last connection test failed
 * - configured_unverified: everything is set, never tested (or tested before a change)
 * - connected: the last test passed, but the service is not switched on
 * - live: switched on, every setting present, last test passed
 */
export function statusOf(i: Integration): Status {
  if (i.mode === 'simulated') return 'demo';
  if (i.missing.length) return 'not_configured';
  if (!(TESTABLE as readonly string[]).includes(i.provider)) {
    // Nothing to test (ads, payment choice): on, or set but off, or empty.
    if (i.effective === 'live') return 'live';
    return Object.entries(i.config).some(([k, x]) => k !== 'lastTest' && x) ? 'configured_unverified' : 'not_configured';
  }
  const t = lastTest(i);
  if (t && !t.ok) return 'failed';
  if (!t) return 'configured_unverified';
  return i.effective === 'live' ? 'live' : 'connected';
}

const ok = (message: string, sandbox?: boolean): TestResult => ({ ok: true, at: new Date().toISOString(), message, ...(sandbox === undefined ? {} : { sandbox }) });
const bad = (message: string): TestResult => ({ ok: false, at: new Date().toISOString(), message });
/** Plain words for a provider's HTTP answer. */
function why(name: string, status: number): TestResult {
  if (status === 401) return bad(`${name} refused the key (401). Check that it was copied completely and is not revoked.`);
  if (status === 403) return bad(`${name} accepted the key but it lacks permission (403). Give it the access listed in the setup guide.`);
  if (status === 404) return bad(`${name} could not find the account, calendar or model (404). Check the ID in this screen.`);
  if (status === 429) return bad(`${name} is limiting requests (429). Try again in a minute.`);
  if (status >= 500) return bad(`${name} is having trouble (${status}). Try again later.`);
  return bad(`${name} answered ${status}.`);
}

async function run(provider: string, i: Integration): Promise<TestResult> {
  switch (provider) {
    case 'stripe': {
      const key = env('STRIPE_SECRET_KEY'), sandbox = key.startsWith('sk_test_') || key.startsWith('rk_test_');
      const r = await call(`https://api.stripe.com/v1/accounts/${encodeURIComponent(String(i.config.accountId))}`, { method: 'GET', headers: { Authorization: `Bearer ${key}` } });
      if (r.status >= 300) return why('Stripe', r.status);
      if (r.body.charges_enabled !== true) return bad('Stripe found the account, but it cannot take card payments yet. Tony must finish the Stripe onboarding.');
      return ok(sandbox ? 'Stripe test mode: the account is reachable and can take test payments.' : 'Stripe: the account is reachable and can take payments.', sandbox);
    }
    case 'paypal': {
      const sandbox = paypalSandbox(i.config.environment);
      const r = await call(`${sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com'}/v1/oauth2/token`, {
        method: 'POST', body: 'grant_type=client_credentials',
        headers: { Authorization: `Basic ${Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      if (r.status >= 300) return why('PayPal', r.status);
      return ok(sandbox ? 'PayPal sandbox: the app keys work.' : 'PayPal: the app keys work.', sandbox);
    }
    case 'email': {
      const from = env('EMAIL_FROM'), domain = from.replace(/^.*<|>.*$/g, '').split('@')[1]?.toLowerCase();
      const r = await call('https://api.resend.com/domains', { method: 'GET', headers: { Authorization: `Bearer ${env('EMAIL_API_KEY')}` } });
      if (r.status === 401 && /restricted/i.test(String(r.body?.name ?? ''))) return ok('Resend accepted the key (sending-only). Send a test message from the Manager to confirm the sender address.');
      if (r.status >= 300) return why('Resend', r.status);
      const d = ((r.body.data ?? []) as { name?: string; status?: string }[]).find((x) => x.name?.toLowerCase() === domain);
      if (!d) return bad(`Resend does not list ${domain ?? 'the sender'} as a domain. Add and verify it in Resend.`);
      if (d.status !== 'verified') return bad(`Resend lists ${domain} but it is "${d.status}". Finish the DNS records in Resend.`);
      return ok(`Resend: ${domain} is verified.`);
    }
    case 'sms': {
      const account = env('SMS_ACCOUNT_ID');
      const r = await call(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(account)}.json`, { method: 'GET', headers: { Authorization: `Basic ${Buffer.from(`${account}:${env('SMS_API_KEY')}`).toString('base64')}` } });
      if (r.status >= 300) return why('Twilio', r.status);
      if (r.body.status !== 'active') return bad(`Twilio account is "${String(r.body.status)}", not active.`);
      return ok(r.body.type === 'Trial' ? 'Twilio trial account: texts only reach verified numbers.' : 'Twilio: the account is active.', r.body.type === 'Trial');
    }
    case 'google_calendar': {
      const { googleToken } = await import('./outbound.ts');
      let token: string;
      try { token = await googleToken(); } catch (e) { return bad(`Google refused the service account: ${(e as Error).message.slice(0, 120)}.`); }
      const r = await call(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(String(i.config.calendarId))}/events?maxResults=1&fields=kind`, { method: 'GET', headers: { Authorization: `Bearer ${token}` } });
      if (r.status === 404 || r.status === 403) return bad('Google: the service account cannot see that calendar. Share the calendar with the service account email ("Make changes to events").');
      if (r.status >= 300) return why('Google Calendar', r.status);
      return ok('Google Calendar: the calendar is shared and reachable.');
    }
    case 'web_push': {
      const pub = Buffer.from(env('VAPID_PUBLIC_KEY'), 'base64url'), priv = Buffer.from(env('VAPID_PRIVATE_KEY'), 'base64url'), subject = env('VAPID_SUBJECT');
      if (pub.length !== 65 || pub[0] !== 4 || priv.length !== 32) return bad('The phone-alert keys have the wrong shape. Generate a new pair (setup guide).');
      if (!/^(mailto:|https:\/\/)/.test(subject)) return bad('VAPID_SUBJECT must start with mailto: or https://.');
      try { createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' }); } catch { return bad('The public phone-alert key is not a valid P-256 key.'); }
      return ok('Phone-alert keys are valid (checked on the server; no alert sent).');
    }
    case 'assistant': {
      const r = await call(`https://api.openai.com/v1/models/${encodeURIComponent(String(i.config.model))}`, { method: 'GET', headers: { Authorization: `Bearer ${env('OPENAI_API_KEY')}` } });
      if (r.status >= 300) return why('OpenAI', r.status);
      return ok(`OpenAI: the key works and model ${String(i.config.model)} is available.`);
    }
    case 'n8n': {
      const body = JSON.stringify({ id: `test-${Date.now()}`, type: 'connection.test' }), ts = String(Math.floor(Date.now() / 1000));
      const sig = createHmac('sha256', env('N8N_WEBHOOK_SECRET')).update(`${ts}.${body}`).digest('hex');
      const r = await call(env('N8N_WEBHOOK_URL'), { method: 'POST', body, timeoutMs: 6000, headers: { 'Content-Type': 'application/json', 'X-TCT-Timestamp': ts, 'X-TCT-Signature': sig } });
      if (r.status === 401) return bad('n8n refused the signature. The secret in n8n must match N8N_WEBHOOK_SECRET.');
      if (r.status === 404) return bad('n8n has no workflow at that address. Publish "TC Tacos: event receiver" and use its Production URL.');
      if (r.status >= 300) return why('n8n', r.status);
      return ok('n8n accepted a signed test event.');
    }
    default: return bad('This service has no connection test.');
  }
}

/** Never throws; timeouts and network failures become a failed result. */
export async function testConnection(i: Integration): Promise<TestResult> {
  if (!(TESTABLE as readonly string[]).includes(i.provider)) return bad('This service has no connection test.');
  if (i.missing.length) return bad(`Not configured. Still missing: ${i.missing.join(', ')}.`);
  try { return await run(i.provider, i); } catch (e) {
    const err = e as Error;
    if (err.name === 'TimeoutError' || err.name === 'AbortError') return bad('The service did not answer in time. Try again.');
    return bad('Could not reach the service. Check the address and try again.');
  }
}

/** Card wallets come through Stripe Checkout; PayPal brings PayPal and Venmo. */
export function walletStatus(stripe: Status, paypal: Status): { status: Status; message: string } {
  const best = (['live', 'connected', 'configured_unverified', 'failed', 'demo', 'not_configured'] as Status[]).find((s) => s === stripe || s === paypal) ?? 'not_configured';
  return { status: best, message: 'Apple Pay and Google Pay appear on the Stripe payment page when Stripe is on and wallets are enabled in the Stripe Dashboard; PayPal (and Venmo, in the US) appear when PayPal is on. Nothing to set here.' };
}
