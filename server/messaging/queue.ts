/**
 * Queueing messages (app.notifications). Nothing is sent here: dispatch.ts
 * delivers later, so a slow or disconnected provider can never break a
 * booking. `dedupe_key` guarantees one message per person, reason and channel.
 */
import type { Queryable } from '../db/client.ts';
import { TEMPLATES, render, type Template, type TemplateKey, type Topic } from './templates.ts';

export type Channel = 'in_app' | 'email' | 'sms' | 'push';
export interface Person { customerId?: string; userId?: string; email: string | null; phone: string | null; language: 'en' | 'es' }

/** What people get unless they choose otherwise. Texts are opt-in. */
const DEFAULTS: Record<'customer' | 'team', Partial<Record<Channel, (t: Topic) => boolean>>> = {
  customer: { email: (t) => t !== 'marketing', sms: () => false },
  team: { push: () => true, email: () => false, sms: () => false },
};

export async function preferences(tx: Queryable, p: Pick<Person, 'customerId' | 'userId'>): Promise<{ topic: string; channel: Channel; enabled: boolean }[]> {
  return tx.query('select topic, channel, enabled from app.notification_preferences where customer_id is not distinct from $1::uuid and user_id is not distinct from $2::uuid', [p.customerId ?? null, p.userId ?? null]);
}
export function wants(prefs: { topic: string; channel: Channel; enabled: boolean }[], audience: 'customer' | 'team', channel: Channel, topic: Topic): boolean {
  if (channel === 'in_app') return audience === 'team';
  if (topic === 'account') return channel === 'email';                        // sign-in links always go out
  return prefs.find((x) => x.topic === topic && x.channel === channel)?.enabled ?? DEFAULTS[audience][channel]?.(topic) ?? false;
}

async function wording(tx: Queryable, key: TemplateKey): Promise<(Template & { enabled: boolean })> {
  const base: Template = TEMPLATES[key];
  const [o] = await tx.query<{ subject_en: string; subject_es: string; body_en: string; body_es: string; is_enabled: boolean }>('select * from app.message_templates where key = $1', [key]);
  return o ? { ...base, subject: { en: o.subject_en, es: o.subject_es }, body: { en: o.body_en, es: o.body_es }, enabled: o.is_enabled } : { ...base, enabled: true };
}

export interface QueueOptions {
  data: Record<string, string>; dedupe: string; bookingId?: string | null; requestId?: string | null; scheduledFor?: string;
  ids?: { request?: string | null; booking?: string | null; customer?: string | null };
}

export async function queueMessage(tx: Queryable, key: TemplateKey, to: Person, o: QueueOptions): Promise<number> {
  const t = await wording(tx, key);
  if (!t.enabled) return 0;
  const prefs = await preferences(tx, to);
  const audience = t.audience, lang = to.language;
  const channels = (['in_app', 'email', 'sms', 'push'] as Channel[]).filter((ch) => wants(prefs, audience, ch, t.topic)
    && (ch !== 'email' || to.email) && (ch !== 'sms' || (to.phone && (t.sms || audience === 'team'))));
  let n = 0;
  for (const ch of channels) {
    if (ch === 'push') {
      const [s] = await tx.query('select 1 from app.push_subscriptions where user_id = $1 limit 1', [to.userId]);
      if (!s) continue;
    }
    const body = ch === 'sms' && t.sms ? t.sms[lang] : t.body[lang];
    const link = t.link?.replace(/\{(request|booking|customer)\}/g, (_, k: 'request' | 'booking' | 'customer') => o.ids?.[k] ?? '') ?? null;
    const rows = await tx.query(
      `insert into app.notifications (recipient_type, user_id, customer_id, channel, template, topic, language, to_address, subject, body, link, booking_id, request_id, scheduled_for, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, coalesce($14::timestamptz, now()), $15)
       on conflict (dedupe_key) do nothing returning id`,
      [audience === 'team' ? 'user' : 'customer', to.userId ?? null, to.customerId ?? null, ch, key, t.topic, lang,
        ch === 'email' ? to.email : ch === 'sms' ? to.phone : null, render(t.subject[lang], o.data).slice(0, 300), render(body, o.data),
        link, o.bookingId ?? null, o.requestId ?? null, o.scheduledFor ?? null, `${key}:${o.dedupe}:${to.customerId ?? to.userId}:${ch}`]);
    n += rows.length;
  }
  return n;
}

export async function teamMembers(tx: Queryable): Promise<Person[]> {
  const rows = await tx.query<{ id: string; email: string; phone: string | null; lang: 'en' | 'es' }>(
    `select u.id, u.email, u.phone, s.default_language as lang from app.users u cross join app.business_settings s where u.role_code in ('owner','admin') and u.is_active`);
  return rows.map((r) => ({ userId: r.id, email: r.email, phone: r.phone, language: r.lang }));
}

/** Stop messages that no longer apply (event cancelled or moved). */
export async function cancelScheduled(tx: Queryable, bookingId: string): Promise<void> {
  await tx.query(`update app.notifications set status = 'cancelled', dedupe_key = dedupe_key || ':x' || left(id::text, 8)
    where booking_id = $1 and status = 'pending' and scheduled_for > now()`, [bookingId]);
}
