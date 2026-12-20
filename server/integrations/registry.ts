/**
 * External services: what each one needs and whether it can really run.
 * `effective` is 'live' only when the owner switched it on AND every
 * server setting exists. Nothing else in the code decides this.
 */
import type { Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';

export type Mode = 'disabled' | 'simulated' | 'live';
export interface Integration { provider: string; displayName: string; mode: Mode; effective: Mode; config: Record<string, unknown>; missing: string[]; configFields: string[]; notes: string | null }

/** Server settings (names only) and non-secret options editable in the Manager. */
export const REQUIREMENTS: Record<string, { env: string[]; config: string[] }> = {
  payments: { env: [], config: ['provider'] },
  stripe: { env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], config: ['accountId'] },
  paypal: { env: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID'], config: ['environment'] },
  email: { env: ['EMAIL_API_KEY', 'EMAIL_FROM'], config: ['replyTo'] },
  sms: { env: ['SMS_ACCOUNT_ID', 'SMS_API_KEY', 'SMS_FROM'], config: [] },
  web_push: { env: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'], config: [] },
  google_calendar: { env: ['GOOGLE_SERVICE_ACCOUNT_JSON'], config: ['calendarId'] },
  n8n: { env: ['N8N_WEBHOOK_URL', 'N8N_WEBHOOK_SECRET'], config: [] },
  assistant: { env: ['OPENAI_API_KEY'], config: ['model'] },
  ads: { env: [], config: ['googleTagId', 'metaPixelId'] },
  calendly: { env: [], config: [] },
};
const REQUIRED_CONFIG: Record<string, string[]> = { payments: ['provider'], stripe: ['accountId'], google_calendar: ['calendarId'], assistant: ['model'] };

export function describe(row: Pick<Row<'integration_settings'>, 'provider' | 'display_name' | 'mode' | 'config' | 'notes'>): Integration {
  const need = REQUIREMENTS[row.provider] ?? { env: [], config: [] };
  const config = (row.config ?? {}) as Record<string, unknown>;
  const missing = [...need.env.filter((k) => !process.env[k]), ...(REQUIRED_CONFIG[row.provider] ?? []).filter((k) => !config[k]).map((k) => `setting: ${k}`)];
  const mode = row.mode as Mode;
  return { provider: row.provider, displayName: row.display_name, mode, effective: mode === 'live' && missing.length ? 'disabled' : mode, config, missing, configFields: need.config, notes: row.notes };
}

export async function integration(tx: Queryable, provider: string): Promise<Integration> {
  const [row] = await tx.query<Row<'integration_settings'>>('select * from app.integration_settings where provider = $1', [provider]);
  return row ? describe(row) : { provider, displayName: provider, mode: 'disabled', effective: 'disabled', config: {}, missing: ['not set up'], configFields: [], notes: null };
}

/** Public tag IDs for ad measurement: live only, switched on by the owner, and only well-formed IDs. */
export async function adTags(tx: Queryable): Promise<{ google?: string; meta?: string } | null> {
  const i = await integration(tx, 'ads');
  if (i.effective !== 'live') return null;
  const google = String(i.config.googleTagId ?? ''), meta = String(i.config.metaPixelId ?? '');
  const out = { ...(/^(AW|G|GT)-[A-Z0-9]{4,20}$/.test(google) ? { google } : {}), ...(/^\d{8,20}$/.test(meta) ? { meta } : {}) };
  return Object.keys(out).length ? out : null;
}

/** Replaceable in tests so no test ever calls a real provider. */
let http: typeof fetch = (...a) => fetch(...a);
export const setHttp = (f: typeof fetch | null): void => { http = f ?? ((...a) => fetch(...a)); };
export async function call(url: string, init: RequestInit & { timeoutMs?: number }): Promise<{ status: number; body: Record<string, any> }> {
  const { timeoutMs = 10_000, ...rest } = init;
  const res = await http(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  return { status: res.status, body };
}
/** Provider answer without anything that could carry customer data or secrets. */
export class ProviderError extends Error {
  readonly retryable: boolean;
  constructor(provider: string, status: number, code?: unknown) {
    super(`${provider} answered ${status}${typeof code === 'string' ? ` (${code.slice(0, 80)})` : ''}`);
    this.retryable = status === 429 || status >= 500;
  }
}
export const env = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};
