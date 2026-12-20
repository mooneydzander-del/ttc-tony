/**
 * Pricing engine. Pure: the same inputs always give the same lines.
 *
 * Verified starting prices come from app.packages. Everything else
 * (guest pricing, travel, weekends, tax, fees) applies only through an
 * ACTIVE row in app.pricing_rules, which TC Tacos switches on. With no
 * active rules the result is the package starting price and says so.
 *
 * Order: package + guests + surcharges + add-ons = subtotal
 *        - discounts  + travel and fees  + tax = total
 */
import type { Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';
import { weekday } from './time.ts';

export type Rule = Row<'pricing_rules'>;
export type Promotion = Row<'promotions'>;
export type LineKind = 'package' | 'guests' | 'surcharge' | 'add_on' | 'discount' | 'travel' | 'fee' | 'tax' | 'adjustment';

export interface PriceInput {
  packageSlug: string | null;
  guestCount: number | null;
  eventDate: string | null;
  city: string | null;
  durationMinutes: number | null;
  addOns: string[];
  promoCode?: string | null;
}
export interface Catalog { packages: Row<'packages'>[]; addOns: Row<'add_ons'>[]; rules: Rule[]; promotions: Promotion[]; depositCents: number }
export interface PriceLine {
  kind: LineKind; description: { en: string; es: string }; quantity: number; unitPriceCents: number; lineTotalCents: number;
  packageId?: string; addOnId?: string;
}
export interface PriceResult {
  lines: PriceLine[]; subtotalCents: number; discountCents: number; feeCents: number; taxCents: number; totalCents: number; depositCents: number;
  promotionId: string | null;
  /** Why the final price can still change. Codes, translated by the UI. */
  open: ('guests' | 'add_ons' | 'promo' | 'review')[];
}

const matches = (r: Rule, i: PriceInput, packageId: string | null): boolean => {
  if (r.package_id && r.package_id !== packageId) return false;
  if (r.min_guests !== null && (i.guestCount ?? 0) < r.min_guests) return false;
  if (r.max_guests !== null && (i.guestCount ?? 0) > r.max_guests) return false;
  if ((r.valid_from || r.valid_to) && !i.eventDate) return false;
  if (r.valid_from && i.eventDate! < r.valid_from) return false;
  if (r.valid_to && i.eventDate! > r.valid_to) return false;
  const c = r.conditions as { days?: unknown; cities?: unknown };
  if (Array.isArray(c.days) && (!i.eventDate || !c.days.includes(weekday(i.eventDate)))) return false;
  if (Array.isArray(c.cities) && !c.cities.some((x) => String(x).toLowerCase() === (i.city ?? '').trim().toLowerCase())) return false;
  return true;
};
const valueOf = (r: Pick<Rule, 'amount_cents' | 'percent_bps'>, base: number) =>
  Math.abs(r.amount_cents ?? Math.round((base * (r.percent_bps ?? 0)) / 10_000));
const label = (r: Rule) => ({ en: r.label_en ?? r.name, es: r.label_es ?? r.label_en ?? r.name });

export function promotionProblem(p: Promotion | undefined, today: string, subtotal: number, packageId: string | null, used = 0): string | null {
  if (!p || !p.is_active) return 'not_found';
  if (p.starts_on && today < p.starts_on) return 'not_started';
  if (p.ends_on && today > p.ends_on) return 'ended';
  if (p.package_id && p.package_id !== packageId) return 'other_package';
  if (p.min_subtotal_cents !== null && subtotal < p.min_subtotal_cents) return 'below_minimum';
  if (p.max_redemptions !== null && used >= p.max_redemptions) return 'used_up';
  return null;
}

export function priceEvent(input: PriceInput, catalog: Catalog, today: string, promoUses: Record<string, number> = {}): PriceResult {
  const open = new Set<PriceResult['open'][number]>(['review']);
  const lines: PriceLine[] = [];
  const add = (kind: LineKind, description: PriceLine['description'], cents: number, quantity = 1, extra: Partial<PriceLine> = {}) => {
    if (cents > 0 && quantity > 0) lines.push({ kind, description, quantity, unitPriceCents: cents, lineTotalCents: cents * quantity, ...extra });
  };
  const sum = (...kinds: LineKind[]) => lines.filter((l) => kinds.includes(l.kind)).reduce((a, l) => a + l.lineTotalCents, 0);
  const pack = catalog.packages.find((p) => p.slug === input.packageSlug && p.is_active) ?? null;
  const rules = catalog.rules.filter((r) => r.is_active && matches(r, input, pack?.id ?? null)).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
  const of = (...types: string[]) => rules.filter((r) => types.includes(r.rule_type));

  if (pack) {
    const override = of('package_base').find((r) => r.amount_cents !== null && r.package_id === pack.id);
    add('package', { en: pack.name_en, es: pack.name_es }, override?.amount_cents ?? pack.starting_price_cents, 1, { packageId: pack.id });
  }
  const guestRules = of('guest_count');
  if (!guestRules.length) open.add('guests');
  for (const r of guestRules) {
    const over = Number((r.conditions as { per_guest_over?: unknown }).per_guest_over);
    if (Number.isInteger(over) && over >= 0) add('guests', label(r), r.amount_cents ?? 0, Math.max(0, (input.guestCount ?? 0) - over));
    else add('guests', label(r), valueOf(r, sum('package')));
  }
  for (const r of of('date', 'day_of_week')) add('surcharge', label(r), valueOf(r, sum('package', 'guests')));
  for (const slug of new Set(input.addOns)) {
    const a = catalog.addOns.find((x) => x.slug === slug && x.is_approved && x.is_active);
    if (!a) continue;
    if (a.price_cents === null) { open.add('add_ons'); continue; }
    const qty = a.pricing_unit === 'per_guest' ? input.guestCount ?? 0 : a.pricing_unit === 'per_hour' ? Math.ceil((input.durationMinutes ?? 0) / 60) : 1;
    if (!qty) { open.add('add_ons'); continue; }
    add('add_on', { en: a.name_en, es: a.name_es }, a.price_cents, qty, { addOnId: a.id });
  }
  const subtotal = sum('package', 'guests', 'surcharge', 'add_on');

  let left = subtotal;
  const discount = (d: PriceLine['description'], cents: number) => { const v = Math.min(left, cents); left -= v; add('discount', d, v); };
  for (const r of of('discount')) discount(label(r), valueOf(r, subtotal));
  let promotionId: string | null = null;
  if (input.promoCode) {
    const p = catalog.promotions.find((x) => x.code === input.promoCode!.trim().toUpperCase());
    if (promotionProblem(p, today, subtotal, pack?.id ?? null, p ? promoUses[p.id] ?? 0 : 0)) open.add('promo');
    else { discount({ en: p!.name_en, es: p!.name_es }, valueOf(p!, subtotal)); promotionId = p!.id; }
  }
  const discountCents = sum('discount');
  for (const r of of('travel')) add('travel', label(r), valueOf(r, subtotal - discountCents));
  for (const r of of('fee')) add('fee', label(r), valueOf(r, subtotal - discountCents));
  const feeCents = sum('travel', 'fee');
  for (const r of of('tax')) add('tax', label(r), valueOf(r, subtotal - discountCents + feeCents));
  const taxCents = sum('tax');
  const totalCents = subtotal - discountCents + feeCents + taxCents;
  return { lines, subtotalCents: subtotal, discountCents, feeCents, taxCents, totalCents, depositCents: Math.min(catalog.depositCents, totalCents), promotionId, open: [...open] };
}

/** Totals of hand-edited quote lines (Tony can change any line). */
export function totalLines(lines: { kind: LineKind; quantity: number; unitPriceCents: number }[], depositCents: number) {
  const sum = (kinds: LineKind[]) => lines.filter((l) => kinds.includes(l.kind)).reduce((a, l) => a + l.quantity * l.unitPriceCents, 0);
  const subtotalCents = sum(['package', 'guests', 'surcharge', 'add_on', 'adjustment']);
  const discountCents = sum(['discount']), feeCents = sum(['travel', 'fee']), taxCents = sum(['tax']);
  const totalCents = subtotalCents - discountCents + feeCents + taxCents;
  return { subtotalCents, discountCents, feeCents, taxCents, totalCents, depositCents: Math.min(depositCents, Math.max(0, totalCents)) };
}

export async function loadCatalog(tx: Queryable): Promise<Catalog> {
  const [{ deposit_cents }] = await tx.query<{ deposit_cents: number }>('select deposit_cents from app.business_settings where id');
  return {
    packages: await tx.query('select * from app.packages order by sort_order'),
    addOns: await tx.query('select * from app.add_ons order by sort_order'),
    rules: await tx.query('select * from app.pricing_rules where is_active order by priority'),
    promotions: await tx.query('select * from app.promotions where is_active'),
    depositCents: deposit_cents,
  };
}
export async function promotionUses(tx: Queryable): Promise<Record<string, number>> {
  const rows = await tx.query<{ id: string; n: number }>(`select promotion_id as id, count(*)::int as n from app.quotes where status = 'accepted' and promotion_id is not null group by 1`);
  return Object.fromEntries(rows.map((r) => [r.id, r.n]));
}
