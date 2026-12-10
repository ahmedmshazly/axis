// Unit tests for the Phase 5 account API client (src/account-api.mjs).
// The D-84 contract, tested against a mocked global fetch — no server,
// no Firebase. Every test asserts the exact path, method, headers and
// body the contract specifies, and that a server error surfaces the
// server's plain-language message with its `code` attached.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getAccount, startTrial, endTrial, revokeSessions, deleteAccount, getBillingStatus, startCheckout } from '../src/account-api.mjs';

const TOKEN = 'test-id-token';

function mockFetch(calls, response) {
  globalThis.fetch = async (path, init) => {
    calls.push({ path, init });
    return {
      status: response.status,
      json: async () => response.json,
    };
  };
}

test('getAccount GETs /api/v1/account with the bearer token', async () => {
  const calls = [];
  mockFetch(calls, {
    status: 200,
    json: {
      email: 'a@example.com',
      emailVerified: true,
      providers: ['google'],
      createdAt: '2026-12-01T00:00:00.000Z',
      disabled: false,
      plan: 'free',
      trialEndsAt: null,
      trialStartedAt: null,
      trialUsed: false,
      usage: { activeTasks: 3, projects: 1, taskCap: 200, projectCap: 5, writesToday: 4, writesLimit: 200 },
    },
  });
  const out = await getAccount(async () => TOKEN);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/api/v1/account');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(out.email, 'a@example.com');
  assert.equal(out.plan, 'free');
  assert.equal(out.usage.taskCap, 200);
});

test('startTrial POSTs /api/v1/account/trial with an empty JSON body', async () => {
  const calls = [];
  mockFetch(calls, { status: 200, json: { plan: 'trial', trialEndsAt: '2026-12-24T00:00:00.000Z' } });
  const out = await startTrial(async () => TOKEN);
  assert.equal(calls[0].path, '/api/v1/account/trial');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.body, '{}');
  assert.equal(out.plan, 'trial');
});

test('endTrial POSTs /api/v1/account/end-trial', async () => {
  const calls = [];
  mockFetch(calls, { status: 200, json: { plan: 'free', trialEndsAt: null } });
  const out = await endTrial(async () => TOKEN);
  assert.equal(calls[0].path, '/api/v1/account/end-trial');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(out.plan, 'free');
});

test('revokeSessions POSTs /api/v1/account/revoke-sessions', async () => {
  const calls = [];
  mockFetch(calls, { status: 200, json: { revoked: true } });
  const out = await revokeSessions(async () => TOKEN);
  assert.equal(calls[0].path, '/api/v1/account/revoke-sessions');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(out.revoked, true);
});

test('deleteAccount DELETEs /api/v1/account with {confirm: true}', async () => {
  const calls = [];
  mockFetch(calls, { status: 200, json: { deleted: true } });
  const out = await deleteAccount(async () => TOKEN);
  assert.equal(calls[0].path, '/api/v1/account');
  assert.equal(calls[0].init.method, 'DELETE');
  assert.equal(calls[0].init.body, JSON.stringify({ confirm: true }));
  assert.equal(out.deleted, true);
});

test('a server error throws the server message with its code attached', async () => {
  const calls = [];
  mockFetch(calls, { status: 409, json: { error: 'The free trial was already used on this account.', code: 'trial-used' } });
  await assert.rejects(
    startTrial(async () => TOKEN),
    (e) => {
      assert.equal(e.message, 'The free trial was already used on this account.');
      assert.equal(e.code, 'trial-used');
      assert.equal(e.status, 409);
      return true;
    },
  );
});

test('an error without a body still throws a generic message', async () => {
  globalThis.fetch = async () => ({
    status: 500,
    json: async () => {
      throw new Error('no json');
    },
  });
  await assert.rejects(getAccount(async () => TOKEN), (e) => {
    assert.equal(e.message, 'Account request failed');
    assert.equal(e.status, 500);
    return true;
  });
});

// Billing (Phase 7, D-117): the client seam for the sandbox billing
// status + checkout. Until Slice E wires a provider, checkout throws
// the server's honest 503 — the client never invents a checkout URL.
test('getBillingStatus GETs /api/v1/billing/status', async () => {
  const calls = [];
  mockFetch(calls, { status: 200, json: { provider: null, sandbox: true, subscription: null } });
  const out = await getBillingStatus(async () => TOKEN);
  assert.equal(calls[0].path, '/api/v1/billing/status');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(out.provider, null);
  assert.equal(out.sandbox, true);
  assert.equal(out.subscription, null);
});

test('startCheckout POSTs provider + interval and surfaces the 503 until wired', async () => {
  const calls = [];
  mockFetch(calls, { status: 503, json: { error: 'Billing is not configured yet.', code: 'billing-not-configured' } });
  await assert.rejects(
    startCheckout(async () => TOKEN, 'polar', 'monthly'),
    (e) => {
      assert.equal(calls[0].path, '/api/v1/billing/checkout');
      assert.equal(calls[0].init.method, 'POST');
      assert.equal(calls[0].init.body, JSON.stringify({ provider: 'polar', interval: 'monthly' }));
      assert.equal(e.message, 'Billing is not configured yet.');
      assert.equal(e.code, 'billing-not-configured');
      assert.equal(e.status, 503);
      return true;
    },
  );
});
