// Run: node --test workers/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './push/worker.js';

function mockEnv() {
  const kv = new Map();
  return {
    TOKEN_SECRET: 'test-token-secret',
    ADMIN_SECRET: 'test-admin-secret',
    ACCESS_CODE_HASH: 'unused',
    ZOOM_CLIENT_ID: 'cid',
    ER4_KV: {
      get: async (k, type) => {
        const v = kv.get(k);
        if (v === undefined) return null;
        return type === 'json' ? JSON.parse(v) : v;
      },
      put: async (k, v) => { kv.set(k, v); },
      delete: async (k) => { kv.delete(k); },
      list: async () => ({ keys: [], list_complete: true }),
    },
    _kv: kv,
  };
}
const req = (path, opts = {}) => new Request('https://er4-push.example' + path, opts);

async function ownerToken(env) {
  // Mint a token the same way /unlock does, via a signed payload round-trip:
  // use the worker's own meeting endpoint guard as the oracle instead.
  const te = new TextEncoder();
  const payload = btoa(JSON.stringify({ sub: 'owner', exp: Date.now() + 60000 }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const key = await crypto.subtle.importKey('raw', te.encode(env.TOKEN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, te.encode(payload));
  const s = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${payload}.${s}`;
}

test('zoom/start without auth is rejected and does not touch zoom/token', async () => {
  const env = mockEnv();
  env._kv.set('zoom/token', JSON.stringify({ refresh: 'owner-refresh' }));
  const r = await worker.fetch(req('/zoom/start'), env);
  assert.equal(r.status, 401);
  assert.equal(JSON.parse(env._kv.get('zoom/token')).refresh, 'owner-refresh');
});

test('zoom/link-code needs owner token, then start accepts the one-time code once', async () => {
  const env = mockEnv();
  let r = await worker.fetch(req('/zoom/link-code', { method: 'POST' }), env);
  assert.equal(r.status, 401);
  const token = await ownerToken(env);
  r = await worker.fetch(req('/zoom/link-code', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }), env);
  assert.equal(r.status, 200);
  const { code } = await r.json();
  r = await worker.fetch(req('/zoom/start?code=' + code), env);
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /zoom\.us\/oauth\/authorize/);
  // code is consumed
  r = await worker.fetch(req('/zoom/start?code=' + code), env);
  assert.equal(r.status, 401);
});

test('push-ack without signature or token is rejected', async () => {
  const env = mockEnv();
  const r = await worker.fetch(req('/push-ack', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tag: 'sent/x' }),
  }), env);
  assert.equal(r.status, 401);
  assert.equal(env._kv.has('ack/last'), false);
});

test('CORS reflects only allowed origins', async () => {
  const env = mockEnv();
  let r = await worker.fetch(req('/health', { headers: { Origin: 'https://evil.example' } }), env);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  r = await worker.fetch(req('/health', { headers: { Origin: 'https://er4-ota.pages.dev' } }), env);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://er4-ota.pages.dev');
  r = await worker.fetch(req('/health', { headers: { Origin: 'https://localhost' } }), env);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://localhost');
});

test('admin secret check still works', async () => {
  const env = mockEnv();
  let r = await worker.fetch(req('/push-ack', { headers: { 'X-Admin-Secret': 'wrong' } }), env);
  assert.equal(r.status, 401);
  r = await worker.fetch(req('/push-ack', { headers: { 'X-Admin-Secret': 'test-admin-secret' } }), env);
  assert.equal(r.status, 404); // authorized, but no ack stored yet
});

test('push-ack with a correctly signed tag is accepted', async () => {
  const env = mockEnv();
  const te = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', te.encode(env.TOKEN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, te.encode('ack:sent/x'));
  const ack = btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
  const r = await worker.fetch(req('/push-ack', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tag: 'sent/x', ack }),
  }), env);
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(env._kv.get('ack/last')).tag, 'sent/x');
});
