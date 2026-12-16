/**
 * First content load: data/*.js -> database.
 *
 * data/menu.js, packages.js, faq.js and business.js hold the verified
 * starting content. They load a new database once and stay in the site
 * as its fallback. From then on the database is the authority (it is
 * what the website shows and what the Manager edits), so running this
 * again never overwrites a record.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import type { Db } from './client.ts';

type L = { en: string; es: string };
interface MenuData {
  categories: { id: string; name: L; blurb?: L }[];
  items: { id: string; category: string; name: L; description?: L; ingredients?: L | null;
           dietary: string[]; cateringEligible: boolean; image?: { base: string; alt: L } | null }[];
}
interface PackageData {
  packages: { id: string; order: number; featured: boolean; startingPrice: number; name: L; idealFor?: L }[];
  included: { id: string; title: L; body: L }[];
}
interface FaqData {
  items: { id: string; category: string; q: L; a: L; home?: number; event?: string; chatLink?: boolean }[];
}
interface BusinessData { instagram: string; facebook: string }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function loadSiteData(): { menu: MenuData; packages: PackageData; faq: FaqData; business: BusinessData } {
  const sandbox = { window: {} as Record<string, unknown> };
  vm.createContext(sandbox);
  for (const f of ['data/menu.js', 'data/packages.js', 'data/faq.js', 'data/business.js']) vm.runInContext(readFileSync(join(ROOT, f), 'utf8'), sandbox, { filename: f });
  return {
    menu: sandbox.window.TC_MENU as MenuData, packages: sandbox.window.TC_PACKAGES as PackageData,
    faq: sandbox.window.TC_FAQ as FaqData, business: sandbox.window.TC_BUSINESS as BusinessData,
  };
}

/** Whole dollars from data/packages.js -> integer cents. */
export const dollarsToCents = (d: number): number => {
  if (!Number.isFinite(d) || d < 0) throw new Error(`Invalid price: ${d}`);
  return Math.round(d * 100);
};

/** SQL literal for repo-controlled values (standard_conforming_strings = on). */
export function lit(v: string | number | boolean | null | string[]): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') {
    if (!Number.isSafeInteger(v)) throw new Error(`Not an integer: ${v}`);
    return String(v);
  }
  if (Array.isArray(v)) return v.length ? `array[${v.map(lit).join(',')}]::text[]` : "'{}'::text[]";
  if (v.includes('\u0000')) throw new Error('NUL byte in catalog text');
  return "'" + v.replace(/'/g, "''") + "'";
}

const row = (...values: (string | number | boolean | null | undefined | string[])[]) => values.map((x) => lit(x ?? null)).join(', ');

/**
 * The first content load as one SQL script: insert-only, safe to repeat.
 *
 * The database is the authority once loaded. Records that already exist
 * keep every value the Manager may have changed; only fields that are
 * still empty (added by migration 0009) are filled in. Nothing is
 * overwritten or deleted. Used by `db:seed-catalog` and printable for
 * hosted databases with `node server/db/cli.ts catalog-sql`.
 */
export function catalogSql(): string {
  const { menu, packages, faq, business } = loadSiteData();
  const out: string[] = [];
  out.push(`update app.business_settings set instagram_url = coalesce(instagram_url, ${lit(business.instagram)}), facebook_url = coalesce(facebook_url, ${lit(business.facebook)})
  where id and (instagram_url is null or facebook_url is null);`);
  menu.categories.forEach((x, i) => out.push(
    `insert into app.menu_categories (slug, name_en, name_es, blurb_en, blurb_es, sort_order) values (${row(x.id, x.name.en, x.name.es, x.blurb?.en, x.blurb?.es, i + 1)})
  on conflict (slug) do nothing;`));
  menu.items.forEach((it, i) => out.push(
    `insert into app.menu_items (category_id, slug, name_en, name_es, description_en, description_es, ingredients_en, ingredients_es, dietary_labels, catering_eligible, image_base, image_alt_en, image_alt_es, sort_order)
  select id, ${row(it.id, it.name.en, it.name.es, it.description?.en, it.description?.es, it.ingredients?.en, it.ingredients?.es, it.dietary, it.cateringEligible, it.image?.base, it.image?.alt.en, it.image?.alt.es, i + 1)}
    from app.menu_categories where slug = ${lit(it.category)}
  on conflict (slug) do nothing;`,
    `update app.menu_items set image_alt_en = ${lit(it.image?.alt.en ?? null)}, image_alt_es = ${lit(it.image?.alt.es ?? null)} where slug = ${lit(it.id)} and image_alt_en is null and image_alt_es is null;`));
  for (const p of packages.packages) {
    const slug = lit(p.id);
    out.push(
    `insert into app.packages (slug, name_en, name_es, ideal_for_en, ideal_for_es, starting_price_cents, is_featured, sort_order) values (${row(p.id, p.name.en, p.name.es, p.idealFor?.en, p.idealFor?.es, dollarsToCents(p.startingPrice), p.featured, p.order)})
  on conflict (slug) do nothing;`);
    // Inclusions loaded before 0009 have no slug or body yet; their label held the deposit as fixed text.
    for (const inc of packages.included) {
      const old = inc.title.en.replace('{deposit}', '$200');
      out.push(`update app.package_inclusions set slug = ${lit(inc.id)}, label_en = ${lit(inc.title.en)}, label_es = ${lit(inc.title.es)}, body_en = ${lit(inc.body.en)}, body_es = ${lit(inc.body.es)}
  where package_id = (select id from app.packages where slug = ${slug}) and slug is null and label_en = ${lit(old)};`);
    }
    out.push(`insert into app.package_inclusions (package_id, slug, label_en, label_es, body_en, body_es, sort_order)
  select p.id, x.* from app.packages p, (values
    ${packages.included.map((inc, i) => `(${row(inc.id, inc.title.en, inc.title.es, inc.body.en, inc.body.es, i + 1)})`).join(',\n    ')}) as x
  where p.slug = ${slug} and not exists (select 1 from app.package_inclusions n where n.package_id = p.id);`);
  }
  faq.items.forEach((q, i) => out.push(
    `insert into app.faq_items (slug, category, event_slug, question_en, question_es, answer_en, answer_es, home_order, show_chat, sort_order, is_published) values (${row(q.id, q.category, q.event, q.q.en, q.q.es, q.a.en, q.a.es, q.home, q.chatLink ?? false, i + 1, true)})
  on conflict (slug) do nothing;`));
  return out.join('\n');
}

export async function seedCatalog(db: Db) {
  const { menu, packages, faq } = loadSiteData();
  await db.exec(`begin;\nselect set_config('app.actor_type', 'system', true), set_config('app.request_id', 'seed-catalog', true);\n${catalogSql()}\ncommit;`)
    .catch(async (err) => { await db.exec('rollback;').catch(() => {}); throw err; });
  return { categories: menu.categories.length, items: menu.items.length, packages: packages.packages.length, faqs: faq.items.length };
}
