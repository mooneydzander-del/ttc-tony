// Every t('…') in the Manager and agency apps needs a Spanish entry in manager/es.js.
import { readFileSync, existsSync } from 'node:fs';
const src = ['manager/app.js', 'manager/settings.js', 'manager/ui.js', 'manager/statement.js', 'agency/app.js'].map((f) => readFileSync(f, 'utf8')).join('\n');
const used = new Set([...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'")));
const window = {};
if (existsSync('manager/es.js')) new Function('window', readFileSync('manager/es.js', 'utf8'))(window);
const es = window.TCM_ES ?? {};
const missing = [...used].filter((k) => !(k in es));
const holes = [...used].filter((k) => es[k] && [...k.matchAll(/\{\w+\}/g)].some((m) => !es[k].includes(m[0])));
console.log(missing.length ? `Missing Spanish (${missing.length}):\n${missing.join('\n')}` : `Spanish complete: ${used.size} texts.`);
if (holes.length) console.log(`Lost {placeholders}:\n${holes.join('\n')}`);
process.exitCode = missing.length || holes.length ? 1 : 0;
