/**
 * Website content management — SERVER-SIDE ONLY.
 *
 * Used by /api/admin/content and /api/admin/settings today and by the
 * TC Tacos Manager app later. Every function checks the permission,
 * validates input, and runs as the signed-in user under Row Level
 * Security; audit triggers record who changed what.
 *
 *   listContent(db, p)                          everything, published or not
 *   createContent(db, p, type, values)          new records start unpublished
 *   changeContent(db, p, type, id, { values?, published? })
 *   setPublished(db, p, type, id, on)           publish / unpublish / enable / disable
 *   updatePackagePrice(db, p, id, cents)
 *   deleteAnnouncement(db, p, id)
 *   readBusinessSettings / updateBusinessSettings(db, p, patch)
 *   setOperatingStatus(db, p, input)
 */
import type { Db, Queryable } from '../db/client.ts';
import { getBusinessSettings, insertRow, listRows, requireById, updateById, type IdTable, type Insert, type Row, type Update } from '../db/tables.ts';
import { requirePermission, withPrincipal, type Principal } from '../auth/authz.ts';
import { ApiError, type FieldIssue } from '../api/errors.ts';
import { parse, v, type Validator } from '../api/validate.ts';
import { ANNOUNCEMENT_TYPES, OPERATING_STATUSES, type BusinessHours } from './public.ts';

