// Run: node --test workers/backend.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './backend/worker.js';

// Minimal in-memory stand-in for the D1 calls worker.js makes.
function mockEnv() {
  const users = [], records = [], codes = [];
  const upsertRecord = ([owner_id, collection, id, student_id, data, updated_at, deleted]) => {
    const cur = records.find((r) => r.owner_id === owner_id && r.collection === collection && r.id === id);
    const row = { owner_id, collection, id, student_id, data, updated_at, deleted: deleted ?? 0 };
    if (cur) Object.assign(cur, row); else records.push(row);
  };
  const stmt = (sql) => ({
    bind: (...a) => ({
      first: async () => {
        if (sql.includes('FROM users')) return users.find((u) => u.email === a[0]) || null;
        if (sql.includes('FROM portal_codes')) return codes.find((c) => c.code_hash === a[0]) || null;
        if (sql.includes('FROM records'))
          return records.find((r) => r.owner_id === a[0] && r.collection === a[1] && r.id === a[2]) || null;
        return null;
      },
      all: async () => {
        let rows = records.filter((r) => r.owner_id === a[0]);
        if (sql.includes('updated_at >')) rows = rows.filter((r) => r.updated_at > a[1]);
        else if (sql.includes('student_id = ?'))
          rows = rows.filter((r) => r.collection === a[1] && r.student_id === a[2] && !r.deleted);
        else rows = rows.filter((r) => r.collection === a[1] && !r.deleted);
        return { results: rows };
      },
      run: async () => {
        if (sql.startsWith('INSERT INTO users'))
          users.push({ id: a[0], email: a[1], salt: a[2], hash: a[3], created_at: a[4] });
        else if (sql.startsWith('INSERT INTO portal_codes')) {
          const cur = codes.find((c) => c.owner_id === a[1] && c.student_id === a[2]);
          const row = { code_hash: a[0], owner_id: a[1], student_id: a[2], created_at: a[3] };
          if (cur) Object.assign(cur, row); else codes.push(row);
        } else if (sql.startsWith('INSERT INTO records')) upsertRecord(a);
        else if (sql.startsWith('UPDATE records')) {
          const r = records.find((x) => x.owner_id === a[1] && x.collection === a[2] && x.id === a[3]);
          if (r) { r.deleted = 1; r.updated_at = a[0]; }
        }
        return {};
      },
    }),
  });
  return { DB: { prepare: stmt }, AUTH_SECRET: 'test-secret', SETUP_CODE: 'setup-123' };
}
const call = (env, method, path, body, token) => worker.fetch(new Request(`https://b.example${path}`, {
  method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
}), env);

test('teacher register/login, records, sync conflict, portal isolation', async () => {
  const env = mockEnv();
  let r = await call(env, 'POST', '/auth/register',
    { email: 't@example.com', password: 'password-1', setup_code: 'wrong' });
  assert.equal(r.status, 403);
  r = await call(env, 'POST', '/auth/register',
    { email: 't@example.com', password: 'password-1', setup_code: 'setup-123' });
  assert.equal(r.status, 201);
  const { token } = await r.json();

  r = await call(env, 'POST', '/auth/login', { email: 't@example.com', password: 'nope-nope' });
  assert.equal(r.status, 401);
  r = await call(env, 'GET', '/api/students');
  assert.equal(r.status, 401);

  r = await call(env, 'PUT', '/api/students/s1', { data: { name: 'A' }, updated_at: 1000 }, token);
  assert.equal(r.status, 200);
  await call(env, 'PUT', '/api/homework/h1',
    { data: { title: 'HW' }, student_id: 's1', updated_at: 1001 }, token);
  await call(env, 'PUT', '/api/homework/h2',
    { data: { title: 'Other' }, student_id: 's2', updated_at: 1002 }, token);

  // Stale sync change conflicts; newer applies.
  r = await call(env, 'POST', '/api/sync', { changes: [
    { collection: 'students', id: 's1', data: { name: 'Stale' }, updated_at: 500 },
    { collection: 'fees', id: 'f1', data: { amount: 100 }, student_id: 's1', updated_at: 2000 },
  ] }, token);
  const sync = await r.json();
  assert.deepEqual(sync.applied, ['f1']);
  assert.equal(sync.conflicts.length, 1);
  assert.equal(sync.conflicts[0].server.data.name, 'A');

  r = await call(env, 'GET', '/api/sync?since=1500', undefined, token);
  assert.deepEqual((await r.json()).changes.map((c) => c.id), ['f1']);

  // Portal: code login sees only own homework.
  r = await call(env, 'POST', '/api/students/s1/portal-code', {}, token);
  assert.equal(r.status, 201);
  const { code } = await r.json();
  r = await call(env, 'POST', '/portal/login', { code });
  assert.equal(r.status, 200);
  const studentToken = (await r.json()).token;
  r = await call(env, 'GET', '/portal/me', undefined, studentToken);
  const me = await r.json();
  assert.equal(me.student.data.name, 'A');
  assert.deepEqual(me.homework.map((h) => h.id), ['h1']);
  // Student token cannot use teacher routes.
  r = await call(env, 'GET', '/api/students', undefined, studentToken);
  assert.equal(r.status, 401);
});

