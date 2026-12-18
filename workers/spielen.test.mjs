// Run: node --test workers/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './spielen/worker.js';

const CONTENT = {
  words: [{ de: 'der Hund', mean: 'الكلب' }, { de: 'die Katze', mean: 'القطة' }],
  odd: [{ w: ['rot', 'blau', 'grün', 'Tisch'], o: 3 }],
  sents: 'Ich lerne Deutsch.\nWir spielen Fußball.',
};

function mockEnv() {
  const inserted = [];
  const stmt = (sql) => ({
    bind: (...args) => ({
      first: async () => {
        if (sql.includes('FROM games')) return { content: JSON.stringify(CONTENT) };
        if (sql.includes('COUNT')) return { n: 0 };
        return null;
      },
      run: async () => { inserted.push({ sql, args }); return {}; },
      all: async () => ({ results: [] }),
    }),
    first: async () => null,
    run: async () => ({}),
    all: async () => ({ results: [] }),
  });
  return { DB: { prepare: stmt }, _inserted: inserted };
}

async function postResult(env, answers) {
  const r = await worker.fetch(new Request('https://spielen.example/api/play/abcdefghjk/result', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test', answers }),
  }), env);
  return r;
}
const lastInsert = (env) => env._inserted.find((x) => x.sql.includes('INSERT INTO results'));

test('client ok flags are ignored: forged all-correct scores by stored answers', async () => {
  const env = mockEnv();
  const r = await postResult(env, [
    { q: 'der Hund', a: 'die Katze', ok: true },   // wrong pick, claims ok
    { q: 'Tisch', a: 'rot', ok: true },            // wrong odd-one-out
    { q: 'Ich lerne Deutsch.', a: 'Ich lerne Deutsch', ok: false }, // right, claims wrong
  ]);
  assert.equal(r.status, 200);
  const ins = lastInsert(env);
  assert.equal(ins.args[3], 1); // correct
  assert.equal(ins.args[4], 3); // total
});

test('meaning pick, true/false and repeats are verified and deduped', async () => {
  const env = mockEnv();
  const r = await postResult(env, [
    { q: 'der Hund', a: 'الكلب', ok: false },        // meaning pick: correct
    { q: 'die Katze', a: 'الكلب|True', ok: true },  // shown meaning is wrong, said True: incorrect
    { q: 'die Katze', a: 'die Katze', ok: true },    // repeat of same item: ignored
  ]);
  assert.equal(r.status, 200);
  const ins = lastInsert(env);
  assert.equal(ins.args[3], 1);
  assert.equal(ins.args[4], 2);
});

test('unknown items are dropped, empty result rejected', async () => {
  const env = mockEnv();
  const r = await postResult(env, [{ q: 'not-in-game', a: 'x', ok: true }]);
  assert.equal(r.status, 400);
});
