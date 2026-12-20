/**
 * Regenerates server/db/database.types.ts from the migrations, using an
 * in-memory database. No hosted project needed:  npm run db:types
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPgliteDb, type Db } from './client.ts';
import { migrate } from './migrate.ts';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'database.types.ts');

interface Col { rel: string; kind: string; name: string; type: string; notnull: boolean; hasdefault: boolean; identity: string }

function tsType(pg: string): string {
  if (pg.endsWith('[]')) return `${tsType(pg.slice(0, -2))}[]`;
  if (/^(integer|bigint|smallint|numeric|real|double precision)/.test(pg)) return 'number';
  if (pg === 'boolean') return 'boolean';
  if (pg === 'jsonb' || pg === 'json') return 'Json';
  if (/^(tstzrange|inet)/.test(pg)) return 'unknown';
  return 'string';
}

export async function generateTypes(db: Db): Promise<string> {
  const cols = await db.query<Col>(
    `select c.relname as rel, c.relkind::text as kind, a.attname as name, format_type(a.atttypid, null) as type,
            a.attnotnull as notnull, a.atthasdef as hasdefault, a.attidentity::text as identity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
      where n.nspname = 'app' and c.relkind in ('r','v') and a.attnum > 0 and not a.attisdropped
      order by c.relname, a.attname`);
  const rels = new Map<string, Col[]>();
  for (const c of cols) rels.set(c.rel, [...(rels.get(c.rel) ?? []), c]);
  const block = (name: string, lines: string[]) => [`        ${name}: {`, ...lines.map((l) => `          ${l}`), '        }'];
  const table = (name: string, list: Col[]): string[] => {
    const t = (c: Col, nullable: boolean) => tsType(c.type) + (nullable ? ' | null' : '');
    const out = [`      ${name}: {`, ...block('Row', list.map((c) => `${c.name}: ${t(c, !c.notnull)}`))];
    if (list[0].kind === 'r') {
      out.push(...block('Insert', list.map((c) => (c.identity === 'a' ? `${c.name}?: never` : `${c.name}${c.notnull && !c.hasdefault && !c.identity ? '' : '?'}: ${t(c, !c.notnull)}`))));
      out.push(...block('Update', list.map((c) => (c.identity === 'a' ? `${c.name}?: never` : `${c.name}?: ${t(c, !c.notnull)}`))));
    }
    out.push('      }');
    return out;
  };
  const of = (kind: string) => [...rels].filter(([, l]) => l[0].kind === kind).flatMap(([n, l]) => table(n, l));
  return [
    '/**', ' * GENERATED from supabase/migrations by server/db/gen-types.ts (npm run db:types) - do not edit by hand.',
    ' * The database drivers return int8 as number, timestamptz as ISO strings', ' * and date as YYYY-MM-DD strings, matching these types (see server/db/client.ts).', ' */',
    'export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]', '',
    'export type Database = {', '  app: {', '    Tables: {', ...of('r'), '    }', '    Views: {', ...of('v'), '    }', '  }', '}', '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = await createPgliteDb();
  await migrate(db);
  writeFileSync(OUT, await generateTypes(db));
  await db.close();
  console.log('wrote server/db/database.types.ts');
}
