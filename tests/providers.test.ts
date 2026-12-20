/**
 * Provider readiness with SIMULATED answers only. No test reaches a real
 * provider: every request goes through setHttp. Passing here proves the
 * adapters handle success, refused keys, permission errors, timeouts and
 * retries; it is not a real connection.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createECDH } from 'node:crypto';
import { setHttp, ProviderError, type Integration } from '../server/integrations/registry.ts';
import { sendEmail, sendSms, deliverToN8n, syncCalendarEvent, signEvent } from '../server/integrations/outbound.ts';
import { testConnection, statusOf, walletStatus } from '../server/integrations/check.ts';

const saved = { ...process.env };
after(() => { process.env = saved; setHttp(null); });

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
Object.assign(process.env, {
  EMAIL_API_KEY: 're_fake_test', EMAIL_FROM: 'TC Tacos <hello@demo.tctacos.invalid>',
  SMS_ACCOUNT_ID: 'ACfake', SMS_API_KEY: 'fake', SMS_FROM: '+15095550100',
  N8N_WEBHOOK_URL: 'https://n8n.example.invalid/webhook/tc-tacos-events', N8N_WEBHOOK_SECRET: 'x'.repeat(64),
  STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_WEBHOOK_SECRET: 'whsec_fake',
  PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_WEBHOOK_ID: 'wh',
  OPENAI_API_KEY: 'sk-fake',
  GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@demo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
  VAPID_PUBLIC_KEY: ecdh.getPublicKey().toString('base64url'), VAPID_PRIVATE_KEY: ecdh.getPrivateKey().toString('base64url'), VAPID_SUBJECT: 'mailto:test@demo.tctacos.invalid',
});

const I = (provider: string, config: Record<string, unknown> = {}, mode: Integration['mode'] = 'disabled', missing: string[] = []): Integration =>
  ({ provider, displayName: provider, mode, effective: mode === 'live' && missing.length ? 'disabled' : mode, config, missing, configFields: [], notes: null });
type Answer = { status: number; body?: unknown } | 'timeout' | 'network';
/** Answers in order; records every request. */
function fake(...answers: Answer[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  setHttp(async (url, init) => {
    calls.push({ url: String(url), init: init! });
    const a = answers.length > 1 ? answers.shift()! : answers[0];
    if (a === 'timeout') { const e = new Error('timed out'); e.name = 'TimeoutError'; throw e; }
    if (a === 'network') throw new TypeError('fetch failed');
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status });
  });
  return calls;
}

// ------------------------------------------------------------ Twilio (texts)
test('twilio: success sends the right form and returns the message id', async () => {
  const calls = fake({ status: 201, body: { sid: 'SM123' } });
  assert.equal(await sendSms({ to: '(509) 555-0199', body: 'Hola' }), 'SM123');
  assert.match(calls[0].url, /Accounts\/ACfake\/Messages\.json$/);
  const form = new URLSearchParams(String(calls[0].init.body));
  assert.equal(form.get('To'), '+15095550199');
  assert.match(String((calls[0].init.headers as Record<string, string>).Authorization), /^Basic /);
});
test('twilio: refused key is not retried, server trouble is', async () => {
  fake({ status: 401, body: { code: 20003 } });
  await assert.rejects(sendSms({ to: '5095550199', body: 'x' }), (e: ProviderError) => e instanceof ProviderError && !e.retryable && /401/.test(e.message));
  fake({ status: 503 });
  await assert.rejects(sendSms({ to: '5095550199', body: 'x' }), (e: ProviderError) => e.retryable);
  fake({ status: 429 });
  await assert.rejects(sendSms({ to: '5095550199', body: 'x' }), (e: ProviderError) => e.retryable);
});
test('twilio: connection test reads the account only', async () => {
  const calls = fake({ status: 200, body: { status: 'active', type: 'Full' } });
  const r = await testConnection(I('sms'));
  assert.equal(r.ok, true); assert.equal(calls[0].init.method, 'GET'); assert.doesNotMatch(calls[0].url, /Messages/);
  fake({ status: 200, body: { status: 'suspended' } });
  assert.equal((await testConnection(I('sms'))).ok, false);
  fake({ status: 401 });
  assert.match((await testConnection(I('sms'))).message, /refused the key/);
});

