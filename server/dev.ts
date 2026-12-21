/**
 * Local website + API, demo environment only.
 *
 *   npm run dev            http://localhost:3457
 *
 * Serves the static site the way Vercel does (clean URLs) and runs the
 * API router against the local demo database (.local/pgdata-demo).
 * It never uses DATABASE_URL, so it cannot touch a hosted database.
 *
 * `npm run dev:sandbox` (--sandbox) instead runs the provider sandbox on
 * .local/pgdata-sandbox with Stripe test / PayPal sandbox keys: see server/sandbox.ts.
 * Set up once: APP_ENV=demo npm run db:migrate, db:init-env,
 * db:seed-catalog, demo:provision.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPgliteDb } from './db/client.ts';
import { useDatabase } from './env.ts';
import router from './api/router.ts';
import { enterSandbox, SANDBOX_DB, SANDBOX_PORT } from './sandbox.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SANDBOX = process.argv.includes('--sandbox');
const PORT = Number(process.env.PORT ?? (SANDBOX ? SANDBOX_PORT : 3457));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};
// Only what is public in production
const PUBLIC = /^\/(assets|public|data|catering|manager|agency)\/|^\/[\w-]+\.(html|js|css|svg|xml|txt|ico)$/;

if (SANDBOX) {
  const removed = enterSandbox(ROOT);
  if (!existsSync(join(ROOT, '.local', SANDBOX_DB))) { console.error('No sandbox database yet. Run: npm run sandbox:setup'); process.exit(2); }
  if (removed.length) console.log(`Sandbox: ignoring ${removed.join(', ')} (messages stay in the outbox).`);
} else {
  process.env.APP_ENV = 'demo';
}
process.env.APP_ORIGINS = `http://localhost:${PORT}`;
useDatabase(await createPgliteDb(join(ROOT, '.local', SANDBOX ? SANDBOX_DB : 'pgdata-demo')));

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  if (path === '/api' || path.startsWith('/api/')) { void router(req, res); return; }
  const folder = path === '/' || /^\/(manager|agency)\/?$/.test(path);
  const wanted = folder ? `${path.replace(/\/$/, '')}/index.html` : extname(path) ? path : `${path}.html`;
  const file = normalize(join(ROOT, wanted));
  const ok = PUBLIC.test(wanted) && file.startsWith(ROOT + sep) && existsSync(file) && statSync(file).isFile();
  res.statusCode = ok ? 200 : 404;
  res.setHeader('Content-Type', TYPES[ok ? extname(file) : '.html'] ?? 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  if (wanted === '/manager/sw.js') res.setHeader('Service-Worker-Allowed', '/manager');
  res.end(readFileSync(ok ? file : join(ROOT, '404.html')));
}).listen(PORT, 'localhost', () => console.log(`TC Tacos (${SANDBOX ? 'provider sandbox: test keys only' : 'demo'}) on http://localhost:${PORT}`));
