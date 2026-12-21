/**
 * Payment providers behind one interface. TC Tacos receives the money:
 * Stripe uses direct charges on TC Tacos' connected account, with the
 * agency's commission as the application fee; PayPal pays TC Tacos' own
 * account and the commission is accrued in the ledger.
 *
 * Card details never touch this server: customers pay on the provider's page.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Queryable } from '../db/client.ts';
import { ApiError } from '../api/errors.ts';
import { paypalSandbox } from '../sandbox.ts';
import { call, env, integration, ProviderError } from './registry.ts';

export type ProviderName = 'stripe' | 'paypal' | 'simulated';
export interface CheckoutInput {
  paymentId: string; amountCents: number; commissionCents: number; description: string; customerEmail: string | null;
  successUrl: string; cancelUrl: string; expiresAt: string; language: 'en' | 'es';
}
export interface ProviderEvent {
  id: string; type: string; outcome: 'succeeded' | 'failed' | 'expired' | 'refunded' | 'needs_capture' | 'ignored';
  /** Our payment id (set as reference when the checkout was created). */
  paymentId: string | null;
  /** Provider's charge reference, needed for refunds. */
  reference: string | null; amountCents: number | null; reason?: string;
}
export interface PaymentProvider {
  name: ProviderName;
  /** True when the provider pays the commission out of the charge itself. */
  collectsCommission: boolean;
  createCheckout(i: CheckoutInput): Promise<{ url: string; reference: string }>;
  refund(i: { reference: string; amountCents: number; fullRefund: boolean; idempotencyKey: string }): Promise<{ reference: string }>;
  parseWebhook(raw: string, headers: Record<string, string | string[] | undefined>): Promise<ProviderEvent>;
  capture?(reference: string): Promise<ProviderEvent>;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);
const toCents = (v: unknown) => (typeof v === 'string' && /^\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : null);
const UUID = /^[0-9a-f-]{36}$/;
const ref = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : null);

export function verifyStripeSignature(raw: string, header: string, secret: string, now = Date.now()): boolean {
  const parts = header.split(',').map((p) => p.split('=', 2) as [string, string]);
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${raw}`).digest();
  return parts.some(([k, v]) => {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v)) return false;
    return timingSafeEqual(Buffer.from(v, 'hex'), expected);
  });
}
const badSignature = () => new ApiError('UNAUTHORIZED', 'The signature is not valid.', undefined, 'bad_signature');

function stripe(accountId: string): PaymentProvider {
  const request = async (path: string, form: Record<string, string>, key: string) => {
    const r = await call(`https://api.stripe.com/v1/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'Stripe-Account': accountId, 'Idempotency-Key': key, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });
    if (r.status >= 300) throw new ProviderError('Stripe', r.status, r.body?.error?.code);
    return r.body;
  };
  return {
    name: 'stripe', collectsCommission: true,
    async createCheckout(i) {
      const s = await request('checkout/sessions', {
        mode: 'payment', client_reference_id: i.paymentId, success_url: i.successUrl, cancel_url: i.cancelUrl, locale: i.language,
        expires_at: String(Math.floor(Math.max(Date.parse(i.expiresAt), Date.now() + 31 * 60_000) / 1000)),       // Stripe's minimum is 30 minutes
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(i.amountCents),
        'line_items[0][price_data][product_data][name]': i.description,
        'payment_intent_data[metadata][payment_id]': i.paymentId, 'metadata[payment_id]': i.paymentId,
        ...(i.commissionCents ? { 'payment_intent_data[application_fee_amount]': String(i.commissionCents) } : {}),
        ...(i.customerEmail ? { customer_email: i.customerEmail } : {}),
      }, `checkout-${i.paymentId}`);
      return { url: s.url, reference: s.id };
    },
    async refund(i) {
      const r = await request('refunds', { payment_intent: i.reference, amount: String(i.amountCents), refund_application_fee: String(i.fullRefund) }, i.idempotencyKey);
      return { reference: r.id };
    },
    async parseWebhook(raw, headers) {
      if (!verifyStripeSignature(raw, String(headers['stripe-signature'] ?? ''), env('STRIPE_WEBHOOK_SECRET'))) throw badSignature();
      const e = JSON.parse(raw);
      if (e.account && e.account !== accountId) return { id: e.id, type: e.type, outcome: 'ignored', paymentId: null, reference: null, amountCents: null, reason: 'other account' };
      const o = e.data?.object ?? {};
      const base = { id: String(e.id), type: String(e.type), paymentId: ref(o.metadata?.payment_id ?? o.client_reference_id) };
      switch (e.type) {
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded':
          return { ...base, outcome: o.payment_status === 'paid' ? 'succeeded' : 'ignored', reference: o.payment_intent ?? null, amountCents: o.amount_total ?? null };
        case 'checkout.session.async_payment_failed': return { ...base, outcome: 'failed', reference: null, amountCents: null, reason: 'The bank declined the payment.' };
        case 'checkout.session.expired': return { ...base, outcome: 'expired', reference: null, amountCents: null };
        case 'charge.refunded': return { ...base, outcome: 'refunded', reference: o.payment_intent ?? null, amountCents: o.amount_refunded ?? null };
        default: return { ...base, outcome: 'ignored', reference: null, amountCents: null };
      }
    },
  };
}

