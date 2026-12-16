/** Database TLS settings and price-free static metadata. No network needed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { connectionConfig } from '../server/db/client.ts';
import { SUPABASE_ROOT_CA } from '../server/db/supabase-ca.ts';

const HOST = 'postgresql://user.ref:pw@pooler.example.invalid:6543/postgres';

test('tls: hosted connections verify the server certificate against the Supabase CA', () => {
  const c = connectionConfig(HOST);
  assert.deepEqual(c.ssl, { ca: SUPABASE_ROOT_CA, rejectUnauthorized: true });
  const ca = new X509Certificate(SUPABASE_ROOT_CA);
  assert.equal(ca.fingerprint256, '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA');
  assert.ok(ca.ca && ca.verify(ca.publicKey), 'a self-signed root');
});

test('tls: options in the connection string cannot weaken or redirect it', () => {
  for (const q of ['sslmode=no-verify', 'sslmode=disable', 'ssl=false', 'ssl=0', 'uselibpqcompat=true&sslmode=require', 'host=localhost', 'sslrootcert=/tmp/x']) {
    const c = connectionConfig(`${HOST}?${q}&application_name=site`);
    assert.equal(c.connectionString, `${HOST}?application_name=site`, q);
    assert.equal(c.ssl && c.ssl.rejectUnauthorized, true, q);
  }
  // "localhost" anywhere but the host name does not count as local
  assert.ok(connectionConfig('postgresql://u:p%40localhost:1@db.example.invalid/x').ssl);
  assert.equal(connectionConfig('postgresql://u:p@localhost:5432/x').ssl, false);
});

test('tls: an invalid connection string is never echoed', () => {
  assert.throws(() => connectionConfig('secret-value'), (e: Error) => !e.message.includes('secret-value') && e.cause === undefined);
});

test('tls: nothing in the server or the deployed bundle turns verification off', () => {
  const files = readdirSync('server', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => `server/${f}`);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /rejectUnauthorized:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/, f);
  assert.match(readFileSync('api/index.mjs', 'utf8'), /Supabase|BEGIN CERTIFICATE/);
});

test('seo: static metadata states no price; live descriptions use tokens only', () => {
  const pages = [...readdirSync('.').filter((f) => f.endsWith('.html')), ...readdirSync('catering').map((f) => `catering/${f}`)];
  assert.ok(pages.length >= 12);
  let live = 0;
  for (const f of pages) {
    const head = readFileSync(f, 'utf8').split('</head>')[0];
    assert.doesNotMatch(head, /\$\d/, f);
    const tpl = /<meta name="description"[^>]* data-live="([^"]+)"/.exec(head)?.[1];
    if (tpl) { live++; assert.match(tpl, /\{(from|deposit|packages)\}/, f); }
  }
  assert.equal(live, 6);
});
