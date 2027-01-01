// Dummy-data trial against a LOCAL/dev worker. Never run against production.
// Usage: BASE_URL=http://localhost:8787 SETUP_CODE=... node seed-dummy.mjs
const base = process.env.BASE_URL || 'http://localhost:8787';
const host = new URL(base).hostname;
if (!['localhost', '127.0.0.1'].includes(host) && process.env.ALLOW_REMOTE_DUMMY !== '1') {
  console.error(`Refusing non-local BASE_URL ${base} (set ALLOW_REMOTE_DUMMY=1 to override).`);
  process.exit(2);
}
const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method,
    headers: { 'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(j)}`);
  return j;
};
const email = `dummy-${Date.now()}@example.com`;
const { token } = await call('POST', '/auth/register',
  { email, password: 'dummy-password-1', setup_code: process.env.SETUP_CODE });
const put = (col, id, data, student_id) =>
  call('PUT', `/api/${col}/${id}`, { data, student_id, updated_at: Date.now() }, token);
await put('groups', 'g1', { name: 'Klasse 7A', grade: '7' });
await put('students', 's1', { name: 'طالب وهمي ١', grade: '7', group_id: 'g1', monthly_fee_minor: 30000, active: true });
await put('students', 's2', { name: 'طالب وهمي ٢', grade: '7', group_id: 'g1', active: true });
await put('schedule', 'sch1', { group_id: 'g1', weekday: 0, start: '16:00', end: '17:30' });
await put('attendance', 'a1', { date: '2027-01-03', status: 'present' }, 's1');
await put('fees', 'f1', { month: '2027-01', amount_minor: 30000, paid_minor: 30000 }, 's1');
await put('expenses', 'e1', { date: '2027-01-03', title: 'أدوات', amount_minor: 5000 });
await put('homework', 'h1', { title: 'Übung 1', due_date: '2027-01-10' }, 's1');
await put('results', 'r1', { title: 'Quiz 1', score: 9, max_score: 10 }, 's1');
const { code } = await call('POST', '/api/students/s1/portal-code', {}, token);
const { token: studentToken } = await call('POST', '/portal/login', { code });
const me = await call('GET', '/portal/me', undefined, studentToken);
if (me.homework.length !== 1 || me.results.length !== 1 || me.fees !== undefined)
  throw new Error('portal isolation failed: ' + JSON.stringify(me));
console.log('Dummy trial OK:', email, '| portal sees homework/results/attendance only.');