function paypal(sandbox: boolean): PaymentProvider {
  const base = sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  const token = async () => {
    const r = await call(`${base}/v1/oauth2/token`, {
      method: 'POST', body: 'grant_type=client_credentials',
      headers: { Authorization: `Basic ${Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (r.status >= 300) throw new ProviderError('PayPal', r.status, r.body?.error);
    return r.body.access_token as string;
  };
  const request = async (path: string, body: unknown, key?: string) => {
    const r = await call(`${base}${path}`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', ...(key ? { 'PayPal-Request-Id': key } : {}) },
    });
    if (r.status >= 300) throw new ProviderError('PayPal', r.status, r.body?.name);
    return r.body;
  };
  const fromCapture = (id: string, type: string, c: Record<string, any>): ProviderEvent => ({
    id, type, paymentId: ref(c.custom_id), reference: c.id ?? null, amountCents: toCents(c.amount?.value),
    outcome: c.status === 'COMPLETED' ? 'succeeded' : c.status === 'DECLINED' || c.status === 'FAILED' ? 'failed' : 'ignored',
  });
  return {
    name: 'paypal', collectsCommission: false,
    async createCheckout(i) {
      const o = await request('/v2/checkout/orders', {
        intent: 'CAPTURE',
        purchase_units: [{ custom_id: i.paymentId, description: i.description.slice(0, 127), amount: { currency_code: 'USD', value: dollars(i.amountCents) } }],
        payment_source: { paypal: { experience_context: {
          return_url: i.successUrl, cancel_url: i.cancelUrl, user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING',
          brand_name: 'TC Tacos Catering', locale: i.language === 'es' ? 'es-US' : 'en-US' } } },
      }, `order-${i.paymentId}`);
      const url = (o.links as { rel: string; href: string }[]).find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
      if (!url) throw new ProviderError('PayPal', 502, 'no approval link');
      return { url, reference: o.id };
    },
    async capture(reference) {
      const o = await request(`/v2/checkout/orders/${encodeURIComponent(reference)}/capture`, {}, `capture-${reference}`);
      const c = o.purchase_units?.[0]?.payments?.captures?.[0] ?? {};
      return fromCapture(`capture-${c.id ?? reference}`, 'order.captured', c);
    },
    async refund(i) {
      const r = await request(`/v2/payments/captures/${encodeURIComponent(i.reference)}/refund`, { amount: { currency_code: 'USD', value: dollars(i.amountCents) } }, i.idempotencyKey);
      return { reference: r.id };
    },
    async parseWebhook(raw, headers) {
      const h = (k: string) => String(headers[k] ?? '');
      const event = JSON.parse(raw);
      const v = await request('/v1/notifications/verify-webhook-signature', {
        auth_algo: h('paypal-auth-algo'), cert_url: h('paypal-cert-url'), transmission_id: h('paypal-transmission-id'), transmission_sig: h('paypal-transmission-sig'),
        transmission_time: h('paypal-transmission-time'), webhook_id: env('PAYPAL_WEBHOOK_ID'), webhook_event: event });
      if (v.verification_status !== 'SUCCESS') throw badSignature();
      const r = event.resource ?? {}, id = String(event.id), type = String(event.event_type);
      if (type === 'CHECKOUT.ORDER.APPROVED') return { id, type, outcome: 'needs_capture', paymentId: ref(r.purchase_units?.[0]?.custom_id), reference: r.id ?? null, amountCents: null };
      if (type === 'PAYMENT.CAPTURE.COMPLETED' || type === 'PAYMENT.CAPTURE.DENIED') return { ...fromCapture(id, type, r), outcome: type.endsWith('DENIED') ? 'failed' : 'succeeded' };
      if (type === 'PAYMENT.CAPTURE.REFUNDED') {
        const up = (r.links as { rel: string; href: string }[] | undefined)?.find((l) => l.rel === 'up')?.href;
        return { id, type, outcome: 'refunded', paymentId: ref(r.custom_id), reference: up?.split('/').pop() ?? null, amountCents: toCents(r.seller_payable_breakdown?.total_refunded_amount?.value) };
      }
      return { id, type, outcome: 'ignored', paymentId: null, reference: null, amountCents: null };
    },
  };
}

/** Demo only. Behaves like a provider, including a separate "page" to pay on; no money exists. */
const simulated: PaymentProvider = {
  name: 'simulated', collectsCommission: true,
  async createCheckout(i) { return { url: `/portal#/pay/${i.paymentId}`, reference: `sim_cs_${i.paymentId}` }; },
  async refund(i) { return { reference: `sim_re_${i.idempotencyKey}` }; },
  async parseWebhook() { throw badSignature(); },
};

export const OFFLINE = () => new ApiError('SERVICE_UNAVAILABLE', 'Online payment is not available yet. Tony will arrange the deposit with you.', undefined, 'payments_offline');

export async function providerByName(tx: Queryable, name: string): Promise<PaymentProvider> {
  if (name === 'simulated') return simulated;
  const i = await integration(tx, name);
  if (i.effective !== 'live') throw OFFLINE();
  if (name === 'stripe') return stripe(String(i.config.accountId));
  if (name === 'paypal') return paypal(paypalSandbox(i.config.environment));
  throw OFFLINE();
}
/** The provider used for new checkouts, or PAYMENTS_OFFLINE. */
export async function activeProvider(tx: Queryable): Promise<PaymentProvider> {
  const p = await integration(tx, 'payments');
  if (p.effective === 'simulated') return simulated;
  if (p.effective !== 'live') throw OFFLINE();
  return providerByName(tx, String(p.config.provider));
}
export async function paymentsReady(tx: Queryable): Promise<boolean> {
  try { await activeProvider(tx); return true; } catch { return false; }
}
