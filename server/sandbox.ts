/**
 * Provider sandbox: test real Stripe test mode / PayPal sandbox payments safely.
 *
 *   npm run sandbox:setup     once: local database .local/pgdata-sandbox, stamped 'live'
 *   npm run dev:sandbox       http://localhost:3458
 *
 * Why a separate local database: the demo database refuses live connections
 * and the live database must never hold test payments. The sandbox is a third,
 * throwaway, local-only database. It never uses DATABASE_URL.
 *
 * Keys come from .local/sandbox.env (git-ignored). Guards:
 *   - Stripe keys must be test keys (sk_test_ / rk_test_), never live.
 *   - PayPal always calls the sandbox API, whatever the Manager setting says.
 *   - Email, texts, phone notifications, Google Calendar, n8n and OpenAI settings
 *     are removed, so nothing reaches a real person or calendar: messages stay
 *     in the outbox.
 */
import { join } from 'node:path';
import { loadEnvFile } from './env.ts';

export const SANDBOX_DB = 'pgdata-sandbox';
export const SANDBOX_PORT = 3458;
const NO_OUTSIDE_CONTACT = [
  'EMAIL_API_KEY', 'EMAIL_FROM', 'SMS_ACCOUNT_ID', 'SMS_API_KEY', 'SMS_FROM',
  'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'GOOGLE_SERVICE_ACCOUNT_JSON',
  'N8N_WEBHOOK_URL', 'N8N_WEBHOOK_SECRET', 'OPENAI_API_KEY',
];

/** Problems that make the sandbox unsafe; empty when it may start. */
export function sandboxProblems(env: NodeJS.ProcessEnv): string[] {
  const out: string[] = [];
  if (env.DATABASE_URL) out.push('DATABASE_URL is set: the sandbox only uses its own local database. Unset it.');
  const sk = env.STRIPE_SECRET_KEY ?? '';
  if (sk && !/^(sk|rk)_test_/.test(sk)) out.push('STRIPE_SECRET_KEY is not a test key (sk_test_…). Live keys are refused.');
  return out;
}

/** Prepare process.env for the sandbox. Throws when it would be unsafe. Returns what was removed. */
export function enterSandbox(root: string): string[] {
  loadEnvFile(join(root, '.local', 'sandbox.env'));
  const problems = sandboxProblems(process.env);
  if (problems.length) throw new Error(`Sandbox refused:\n- ${problems.join('\n- ')}`);
  const removed = NO_OUTSIDE_CONTACT.filter((k) => process.env[k] !== undefined);
  for (const k of NO_OUTSIDE_CONTACT) delete process.env[k];
  process.env.APP_ENV = 'live';
  process.env.PAYPAL_FORCE_SANDBOX = '1';
  process.env.TCT_SANDBOX = '1';
  return removed;
}

/** PayPal must use its sandbox API: in the sandbox always, otherwise unless set to live. */
export const paypalSandbox = (environment: unknown): boolean => process.env.PAYPAL_FORCE_SANDBOX === '1' || environment !== 'live';
