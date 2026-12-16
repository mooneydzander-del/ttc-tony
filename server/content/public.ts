/**
 * Published website content — the read path for anonymous visitors.
 *
 * Runs as the database role `site_visitor` (migration 0009): it can
 * read public columns only, and Row Level Security shows it published
 * rows only. So even a mistake in this query cannot return drafts,
 * disabled items, private settings or customer data.
 */
import type { Db } from '../db/client.ts';
import { withVisitor } from '../auth/authz.ts';
import { ApiError } from '../api/errors.ts';

export interface LocalizedText { en: string; es: string }
export const OPERATING_STATUSES = ['accepting', 'approval_required', 'limited', 'paused', 'closed'] as const;
export type OperatingStatus = (typeof OPERATING_STATUSES)[number];
export const ANNOUNCEMENT_TYPES = ['closure', 'vacation', 'holiday_hours', 'promotion', 'notice'] as const;
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number];
export interface BusinessHours { day: number; opens: string; closes: string }

export interface PublicContent {
  version: 1;
  generatedAt: string;
  business: {
    name: string; timezone: string; currency: string; serviceArea: string[]; depositCents: number;
    email: string | null; phone: string | null; instagram: string | null; facebook: string | null;
    /** null = not confirmed by TC Tacos. */
    hours: BusinessHours[] | null;
    /** General booking status. Never a statement about a specific date. */
    status: { state: OperatingStatus; message: LocalizedText | null; resumesOn: string | null };
  };
  menu: {
    categories: { id: string; name: LocalizedText; blurb: LocalizedText | null }[];
    items: {
      id: string; category: string; name: LocalizedText; description: LocalizedText | null; ingredients: LocalizedText | null;
      dietary: string[]; cateringEligible: boolean; image: { base: string; alt: LocalizedText | null } | null;
    }[];
  };
  packages: {
    id: string; order: number; featured: boolean; startingPriceCents: number; name: LocalizedText; idealFor: LocalizedText | null;
    included: { id: string; title: LocalizedText; body: LocalizedText | null }[];
  }[];
  addOns: { id: string; name: LocalizedText; description: LocalizedText | null; pricingUnit: string; priceCents: number | null }[];
  faq: { id: string; category: string; event: string | null; home: number | null; chatLink: boolean; q: LocalizedText; a: LocalizedText }[];
  announcements: {
    id: string; type: AnnouncementType; title: LocalizedText; message: LocalizedText; startsAt: string | null; endsAt: string | null;
    cta: { label: LocalizedText; href: string } | null;
  }[];
}

/** {en, es} from a column pair; null when there is no English text. */
const pair = (col: string) => `case when ${col}_en is not null then jsonb_build_object('en', ${col}_en, 'es', coalesce(${col}_es, ${col}_en)) end`;
const utc = (col: string) => `to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const list = (item: string, from: string, order: string) =>
  `(select coalesce(jsonb_agg(${item} order by ${order}), '[]'::jsonb) from ${from})`;

const INCLUDED = list(
  `jsonb_build_object('id', coalesce(n.slug, n.id::text), 'title', ${pair('n.label')}, 'body', ${pair('n.body')})`,
  'app.package_inclusions n where n.package_id = p.id', 'n.sort_order, n.id');

// One round trip. Timestamps are formatted as UTC so JSON matches the drivers.
const CONTENT_SQL = `select jsonb_build_object(
  'version', 1,
  'generatedAt', ${utc('now()')},
  'business', (select jsonb_build_object(
      'name', business_name, 'timezone', timezone, 'currency', currency, 'serviceArea', to_jsonb(service_area),
      'depositCents', deposit_cents, 'email', public_email, 'phone', public_phone, 'instagram', instagram_url,
      'facebook', facebook_url, 'hours', business_hours,
      'status', jsonb_build_object('state', operating_status, 'message', ${pair('status_message')}, 'resumesOn', status_resumes_on))
    from app.business_settings where id),
  'menu', jsonb_build_object(
    'categories', ${list(`jsonb_build_object('id', slug, 'name', ${pair('name')}, 'blurb', ${pair('blurb')})`, 'app.menu_categories', 'sort_order, slug')},
    'items', ${list(`jsonb_build_object('id', i.slug, 'category', c.slug, 'name', ${pair('i.name')}, 'description', ${pair('i.description')},
        'ingredients', ${pair('i.ingredients')}, 'dietary', to_jsonb(i.dietary_labels), 'cateringEligible', i.catering_eligible,
        'image', case when i.image_base is not null then jsonb_build_object('base', i.image_base, 'alt', ${pair('i.image_alt')}) end)`,
      'app.menu_items i join app.menu_categories c on c.id = i.category_id', 'i.sort_order, i.slug')}),
  'packages', ${list(`jsonb_build_object('id', p.slug, 'order', p.sort_order, 'featured', p.is_featured, 'startingPriceCents', p.starting_price_cents,
      'name', ${pair('p.name')}, 'idealFor', ${pair('p.ideal_for')}, 'included', ${INCLUDED})`,
    'app.packages p', 'p.sort_order, p.slug')},
  'addOns', ${list(`jsonb_build_object('id', slug, 'name', ${pair('name')}, 'description', ${pair('description')}, 'pricingUnit', pricing_unit, 'priceCents', price_cents)`,
    'app.add_ons', 'sort_order, slug')},
  'faq', ${list(`jsonb_build_object('id', slug, 'category', category, 'event', event_slug, 'home', home_order, 'chatLink', show_chat, 'q', ${pair('question')}, 'a', ${pair('answer')})`,
    'app.faq_items', 'sort_order, slug')},
  'announcements', ${list(`jsonb_build_object('id', id, 'type', type, 'title', ${pair('title')}, 'message', ${pair('message')},
      'startsAt', ${utc('starts_at')}, 'endsAt', ${utc('ends_at')},
      'cta', case when cta_url is not null then jsonb_build_object('label', ${pair('cta_label')}, 'href', cta_url) end)`,
    'app.announcements', 'starts_at nulls first, id')}
) as content`;

const ready = new WeakSet<Db>();

/**
 * A database without its first content load would look like "everything
 * was unpublished". Refuse instead, so the site keeps its fallback.
 */
async function assertContentLoaded(db: Db): Promise<void> {
  if (ready.has(db)) return;
  const [row] = await db.query<{ ok: boolean }>(
    `select exists (select 1 from app.menu_items) and exists (select 1 from app.packages) and exists (select 1 from app.faq_items) as ok`);
  if (!row?.ok) throw new ApiError('SERVICE_UNAVAILABLE', 'Website content has not been loaded yet.', undefined, 'content_not_loaded');
  ready.add(db);
}

export async function getPublicContent(db: Db): Promise<PublicContent> {
  await assertContentLoaded(db);
  const [row] = await withVisitor(db, (tx) => tx.query<{ content: PublicContent }>(CONTENT_SQL));
  if (!row?.content?.business) throw new ApiError('SERVICE_UNAVAILABLE', 'Website content is unavailable.', undefined, 'content_not_loaded');
  return row.content;
}
