#!/usr/bin/env node
/**
 * Read-only check of a hosted DEMO deployment (the protected platform preview).
 *
 *   node scripts/hosted-check.mjs https://<preview-address>
 *
 * Optional, never printed:
 *   VERCEL_BYPASS     a Protection Bypass for Automation value the owner created in Vercel
 *                     (without it, a protected preview answers 401 and only that is reported)
 *   AUTOMATION_SECRET defaults to .local/automation-secrets.demo.json
 *
 * It signs in as nobody, books nothing, sends nothing and changes no data:
 * health, content, availability, assistant questions, and the automation
 * endpoint's read-only "status" job (plus one call with a wrong secret,
 * which must be refused). It refuses to run against the production site.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] || process.env.HOSTED_URL || '').replace(/\/+$/, '');
if (!/^(https:\/\/[a-z0-9.-]+|http:\/\/localhost:\d+)$/i.test(base)) { console.error('Give the preview address, e.g. node scripts/hosted-check.mjs https://example.vercel.app'); process.exit(2); }
if (/^https:\/\/(ttc-tony\.vercel\.app|www\.)/i.test(base)) { console.error('Refused: this script is for the demo preview, not production.'); process.exit(2); }

const secretsFile = join(ROOT, '.local', 'automation-secrets.demo.json');
const SECRET = process.env.AUTOMATION_SECRET || (existsSync(secretsFile) ? JSON.parse(readFileSync(secretsFile, 'utf8')).AUTOMATION_SECRET : '');
const bypass = process.env.VERCEL_BYPASS ? { 'x-vercel-protection-bypass': process.env.VERCEL_BYPASS } : {};
const results = [];
const mark = (name, pass, note = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`); };

async function call(path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(base + path, { method, redirect: 'manual', headers: { ...bypass, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  let json = null; try { json = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, json };
}

const health = await call('/api/health').catch((e) => ({ status: 0, json: null, e }));
if (health.status === 401 || health.status === 403 || (health.status >= 300 && health.status < 400)) {
  mark('reach the preview', false, `HTTP ${health.status}: Vercel protection is on. Set VERCEL_BYPASS (owner action) or test signed in by hand.`);
  process.exit(1);
}
mark('health answers', health.status === 200, `HTTP ${health.status}`);
const env = health.json?.environment;
mark('health says demo (never live)', env === 'demo', `environment=${env}`);
mark('database reachable', health.json?.ok === true && health.json?.database === 'connected', String(health.json?.database));
const LATEST = '20261220001100';
mark(`database at migration ${LATEST} (commission settlement)`, health.json?.schemaVersion === LATEST, `schemaVersion=${health.json?.schemaVersion}`);

const content = await call('/api/content');
const pk = content.json?.packages ?? [];
mark('content from the database', content.status === 200 && pk.length > 0, `${pk.length} packages, deposit ${content.json?.business?.depositCents}`);

const avail = await call('/api/availability');
mark('availability answers', avail.status === 200 && Array.isArray(avail.json?.days ?? avail.json), `HTTP ${avail.status}`);

for (const [q, re] of [['How much does it cost?', /\$\d/], ['Do I need a deposit?', /\$\d/], ['Can you fly a helicopter?', /confirmed answer|Tony/]]) {
  const a = await call('/api/assistant', { method: 'POST', body: { message: q, language: 'en' }, headers: { origin: base } });
  mark(`assistant: "${q}"`, a.status === 200 && re.test(a.json?.answer ?? ''), `HTTP ${a.status}`);
}

if (!SECRET) mark('automation secret available locally', false, 'missing .local/automation-secrets.demo.json');
else {
  const wrong = await call('/api/automation/run', { method: 'POST', body: { job: 'status' }, headers: { authorization: 'Bearer wrong-secret-for-test' } });
  mark('automation refuses a wrong secret', wrong.status === 401, `HTTP ${wrong.status}`);
  const st = await call('/api/automation/run', { method: 'POST', body: { job: 'status' }, headers: { authorization: `Bearer ${SECRET}` } });
  mark('automation accepts the configured secret (status job)', st.status === 200, st.status === 503 ? 'HTTP 503: AUTOMATION_SECRET is not set in Vercel for this deployment' : `HTTP ${st.status}`);
}

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
