import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paypalSandbox, sandboxProblems } from '../server/sandbox.ts';

test('provider sandbox: refuses live Stripe keys and hosted databases', () => {
  assert.deepEqual(sandboxProblems({ STRIPE_SECRET_KEY: 'sk_test_abc' }), []);
  assert.deepEqual(sandboxProblems({ STRIPE_SECRET_KEY: 'rk_test_abc' }), []);
  assert.deepEqual(sandboxProblems({}), []);
  assert.equal(sandboxProblems({ STRIPE_SECRET_KEY: 'sk_live_abc' }).length, 1);
  assert.equal(sandboxProblems({ STRIPE_SECRET_KEY: 'rk_live_abc' }).length, 1);
  assert.equal(sandboxProblems({ DATABASE_URL: 'postgres://x' }).length, 1);
});

test('provider sandbox: PayPal always uses its sandbox API there', () => {
  const before = process.env.PAYPAL_FORCE_SANDBOX;
  try {
    delete process.env.PAYPAL_FORCE_SANDBOX;
    assert.equal(paypalSandbox('live'), false);
    assert.equal(paypalSandbox('sandbox'), true);
    process.env.PAYPAL_FORCE_SANDBOX = '1';
    assert.equal(paypalSandbox('live'), true);
  } finally {
    if (before === undefined) delete process.env.PAYPAL_FORCE_SANDBOX; else process.env.PAYPAL_FORCE_SANDBOX = before;
  }
});
