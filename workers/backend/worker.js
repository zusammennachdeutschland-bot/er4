// Clean backend for the new program. NOT deployed; does not replace any live
// worker (spielen / push / sync / portal / race stay untouched).
// One Cloudflare Worker + D1: teacher login, owner-scoped sync of students /
// attendance / fees / lessons / homework / results, and a student portal.
// Secrets come only from Worker secrets: AUTH_SECRET, SETUP_CODE.
const COLLECTIONS = ['students', 'groups', 'schedule', 'attendance', 'fees', 'expenses', 'lessons', 'homework', 'results', 'settings'];
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const te = new TextEncoder();
const b64u = (buf) => {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; u.forEach((x) => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64uText = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS' },
  });
}
const err = (status, code) => json({ error: code }, status);

async function sha256(s) {
  return b64u(await crypto.subtle.digest('SHA-256', te.encode(s)));
}
async function pbkdf2(password, salt) {
  const k = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: 150000 }, k, 256);
  return b64u(bits);
}
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', te.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, te.encode(msg)));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function makeToken(env, claims) {
  const exp = Date.now() + 30 * 24 * 3600 * 1000;
  const payload = b64u(te.encode(JSON.stringify({ ...claims, exp })));
  return `${exp}.${payload}.${await hmac(env.AUTH_SECRET, `${exp}.${payload}`)}`;
}
async function readToken(env, req, role) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  if (!m || !env.AUTH_SECRET) return null;
  const [exp, payload, sig] = m[1].split('.');
  if (!exp || !payload || !sig || Number(exp) < Date.now()) return null;
  if (!timingSafeEqual(sig, await hmac(env.AUTH_SECRET, `${exp}.${payload}`))) return null;
  try {
    const c = JSON.parse(unb64uText(payload));
    return c.role === role ? c : null;
  } catch { return null; }
}
async function body(req) {
  try { return await req.json(); } catch { return null; }
}
const rowOut = (r) => ({ id: r.id, collection: r.collection, student_id: r.student_id || null,
  data: JSON.parse(r.data), updated_at: r.updated_at, deleted: !!r.deleted });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return json({ ok: true });
    if (path === '/health') return json({ ok: true, service: 'backend-new' });
    if (!env.DB) return err(500, 'db_not_configured');
    if (!env.AUTH_SECRET) return err(500, 'auth_secret_not_configured');

    // ---- teacher auth -----------------------------------------------------
    if (path === '/auth/register' && req.method === 'POST') {
      // Registration stays closed unless the owner sets SETUP_CODE as a secret.
      if (!env.SETUP_CODE) return err(403, 'registration_closed');
      const b = await body(req);
      if (!b || b.setup_code !== env.SETUP_CODE) return err(403, 'bad_setup_code');
      const email = String(b.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || String(b.password || '').length < 8)
        return err(400, 'bad_credentials');
      const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (existing) return err(409, 'email_taken');
      const id = crypto.randomUUID();
      const salt = b64u(crypto.getRandomValues(new Uint8Array(16)));
      const hash = await pbkdf2(String(b.password), salt);
      await env.DB.prepare('INSERT INTO users (id, email, salt, hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(id, email, salt, hash, Date.now()).run();
      return json({ token: await makeToken(env, { role: 'teacher', sub: id }) }, 201);
    }
    if (path === '/auth/login' && req.method === 'POST') {
      const b = await body(req);
      const email = String(b?.email || '').trim().toLowerCase();
      const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
      if (!u) return err(401, 'wrong_credentials');
      const hash = await pbkdf2(String(b.password || ''), u.salt);
      if (!timingSafeEqual(hash, u.hash)) return err(401, 'wrong_credentials');
      return json({ token: await makeToken(env, { role: 'teacher', sub: u.id }) });
    }

    // ---- student portal ---------------------------------------------------
    if (path === '/portal/login' && req.method === 'POST') {
      const b = await body(req);
      const code = String(b?.code || '').replace(/[\s-]/g, '').toUpperCase();
      if (code.length < 10) return err(401, 'wrong_code');
      const row = await env.DB.prepare('SELECT * FROM portal_codes WHERE code_hash = ?')
        .bind(await sha256(code)).first();
      if (!row) return err(401, 'wrong_code');
      return json({ token: await makeToken(env,
        { role: 'student', sub: row.student_id, owner: row.owner_id }) });
    }
    if (path === '/portal/me' && req.method === 'GET') {
      const c = await readToken(env, req, 'student');
      if (!c) return err(401, 'unauthorized');
      const out = {};
      for (const col of ['homework', 'results', 'attendance', 'lessons']) {
        const { results } = await env.DB.prepare(
          'SELECT * FROM records WHERE owner_id = ? AND collection = ? AND student_id = ? AND deleted = 0 ORDER BY updated_at DESC')
          .bind(c.owner, col, c.sub).all();
        out[col] = results.map(rowOut);
      }
      const stu = await env.DB.prepare(
        'SELECT * FROM records WHERE owner_id = ? AND collection = ? AND id = ?')
        .bind(c.owner, 'students', c.sub).first();
      out.student = stu && !stu.deleted ? rowOut(stu) : null;
      return json(out);
    }

    // ---- everything below is teacher-only ---------------------------------
    const teacher = await readToken(env, req, 'teacher');
    if (!teacher) return err(401, 'unauthorized');
    const owner = teacher.sub;

    const portalCode = /^\/api\/students\/([^/]+)\/portal-code$/.exec(path);
    if (portalCode && req.method === 'POST') {
      const studentId = decodeURIComponent(portalCode[1]);
      if (!ID_RE.test(studentId)) return err(400, 'bad_id');
      const stu = await env.DB.prepare(
        'SELECT * FROM records WHERE owner_id = ? AND collection = ? AND id = ?')
        .bind(owner, 'students', studentId).first();
      if (!stu || stu.deleted) return err(404, 'student_not_found');
      const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      const raw = [...crypto.getRandomValues(new Uint8Array(12))]
        .map((x) => alphabet[x % alphabet.length]).join('');
      await env.DB.prepare(
        'INSERT INTO portal_codes (code_hash, owner_id, student_id, created_at) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(owner_id, student_id) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at')
        .bind(await sha256(raw), owner, studentId, Date.now()).run();
      // Shown once; only its hash is stored. Regenerating revokes the old code.
      return json({ code: `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}` }, 201);
    }

    if (path === '/api/sync' && req.method === 'GET') {
      const since = Number(url.searchParams.get('since') || 0);
      const { results } = await env.DB.prepare(
        'SELECT * FROM records WHERE owner_id = ? AND updated_at > ? ORDER BY updated_at ASC')
        .bind(owner, since).all();
      return json({ now: Date.now(), changes: results.map(rowOut) });
    }
    if (path === '/api/sync' && req.method === 'POST') {
      const b = await body(req);
      if (!b || !Array.isArray(b.changes) || b.changes.length > 500) return err(400, 'bad_changes');
      const applied = [], conflicts = [];
      for (const ch of b.changes) {
        if (!COLLECTIONS.includes(ch.collection) || !ID_RE.test(String(ch.id || '')) ||
            typeof ch.updated_at !== 'number' || ch.data === undefined) {
          conflicts.push({ id: ch.id || null, reason: 'invalid' }); continue;
        }
        const cur = await env.DB.prepare(
          'SELECT * FROM records WHERE owner_id = ? AND collection = ? AND id = ?')
          .bind(owner, ch.collection, ch.id).first();
        if (cur && cur.updated_at > ch.updated_at) {
          conflicts.push({ id: ch.id, collection: ch.collection, server: rowOut(cur) }); continue;
        }
        await env.DB.prepare(
          'INSERT INTO records (owner_id, collection, id, student_id, data, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?) ' +
          'ON CONFLICT(owner_id, collection, id) DO UPDATE SET student_id = excluded.student_id, data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted')
          .bind(owner, ch.collection, ch.id, ch.student_id || null,
            JSON.stringify(ch.data), ch.updated_at, ch.deleted ? 1 : 0).run();
        applied.push(ch.id);
      }
      return json({ now: Date.now(), applied, conflicts });
    }

    const rec = /^\/api\/([a-z]+)(?:\/([^/]+))?$/.exec(path);
    if (rec && COLLECTIONS.includes(rec[1])) {
      const [, collection, rawId] = rec;
      if (!rawId && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT * FROM records WHERE owner_id = ? AND collection = ? AND deleted = 0 ORDER BY updated_at DESC')
          .bind(owner, collection).all();
        return json({ items: results.map(rowOut) });
      }
      const id = decodeURIComponent(rawId || '');
      if (!ID_RE.test(id)) return err(400, 'bad_id');
      if (req.method === 'PUT') {
        const b = await body(req);
        if (!b || b.data === undefined) return err(400, 'bad_data');
        const updatedAt = typeof b.updated_at === 'number' ? b.updated_at : Date.now();
        await env.DB.prepare(
          'INSERT INTO records (owner_id, collection, id, student_id, data, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, 0) ' +
          'ON CONFLICT(owner_id, collection, id) DO UPDATE SET student_id = excluded.student_id, data = excluded.data, updated_at = excluded.updated_at, deleted = 0')
          .bind(owner, collection, id, b.student_id || null, JSON.stringify(b.data), updatedAt).run();
        return json({ ok: true, id, updated_at: updatedAt });
      }
      if (req.method === 'DELETE') {
        await env.DB.prepare(
          'UPDATE records SET deleted = 1, updated_at = ? WHERE owner_id = ? AND collection = ? AND id = ?')
          .bind(Date.now(), owner, collection, id).run();
        return json({ ok: true, id });
      }
    }
    return err(404, 'not_found');
  },
};