test('dummy data: all collections, isolation, delete sync, code revocation', async () => {
  const env = mockEnv();
  let r = await call(env, 'POST', '/auth/register',
    { email: 'a@example.com', password: 'password-1', setup_code: 'setup-123' });
  const t1 = (await r.json()).token;
  r = await call(env, 'POST', '/auth/register',
    { email: 'b@example.com', password: 'password-2', setup_code: 'setup-123' });
  const t2 = (await r.json()).token;

  const seed = [
    ['groups', 'g1', { name: 'Klasse 7A' }],
    ['students', 's1', { name: 'Dummy One', group_id: 'g1', active: true }],
    ['schedule', 'sch1', { group_id: 'g1', weekday: 0, start: '16:00', end: '17:30' }],
    ['attendance', 'a1', { date: '2027-01-03', status: 'present' }, 's1'],
    ['fees', 'f1', { month: '2027-01', amount_minor: 30000, paid_minor: 0 }, 's1'],
    ['expenses', 'e1', { date: '2027-01-03', title: 'Tools', amount_minor: 5000 }],
    ['lessons', 'l1', { date: '2027-01-03', title: 'Lektion 1' }, 's1'],
    ['homework', 'h1', { title: 'Übung 1' }, 's1'],
    ['results', 'r1', { title: 'Quiz', score: 9, max_score: 10 }, 's1'],
    ['settings', 'main', { teacher_name: 'Dummy' }],
  ];
  for (const [col, id, data, sid] of seed) {
    r = await call(env, 'PUT', `/api/${col}/${id}`, { data, student_id: sid, updated_at: 3000 }, t1);
    assert.equal(r.status, 200, col);
  }
  // Second teacher sees none of it.
  r = await call(env, 'GET', '/api/students', undefined, t2);
  assert.deepEqual((await r.json()).items, []);

  // Delete propagates through sync.
  r = await call(env, 'DELETE', '/api/homework/h1', undefined, t1);
  assert.equal(r.status, 200);
  r = await call(env, 'GET', '/api/sync?since=0', undefined, t1);
  const changes = (await r.json()).changes;
  assert.equal(changes.find((c) => c.id === 'h1').deleted, true);
  assert.equal(changes.length, seed.length);

  // Regenerating a portal code revokes the old one; portal never shows fees.
  r = await call(env, 'POST', '/api/students/s1/portal-code', {}, t1);
  const oldCode = (await r.json()).code;
  r = await call(env, 'POST', '/api/students/s1/portal-code', {}, t1);
  const newCode = (await r.json()).code;
  r = await call(env, 'POST', '/portal/login', { code: oldCode });
  assert.equal(r.status, 401);
  r = await call(env, 'POST', '/portal/login', { code: newCode });
  assert.equal(r.status, 200);
  const st = (await r.json()).token;
  r = await call(env, 'GET', '/portal/me', undefined, st);
  const me = await r.json();
  assert.equal(me.fees, undefined);
  assert.deepEqual(me.results.map((x) => x.id), ['r1']);
  assert.deepEqual(me.attendance.map((x) => x.id), ['a1']);
  assert.deepEqual(me.homework, []); // deleted

  // Registration closed without SETUP_CODE; bad token rejected.
  const closed = { ...mockEnv(), SETUP_CODE: undefined };
  r = await call(closed, 'POST', '/auth/register',
    { email: 'c@example.com', password: 'password-3', setup_code: 'setup-123' });
  assert.equal(r.status, 403);
  r = await call(env, 'GET', '/api/students', undefined, 'bad.token.here');
  assert.equal(r.status, 401);
});