// ------------------------------------------------------------ Resend (email)
test('email: success, idempotency key, refused key', async () => {
  const calls = fake({ status: 200, body: { id: 'em_1' } });
  assert.equal(await sendEmail(I('email', { replyTo: 'r@demo.tctacos.invalid' }), { to: 'a@demo.tctacos.invalid', subject: 's', body: 'b', key: 'k1' }), 'em_1');
  assert.equal((calls[0].init.headers as Record<string, string>)['Idempotency-Key'], 'k1');
  assert.equal(JSON.parse(String(calls[0].init.body)).reply_to, 'r@demo.tctacos.invalid');
  fake({ status: 403, body: { name: 'invalid_access' } });
  await assert.rejects(sendEmail(I('email'), { to: 'a@x.invalid', subject: 's', body: 'b', key: 'k2' }), (e: ProviderError) => !e.retryable);
});
test('email: connection test checks the sending domain', async () => {
  fake({ status: 200, body: { data: [{ name: 'demo.tctacos.invalid', status: 'verified' }] } });
  assert.equal((await testConnection(I('email'))).ok, true);
  fake({ status: 200, body: { data: [{ name: 'demo.tctacos.invalid', status: 'pending' }] } });
  assert.match((await testConnection(I('email'))).message, /DNS/);
  fake({ status: 200, body: { data: [] } });
  assert.equal((await testConnection(I('email'))).ok, false);
  fake({ status: 401, body: { name: 'restricted_api_key' } });
  assert.equal((await testConnection(I('email'))).ok, true, 'a sending-only key is accepted');
});

// ------------------------------------------------------------ Google Calendar
test('google calendar: token, update-or-create, removal and permission errors', async () => {
  const cal = I('google_calendar', { calendarId: 'tony@example.invalid' });
  let calls = fake({ status: 200, body: { access_token: 'ya29.fake' } }, { status: 404 }, { status: 200, body: { id: 'x' } });
  const id = await syncCalendarEvent(cal, { bookingId: 'b1', title: 't', description: 'd', location: 'l', startsAt: '2027-06-01T17:00:00-07:00', endsAt: '2027-06-01T20:00:00-07:00' });
  assert.match(id, /^tct[0-9a-f]{40}$/);
  assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token');
  assert.deepEqual(calls.slice(1).map((c) => c.init.method), ['PUT', 'POST'], 'missing event is created');
  calls = fake({ status: 200, body: { access_token: 'ya29.fake' } }, { status: 410 });
  assert.equal(await syncCalendarEvent(cal, { bookingId: 'b1', remove: true }), id, 'already gone counts as removed');
  fake({ status: 200, body: { access_token: 'ya29.fake' } }, { status: 403, body: { error: { status: 'PERMISSION_DENIED' } } });
  await assert.rejects(syncCalendarEvent(cal, { bookingId: 'b2', title: 't', description: 'd', location: 'l', startsAt: 'a', endsAt: 'b' }), /403/);
  fake({ status: 400, body: { error: 'invalid_grant' } });
  await assert.rejects(syncCalendarEvent(cal, { bookingId: 'b3', remove: true }), /invalid_grant/);
});
test('google calendar: connection test explains an unshared calendar', async () => {
  const cal = I('google_calendar', { calendarId: 'tony@example.invalid' });
  fake({ status: 200, body: { access_token: 'ya29.fake' } }, { status: 200, body: { kind: 'calendar#events' } });
  assert.equal((await testConnection(cal)).ok, true);
  fake({ status: 200, body: { access_token: 'ya29.fake' } }, { status: 404 });
  assert.match((await testConnection(cal)).message, /Share the calendar/);
  fake({ status: 401, body: { error: 'invalid_client' } });
  assert.match((await testConnection(cal)).message, /refused the service account/);
});

// ------------------------------------------------------------ OpenAI
test('openai: connection test checks key and model without asking a question', async () => {
  const calls = fake({ status: 200, body: { id: 'gpt-test' } });
  assert.equal((await testConnection(I('assistant', { model: 'gpt-test' }))).ok, true);
  assert.equal(calls[0].init.method, 'GET'); assert.match(calls[0].url, /\/v1\/models\/gpt-test$/);
  fake({ status: 401 }); assert.match((await testConnection(I('assistant', { model: 'gpt-test' }))).message, /refused/);
  fake({ status: 404 }); assert.match((await testConnection(I('assistant', { model: 'nope' }))).message, /404/);
  fake({ status: 429 }); assert.match((await testConnection(I('assistant', { model: 'gpt-test' }))).message, /limiting/);
});