// ---------------------------------------------------------------- field rules
const slug = () => v.string({ min: 1, max: 80, pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/ });
const text = (max: number) => v.string({ min: 1, max });
const maybe = (max: number) => v.nullable(text(max));
const order = () => v.integer({ min: 0, max: 10_000 });
/** $1 to $100,000. */
const price = () => v.cents({ min: 100, max: 10_000_000 });
/** A page on this site, an anchor, or an https link — nothing else. */
const HREF = /^(\/(?![/\\])[^\s"'<>\\]*|#[A-Za-z][A-Za-z0-9_-]*|https:\/\/[^\s"'<>\\]+)$/;

interface Field { column: string; check: Validator<unknown>; required: boolean }
const f = (column: string, check: Validator<unknown>, required = false): Field => ({ column, check, required });

interface ContentType {
  table: IdTable;
  create: boolean;
  /** What "published" means for this type. */
  publish: { column: string; on: unknown; off: unknown };
  fields: Record<string, Field>;
}

const active = { column: 'is_active', on: true, off: false };

const CONTENT = {
  menu_category: {
    table: 'menu_categories', create: false, publish: active,
    fields: {
      nameEn: f('name_en', text(80)), nameEs: f('name_es', text(80)),
      blurbEn: f('blurb_en', maybe(300)), blurbEs: f('blurb_es', maybe(300)), sortOrder: f('sort_order', order()),
    },
  },
  menu_item: {
    table: 'menu_items', create: true, publish: active,
    fields: {
      slug: f('slug', slug(), true), categoryId: f('category_id', v.uuid(), true),
      nameEn: f('name_en', text(80), true), nameEs: f('name_es', text(80), true),
      descriptionEn: f('description_en', maybe(400)), descriptionEs: f('description_es', maybe(400)),
      ingredientsEn: f('ingredients_en', maybe(400)), ingredientsEs: f('ingredients_es', maybe(400)),
      cateringEligible: f('catering_eligible', v.boolean()),
      // Photos deployed with the site. Uploads from the Manager come later.
      imageBase: f('image_base', v.nullable(v.string({ max: 120, pattern: /^assets\/(menu|photos)\/[a-z0-9-]+$/ }))),
      imageAltEn: f('image_alt_en', maybe(200)), imageAltEs: f('image_alt_es', maybe(200)), sortOrder: f('sort_order', order()),
    },
  },
  package: {
    table: 'packages', create: false, publish: active,
    fields: {
      nameEn: f('name_en', text(80)), nameEs: f('name_es', text(80)),
      idealForEn: f('ideal_for_en', maybe(300)), idealForEs: f('ideal_for_es', maybe(300)),
      startingPriceCents: f('starting_price_cents', price()), isFeatured: f('is_featured', v.boolean()), sortOrder: f('sort_order', order()),
    },
  },
  add_on: {
    // On the website only once TC Tacos has approved it.
    table: 'add_ons', create: true, publish: { column: 'is_approved', on: true, off: false },
    fields: {
      slug: f('slug', slug(), true), nameEn: f('name_en', text(80), true), nameEs: f('name_es', text(80), true),
      descriptionEn: f('description_en', maybe(400)), descriptionEs: f('description_es', maybe(400)),
      pricingUnit: f('pricing_unit', v.oneOf(['flat', 'per_guest', 'per_hour', 'quoted'])), priceCents: f('price_cents', v.nullable(price())),
      sortOrder: f('sort_order', order()),
    },
  },
  faq: {
    table: 'faq_items', create: true, publish: { column: 'is_published', on: true, off: false },
    fields: {
      slug: f('slug', slug(), true), category: f('category', v.oneOf(['booking', 'pricing', 'food', 'service', 'events']), true),
      eventSlug: f('event_slug', v.nullable(slug())),
      questionEn: f('question_en', text(300), true), questionEs: f('question_es', text(300), true),
      answerEn: f('answer_en', text(2000), true), answerEs: f('answer_es', text(2000), true),
      homeOrder: f('home_order', v.nullable(v.integer({ min: 1, max: 100 }))), showChat: f('show_chat', v.boolean()), sortOrder: f('sort_order', order()),
    },
  },
  announcement: {
    table: 'announcements', create: true, publish: { column: 'status', on: 'published', off: 'draft' },
    fields: {
      type: f('type', v.oneOf(ANNOUNCEMENT_TYPES)),
      titleEn: f('title_en', maybe(120)), titleEs: f('title_es', maybe(120)),
      messageEn: f('message_en', maybe(500)), messageEs: f('message_es', maybe(500)),
      startsAt: f('starts_at', v.nullable(v.instant())), endsAt: f('ends_at', v.nullable(v.instant())),
      ctaLabelEn: f('cta_label_en', maybe(40)), ctaLabelEs: f('cta_label_es', maybe(40)),
      ctaUrl: f('cta_url', v.nullable(v.string({ max: 500, pattern: HREF }))),
    },
  },
} as const satisfies Record<string, ContentType>;

export type ContentTypeName = keyof typeof CONTENT;
export const CONTENT_TYPES = Object.keys(CONTENT) as ContentTypeName[];
type AnyRow = Row<IdTable>;
type Columns = Record<string, unknown>;

const badInput = (issues: FieldIssue[]) => new ApiError('VALIDATION_ERROR', 'Some details need fixing.', issues);

function contentType(name: ContentTypeName): ContentType {
  if (!Object.hasOwn(CONTENT, name)) throw badInput([{ field: 'type', issue: `must be one of: ${CONTENT_TYPES.join(', ')}` }]);
  return CONTENT[name];
}

/** Validate API field names and values, and map them to columns. */
function toColumns(fields: Record<string, Field>, input: unknown, creating = false): Columns {
  const shape: Record<string, Validator<unknown>> = {};
  for (const [name, field] of Object.entries(fields)) {
    if (!creating && name === 'slug') continue;          // ids never change: links depend on them
    shape[name] = creating && field.required ? field.check : v.optional(field.check);
  }
  const values = parse(v.object(shape), input) as Columns;
  if (!Object.keys(values).length) throw badInput([{ field: '(body)', issue: 'has nothing to change' }]);
  return Object.fromEntries(Object.entries(values).map(([k, val]) => [fields[k].column, val]));
}

/** Rules that span fields, with clear messages (the database enforces them too). */
function checkWhole(name: ContentTypeName, row: Columns): void {
  const issues: FieldIssue[] = [];
  const has = (c: string) => row[c] !== null && row[c] !== undefined;
  const time = (c: string) => Date.parse(String(row[c]));
  if (name === 'announcement') {
    if (has('starts_at') && has('ends_at') && time('starts_at') >= time('ends_at')) issues.push({ field: 'endsAt', issue: 'must be after the start' });
    const cta = ['cta_label_en', 'cta_label_es', 'cta_url'].filter(has).length;
    if (cta !== 0 && cta !== 3) issues.push({ field: 'ctaUrl', issue: 'a button needs English text, Spanish text and a link' });
    if (row.status === 'published') {
      for (const [col, field] of [['title_en', 'titleEn'], ['title_es', 'titleEs'], ['message_en', 'messageEn'], ['message_es', 'messageEs']]) {
        if (!has(col)) issues.push({ field, issue: 'is required before publishing' });
      }
    }
  }
  if (name === 'add_on' && row.pricing_unit === 'quoted' && has('price_cents')) {
    issues.push({ field: 'priceCents', issue: 'must be empty when priced in the quote' });
  }
  if (issues.length) throw badInput(issues);
}

async function manage<T>(db: Db, p: Principal, fn: (tx: Queryable) => Promise<T>, requestId?: string): Promise<T> {
  requirePermission(p, 'content.manage');
  return withPrincipal(db, p, fn, requestId);
}

// ---------------------------------------------------------------- content
/** Everything, including drafts and disabled records. */
export function listContent(db: Db, p: Principal, requestId?: string) {
  return manage(db, p, async (tx) => ({
    menuCategories: await listRows(tx, 'menu_categories', { orderBy: 'sort_order', limit: 500 }),
    menuItems: await listRows(tx, 'menu_items', { orderBy: 'sort_order', limit: 500 }),
    packages: await listRows(tx, 'packages', { orderBy: 'sort_order', limit: 500 }),
    packageInclusions: await listRows(tx, 'package_inclusions', { orderBy: 'sort_order', limit: 500 }),
    addOns: await listRows(tx, 'add_ons', { orderBy: 'sort_order', limit: 500 }),
    faq: await listRows(tx, 'faq_items', { orderBy: 'sort_order', limit: 500 }),
    announcements: await listRows(tx, 'announcements', { orderBy: 'created_at', direction: 'desc', limit: 500 }),
  }), requestId);
}

/** New records start unpublished. */
export function createContent(db: Db, p: Principal, name: ContentTypeName, input: unknown, requestId?: string): Promise<AnyRow> {
  return manage(db, p, async (tx) => {
    const type = contentType(name);
    if (!type.create) throw badInput([{ field: 'type', issue: 'cannot be added here' }]);
    const row = { ...toColumns(type.fields, input, true), [type.publish.column]: type.publish.off };
    checkWhole(name, row);
    return await insertRow(tx, type.table, row as unknown as Insert<IdTable>) as AnyRow;
  }, requestId);
}

/** Edit and/or publish in one transaction: both happen or neither does. */
export function changeContent(db: Db, p: Principal, name: ContentTypeName, id: string,
  change: { values?: unknown; published?: boolean }, requestId?: string): Promise<AnyRow> {
  return manage(db, p, async (tx) => {
    const type = contentType(name);
    const columns: Columns = change.values === undefined ? {} : toColumns(type.fields, change.values);
    if (change.published !== undefined) columns[type.publish.column] = parse(v.boolean(), change.published) ? type.publish.on : type.publish.off;
    if (!Object.keys(columns).length) throw badInput([{ field: '(body)', issue: 'send values and/or published' }]);
    const rowId = parse(v.uuid(), id);
    checkWhole(name, { ...(await requireById(tx, type.table, rowId) as Columns), ...columns });
    const updated = await updateById(tx, type.table, rowId, columns as Update<IdTable>);
    if (!updated) throw new ApiError('NOT_FOUND', 'That record was not found.');
    return updated as AnyRow;
  }, requestId);
}

/** Publish / unpublish, enable / disable. Visible on the website within about a minute. */
export function setPublished(db: Db, p: Principal, name: ContentTypeName, id: string, published: boolean, requestId?: string): Promise<AnyRow> {
  return changeContent(db, p, name, id, { published }, requestId);
}

export function updatePackagePrice(db: Db, p: Principal, id: string, startingPriceCents: number, requestId?: string): Promise<AnyRow> {
  return changeContent(db, p, 'package', id, { values: { startingPriceCents } }, requestId);
}

/** Announcements are the one record worth deleting; everything else is unpublished. */
export function deleteAnnouncement(db: Db, p: Principal, id: string, requestId?: string): Promise<void> {
  return manage(db, p, async (tx) => {
    const rows = await tx.query('delete from app.announcements where id = $1 returning id', [parse(v.uuid(), id)]);
    if (!rows.length) throw new ApiError('NOT_FOUND', 'That record was not found.');
  }, requestId);
}

// ---------------------------------------------------------------- business settings
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const hoursRow = v.object({ day: v.integer({ min: 0, max: 6 }), opens: v.string({ pattern: TIME }), closes: v.string({ pattern: TIME }) });

const SETTINGS: Record<string, Field> = {
  publicEmail: f('public_email', v.nullable(v.email())),
  publicPhone: f('public_phone', v.nullable(v.phone())),
  instagramUrl: f('instagram_url', v.nullable(v.string({ max: 200, pattern: /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_./-]+$/ }))),
  facebookUrl: f('facebook_url', v.nullable(v.string({ max: 200, pattern: /^https:\/\/(www\.)?facebook\.com\/[A-Za-z0-9_./-]+$/ }))),
  serviceArea: f('service_area', v.array(text(60), { max: 12 })),
  depositCents: f('deposit_cents', price()),
  businessHours: f('business_hours', v.nullable(v.array(hoursRow, { max: 21 }))),
};

async function manageSettings<T>(db: Db, p: Principal, fn: (tx: Queryable) => Promise<T>, requestId?: string): Promise<T> {
  requirePermission(p, 'settings.manage');
  return withPrincipal(db, p, fn, requestId);
}

export function readBusinessSettings(db: Db, p: Principal, requestId?: string): Promise<Row<'business_settings'>> {
  return manageSettings(db, p, getBusinessSettings, requestId);
}

/** `columns` keys come from SETTINGS / setOperatingStatus, never from user input. */
async function writeSettings(tx: Queryable, columns: Columns): Promise<Row<'business_settings'>> {
  const keys = Object.keys(columns);
  const rows = await tx.query<Row<'business_settings'>>(
    `update app.business_settings set ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} where id returning *`,
    keys.map((k) => (k === 'business_hours' && columns[k] !== null ? JSON.stringify(columns[k]) : columns[k])));
  if (!rows[0]) throw new ApiError('FORBIDDEN', "You don't have access to that.", undefined, 'not_permitted');
  return rows[0];
}

export function updateBusinessSettings(db: Db, p: Principal, input: unknown, requestId?: string): Promise<Row<'business_settings'>> {
  return manageSettings(db, p, async (tx) => {
    const columns = toColumns(SETTINGS, input);
    const issues: FieldIssue[] = [];
    if (Array.isArray(columns.service_area) && !columns.service_area.length) issues.push({ field: 'serviceArea', issue: 'needs at least one city' });
    (columns.business_hours as BusinessHours[] | null | undefined)?.forEach((h, i) => {
      if (h.opens >= h.closes) issues.push({ field: `businessHours[${i}].closes`, issue: 'must be after the opening time' });
    });
    if (issues.length) throw badInput(issues);
    return writeSettings(tx, columns);
  }, requestId);
}

const statusInput = v.object({
  status: v.oneOf(OPERATING_STATUSES),
  messageEn: v.optional(v.nullable(text(400))),
  messageEs: v.optional(v.nullable(text(400))),
  resumesOn: v.optional(v.nullable(v.date())),
});

/** Replaces the whole status: wording or a date left out is cleared, so old text never lingers. */
export function setOperatingStatus(db: Db, p: Principal, input: unknown, requestId?: string): Promise<Row<'business_settings'>> {
  return manageSettings(db, p, async (tx) => {
    const s = parse(statusInput, input);
    if (!s.messageEn !== !s.messageEs) {
      throw badInput([{ field: s.messageEn ? 'messageEs' : 'messageEn', issue: 'write the message in English and Spanish' }]);
    }
    if (s.resumesOn && s.status !== 'paused' && s.status !== 'closed') {
      throw badInput([{ field: 'resumesOn', issue: 'only applies while paused or closed' }]);
    }
    return writeSettings(tx, {
      operating_status: s.status, status_message_en: s.messageEn ?? null, status_message_es: s.messageEs ?? null, status_resumes_on: s.resumesOn ?? null,
    });
  }, requestId);
}
