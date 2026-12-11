/**
 * Validation, shared error format and the API handler wrapper.
 * No network and no database credentials needed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { v, parse, businessDate, type Infer } from '../server/api/validate.ts';
import { ApiError, toApiError, ERROR_STATUS } from '../server/api/errors.ts';
import { apiHandler } from '../server/api/handler.ts';
import health from '../api/health.ts';

const requestShape = v.object({
  name: v.string({ min: 1, max: 120 }),
  email: v.optional(v.email()),
  guests: v.optional(v.integer({ min: 1, max: 10000 })),
  deposit: v.optional(v.cents()),
  date: v.optional(v.date()),
  startsAt: v.optional(v.instant()),
  language: v.optional(v.oneOf(['en', 'es'] as const)),
});

test('validate: accepts and normalizes good input', () => {
  const out: Infer<typeof requestShape> = parse(requestShape, {
    name: '  Ana  ', email: 'Ana@Example.COM', guests: 80, deposit: 20000,
    date: '2027-06-15', startsAt: '2027-06-15T17:00:00-07:00', language: 'es',
  });
  assert.equal(out.name, 'Ana');
  assert.equal(out.email, 'ana@example.com');
  assert.equal(out.startsAt, '2027-06-16T00:00:00.000Z');
});

test('validate: reports every problem in one VALIDATION_ERROR', () => {
  assert.throws(() => parse(requestShape, {
    name: '', email: 'nope', guests: 1.5, deposit: -1, date: '2027-02-30', startsAt: '2027-06-15 17:00', language: 'fr', extra: 1,
  }), (e: ApiError) => {
    assert.equal(e.code, 'VALIDATION_ERROR');
    assert.equal(e.status, 422);
    const fields = (e.details as { field: string }[]).map((d) => d.field).sort();
    assert.deepEqual(fields, ['date', 'deposit', 'email', 'extra', 'guests', 'language', 'name', 'startsAt']);
    return true;
  });
  assert.throws(() => parse(requestShape, 'not an object'), (e: ApiError) => e.code === 'VALIDATION_ERROR');
});

test('validate: business date uses America/Los_Angeles, including DST edges', () => {
  assert.equal(businessDate('2027-06-16T06:30:00Z'), '2027-06-15');   // 23:30 PDT
  assert.equal(businessDate('2027-01-01T07:59:00Z'), '2026-12-31');   // 23:59 PST
  assert.equal(businessDate('2027-03-14T10:00:00Z'), '2027-03-14');   // spring forward day
  assert.equal(businessDate('2027-11-07T08:30:00Z'), '2027-11-07');   // fall back day, 01:30 PDT
});

test('errors: every code has an HTTP status and a stable body shape', () => {
  for (const [code, status] of Object.entries(ERROR_STATUS)) {
    const e = new ApiError(code as keyof typeof ERROR_STATUS, 'm');
    assert.equal(e.status, status);
    assert.deepEqual(Object.keys(e.toBody('r').error).sort(), ['code', 'message', 'requestId']);
  }
  assert.equal(toApiError({ code: '23505' }).code, 'CONFLICT');
  assert.equal(toApiError({ code: '23P01' }).code, 'CONFLICT');
  assert.equal(toApiError({ code: '23503' }).code, 'VALIDATION_ERROR');
  assert.equal(toApiError({ code: '08006' }).code, 'SERVICE_UNAVAILABLE');
  assert.equal(toApiError(new TypeError('boom')).code, 'INTERNAL_ERROR');
});

async function serve(fn: (req: never, res: never) => Promise<void>): Promise<{ url: string; server: Server }> {
  const server = createServer((req, res) => { void fn(req as never, res as never); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

test('handler: JSON, request id, no-store, 405 with Allow', async () => {
  const { url, server } = await serve(apiHandler(['GET'], async ({ requestId }) => ({ body: { requestId } })));
  try {
    const ok = await fetch(url);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    const body = await ok.json() as { requestId: string };
    assert.equal(body.requestId, ok.headers.get('x-request-id'));
    const bad = await fetch(url, { method: 'POST' });
    assert.equal(bad.status, 405);
    assert.equal(bad.headers.get('allow'), 'GET');
    assert.equal((await bad.json() as { error: { code: string } }).error.code, 'METHOD_NOT_ALLOWED');
  } finally { server.close(); }
});

test('health: without DATABASE_URL answers 503 in the shared error format', async () => {
  const saved = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const { url, server } = await serve(health);
  try {
    const res = await fetch(url);
    assert.equal(res.status, 503);
    const body = await res.json() as { error: { code: string; message: string; requestId: string } };
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
    assert.ok(body.error.requestId);
    assert.doesNotMatch(JSON.stringify(body), /postgres|supabase|password/i);
  } finally {
    server.close();
    if (saved !== undefined) process.env.DATABASE_URL = saved;
  }
});
