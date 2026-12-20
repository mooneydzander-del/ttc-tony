/** Email (Resend), texts (Twilio), n8n event delivery and Google Calendar. */
import { createHash, createHmac, sign } from 'node:crypto';
import { call, env, ProviderError, type Integration } from './registry.ts';

export async function sendEmail(i: Integration, m: { to: string; subject: string; body: string; key: string }): Promise<string> {
  const r = await call('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env('EMAIL_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.key },
    body: JSON.stringify({ from: env('EMAIL_FROM'), to: [m.to], subject: m.subject, text: m.body, ...(i.config.replyTo ? { reply_to: i.config.replyTo } : {}) }),
  });
  if (r.status >= 300) throw new ProviderError('Email', r.status, r.body?.name);
  return String(r.body.id ?? '');
}

export async function sendSms(m: { to: string; body: string }): Promise<string> {
  const account = env('SMS_ACCOUNT_ID'), digits = m.to.replace(/\D/g, '');
  const r = await call(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(account)}/Messages.json`, {
    method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${account}:${env('SMS_API_KEY')}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ From: env('SMS_FROM'), To: digits.length === 10 ? `+1${digits}` : `+${digits}`, Body: m.body }).toString(),
  });
  if (r.status >= 300) throw new ProviderError('SMS', r.status, String(r.body?.code ?? ''));
  return String(r.body.sid ?? '');
}

/** Signed so n8n can reject anything that did not come from this server. */
export const signEvent = (body: string, timestamp: string): string => createHmac('sha256', env('N8N_WEBHOOK_SECRET')).update(`${timestamp}.${body}`).digest('hex');
export async function deliverToN8n(event: object): Promise<void> {
  const body = JSON.stringify(event), ts = String(Math.floor(Date.now() / 1000));
  const r = await call(env('N8N_WEBHOOK_URL'), { method: 'POST', body, timeoutMs: 6000, headers: { 'Content-Type': 'application/json', 'X-TCT-Timestamp': ts, 'X-TCT-Signature': signEvent(body, ts) } });
  if (r.status >= 300) throw new ProviderError('n8n', r.status);
}

// ------------------------------------------------------------ Google Calendar (service account)
export interface CalendarEvent { bookingId: string; title: string; description: string; location: string; startsAt: string; endsAt: string }
const b64 = (s: string) => Buffer.from(s).toString('base64url');

export async function googleToken(): Promise<string> {
  const sa = JSON.parse(env('GOOGLE_SERVICE_ACCOUNT_JSON')) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))}`;
  const jwt = `${head}.${sign('RSA-SHA256', Buffer.from(head), sa.private_key).toString('base64url')}`;
  const r = await call('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }).toString() });
  if (r.status >= 300) throw new ProviderError('Google', r.status, r.body?.error);
  return String(r.body.access_token);
}
/** Deterministic id: syncing twice updates the same event. */
export const calendarEventId = (bookingId: string): string => `tct${createHash('sha256').update(bookingId).digest('hex').slice(0, 40)}`;

export async function syncCalendarEvent(i: Integration, e: CalendarEvent | { bookingId: string; remove: true }): Promise<string> {
  const id = calendarEventId(e.bookingId), headers = { Authorization: `Bearer ${await googleToken()}`, 'Content-Type': 'application/json' };
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(String(i.config.calendarId))}/events`;
  if ('remove' in e) {
    const r = await call(`${base}/${id}`, { method: 'DELETE', headers });
    if (r.status >= 300 && r.status !== 404 && r.status !== 410) throw new ProviderError('Google Calendar', r.status);
    return id;
  }
  const body = JSON.stringify({ id, status: 'confirmed', summary: e.title, description: e.description, location: e.location, start: { dateTime: e.startsAt, timeZone: 'America/Los_Angeles' }, end: { dateTime: e.endsAt, timeZone: 'America/Los_Angeles' } });
  let r = await call(`${base}/${id}`, { method: 'PUT', headers, body });
  if (r.status === 404) r = await call(base, { method: 'POST', headers, body });
  if (r.status >= 300) throw new ProviderError('Google Calendar', r.status, r.body?.error?.status);
  return id;
}
