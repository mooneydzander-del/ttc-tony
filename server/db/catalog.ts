/**
 * Catalog sync: data/menu.js + data/packages.js -> database.
 *
 * The website still renders from those files (the single source of
 * verified menu/package facts). This keeps the database copy identical
 * so the future Manager and booking flow read the same records.
 * Idempotent: safe to run any number of times.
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
           dietary: string[]; cateringEligible: boolean; image?: { base: string } }[];
}
interface PackageData {
  packages: { id: string; order: number; featured: boolean; startingPrice: number; name: L; idealFor?: L }[];
  included: { id: string; title: L }[];
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function loadSiteData(): { menu: MenuData; packages: PackageData } {
  const sandbox = { window: {} as Record<string, unknown> };
  vm.createContext(sandbox);
  for (const f of ['data/menu.js', 'data/packages.js']) vm.runInContext(readFileSync(join(ROOT, f), 'utf8'), sandbox, { filename: f });
  return { menu: sandbox.window.TC_MENU as MenuData, packages: sandbox.window.TC_PACKAGES as PackageData };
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

/**
 * The whole catalog as one idempotent SQL script (upserts by slug).
 * Used by `db:seed-catalog` and printable for hosted databases with
 * `node server/db/cli.ts catalog-sql`.
 */
export function catalogSql(): string {
  const { menu, packages } = loadSiteData();
  const out: string[] = [];
  menu.categories.forEach((c, i) => out.push(
    `insert into app.menu_categories (slug, name_en, name_es, blurb_en, blurb_es, sort_order) values (${[c.id, c.name.en, c.name.es, c.blurb?.en ?? null, c.blurb?.es ?? null, i + 1].map(lit).join(', ')})
  on conflict (slug) do update set name_en = excluded.name_en, name_es = excluded.name_es, blurb_en = excluded.blurb_en,
    blurb_es = excluded.blurb_es, sort_order = excluded.sort_order, is_active = true;`));
  menu.items.forEach((it, i) => out.push(
    `insert into app.menu_items (category_id, slug, name_en, name_es, description_en, description_es, ingredients_en, ingredients_es, dietary_labels, catering_eligible, image_base, sort_order)
  select id, ${[it.id, it.name.en, it.name.es, it.description?.en ?? null, it.description?.es ?? null, it.ingredients?.en ?? null, it.ingredients?.es ?? null, it.dietary, it.cateringEligible, it.image?.base ?? null, i + 1].map(lit).join(', ')}
    from app.menu_categories where slug = ${lit(it.category)}
  on conflict (slug) do update set category_id = excluded.category_id, name_en = excluded.name_en, name_es = excluded.name_es,
    description_en = excluded.description_en, description_es = excluded.description_es, ingredients_en = excluded.ingredients_en,
    ingredients_es = excluded.ingredients_es, dietary_labels = excluded.dietary_labels, catering_eligible = excluded.catering_eligible,
    image_base = excluded.image_base, sort_order = excluded.sort_order, is_active = true;`));
  for (const p of packages.packages) {
    out.push(
    `insert into app.packages (slug, name_en, name_es, ideal_for_en, ideal_for_es, starting_price_cents, is_featured, sort_order) values (${[p.id, p.name.en, p.name.es, p.idealFor?.en ?? null, p.idealFor?.es ?? null, dollarsToCents(p.startingPrice), p.featured, p.order].map(lit).join(', ')})
  on conflict (slug) do update set name_en = excluded.name_en, name_es = excluded.name_es, ideal_for_en = excluded.ideal_for_en,
    ideal_for_es = excluded.ideal_for_es, starting_price_cents = excluded.starting_price_cents, is_featured = excluded.is_featured,
    sort_order = excluded.sort_order, is_active = true;`,
    `delete from app.package_inclusions where package_id = (select id from app.packages where slug = ${lit(p.id)});`);
    packages.included.forEach((inc, i) => out.push(
    `insert into app.package_inclusions (package_id, label_en, label_es, sort_order) select id, ${[inc.title.en, inc.title.es, i + 1].map(lit).join(', ')} from app.packages where slug = ${lit(p.id)};`));
  }
  return out.join('\n');
}

export async function seedCatalog(db: Db) {
  const { menu, packages } = loadSiteData();
  await db.exec(`begin;\nselect set_config('app.actor_type', 'system', true), set_config('app.request_id', 'seed-catalog', true);\n${catalogSql()}\ncommit;`)
    .catch(async (err) => { await db.exec('rollback;').catch(() => {}); throw err; });
  return { categories: menu.categories.length, items: menu.items.length, packages: packages.packages.length,
           inclusions: packages.packages.length * packages.included.length };
}