// ------------------------------------------------------------ payments
test('stripe and paypal: connection tests read only and report sandbox', async () => {
  let calls = fake({ status: 200, body: { id: 'acct_1', charges_enabled: true } });
  let r = await testConnection(I('stripe', { accountId: 'acct_1' }));
  assert.equal(r.ok, true); assert.equal(r.sandbox, true); assert.equal(calls[0].init.method, 'GET');
  fake({ status: 200, body: { id: 'acct_1', charges_enabled: false } });
  assert.match((await testConnection(I('stripe', { accountId: 'acct_1' }))).message, /onboarding/);
  fake({ status: 403 }); assert.match((await testConnection(I('stripe', { accountId: 'acct_1' }))).message, /permission/);
  calls = fake({ status: 200, body: { access_token: 'A21' } });
  r = await testConnection(I('paypal', { environment: 'sandbox' }));
  assert.equal(r.ok, true); assert.equal(r.sandbox, true); assert.match(calls[0].url, /sandbox\.paypal\.com/);
  fake({ status: 401 }); assert.equal((await testConnection(I('paypal', { environment: 'live' }))).ok, false);
});

// ------------------------------------------------------------ n8n
test('n8n: signed delivery that the receiver can check; refusals surface', async () => {
  const calls = fake({ status: 202, body: { ok: true } });
  await deliverToN8n({ id: 'e1', type: 'payment.succeeded' });
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-TCT-Signature'], signEvent(String(calls[0].init.body), h['X-TCT-Timestamp']));
  assert.ok(Math.abs(Date.now() / 1000 - Number(h['X-TCT-Timestamp'])) < 5);
  fake({ status: 401 }); await assert.rejects(deliverToN8n({ id: 'e2' }), (e: ProviderError) => !e.retryable);
  fake({ status: 502 }); await assert.rejects(deliverToN8n({ id: 'e3' }), (e: ProviderError) => e.retryable);
  fake({ status: 401 }); assert.match((await testConnection(I('n8n'))).message, /signature/);
  fake({ status: 404 }); assert.match((await testConnection(I('n8n'))).message, /Publish/);
});

// ------------------------------------------------------------ timeouts, network, recovery
test('timeouts and network failures become a failed test, then recover', async () => {
  fake('timeout'); assert.match((await testConnection(I('assistant', { model: 'm' }))).message, /did not answer in time/);
  fake('network'); assert.match((await testConnection(I('sms'))).message, /Could not reach/);
  fake({ status: 200, body: { status: 'active' } }); assert.equal((await testConnection(I('sms'))).ok, true);
  fake('timeout'); await assert.rejects(sendSms({ to: '5095550199', body: 'x' }), { name: 'TimeoutError' });
});
test('phone alert keys are checked on the server without sending', async () => {
  const calls = fake({ status: 500 });
  assert.equal((await testConnection(I('web_push'))).ok, true);
  assert.equal(calls.length, 0, 'no network call');
  const keep = process.env.VAPID_PUBLIC_KEY; process.env.VAPID_PUBLIC_KEY = 'short';
  assert.equal((await testConnection(I('web_push'))).ok, false);
  process.env.VAPID_PUBLIC_KEY = keep;
});

// ------------------------------------------------------------ statuses
test('status: six honest states; simulated never shows as connected', () => {
  const at = new Date().toISOString();
  assert.equal(statusOf(I('sms', {}, 'disabled', ['SMS_API_KEY'])), 'not_configured');
  assert.equal(statusOf(I('sms', {}, 'simulated')), 'demo');
  assert.equal(statusOf(I('sms', { lastTest: { ok: true, at, message: '' } }, 'simulated')), 'demo');
  assert.equal(statusOf(I('sms')), 'configured_unverified');
  assert.equal(statusOf(I('sms', { lastTest: { ok: false, at, message: '' } })), 'failed');
  assert.equal(statusOf(I('sms', { lastTest: { ok: true, at, message: '' } })), 'connected');
  assert.equal(statusOf(I('sms', { lastTest: { ok: true, at, message: '' } }, 'live')), 'live');
  assert.equal(statusOf(I('sms', { lastTest: { ok: true, at, message: '' } }, 'live', ['SMS_FROM'])), 'not_configured');
  assert.equal(statusOf(I('ads')), 'not_configured', 'nothing entered');
  assert.equal(statusOf(I('ads', { googleTagId: 'G-ABC1234' })), 'configured_unverified');
  assert.equal(walletStatus('not_configured', 'demo').status, 'demo');
  assert.equal(walletStatus('live', 'not_configured').status, 'live');
});
test('a test with missing settings never calls the provider', async () => {
  const calls = fake({ status: 200 });
  const r = await testConnection(I('stripe', {}, 'disabled', ['STRIPE_SECRET_KEY']));
  assert.equal(r.ok, false); assert.match(r.message, /Not configured/); assert.equal(calls.length, 0);
});
