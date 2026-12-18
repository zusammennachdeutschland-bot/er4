// Teacher/student game API. Stores: games (teacher content) and results (nickname, score, answers). No IP, no cookies for students.
import * as busCore from './bus-core.js';
const DAY = 86400000, RETAIN_DAYS = 90, MAX_BODY = 24000, MAX_RESULTS_PER_GAME = 200;
const enc = new TextEncoder();
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const safeEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const newId = () => { const a = crypto.getRandomValues(new Uint8Array(10)); return [...a].map((x) => 'abcdefghjkmnpqrstvwxyz23456789'[x % 30]).join(''); };
async function isTeacher(req, env) {
  const m = /(?:^|; )tk=(\d+)\.([0-9a-f]+)/.exec(req.headers.get('cookie') || '');
  if (!m || Date.now() > Number(m[1])) return false;
  return safeEq(m[2], await hmac(env.SESSION_SECRET, 'teacher.' + m[1]));
}
async function body(req) {
  const t = await req.text(); if (t.length > MAX_BODY) throw new Error('big');
  return JSON.parse(t);
}
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
function cleanGame(c) {
  if (!c || !Array.isArray(c.words) || !Array.isArray(c.odd) || typeof c.sents !== 'string') throw new Error('bad');
  return {
    words: c.words.slice(0, 12).map((w) => ({ de: clip(w.de, 30), mean: clip(w.mean, 40) })).filter((w) => w.de && w.mean),
    odd: c.odd.slice(0, 4).map((q) => ({ w: (q.w || []).slice(0, 4).map((x) => clip(x, 30)), o: Math.min(3, Math.max(0, q.o | 0)) })).filter((q) => q.w.length === 4 && q.w.every(Boolean)),
    sents: c.sents.split('\n').map((s) => clip(s, 100)).filter((s) => s.split(' ').length >= 2).slice(0, 6).join('\n'),
  };
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    try {
      if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);

      if (p === '/api/bus/ws') {
        const code = (url.searchParams.get('code') || busCore.makeCode()).toUpperCase();
        const id = env.BUS.idFromName('room:' + code);
        const headers = new Headers(req.headers);
        headers.set('x-bus-code', code);
        const fwd = new Request('https://bus.internal/ws', { headers, method: 'GET' });
        return env.BUS.get(id).fetch(fwd);
      }
      if (p === '/api/teacher/login' && m === 'POST') {
        if (env.RL && !(await env.RL.limit({ key: 'login' })).success) return json({ error: 'slow down' }, 429);
        // Brute-force defense: global lockout (no IP stored). 5 wrong tries in 15 min locks login for 15 min, even for the right password.
        const now = Date.now(), lk = await env.DB.prepare("SELECT fails, until, first_at FROM lockout WHERE k = 'login'").first();
        if (lk && lk.until > now) return json({ error: 'locked' }, 429, { 'retry-after': String(Math.ceil((lk.until - now) / 1000)) });
        const { password } = await body(req);
        if (!env.TEACHER_PASSWORD || !safeEq(String(password || ''), env.TEACHER_PASSWORD)) {
          const fresh = !lk || now - lk.first_at > 15 * 60000, fails = fresh ? 1 : lk.fails + 1;
          await env.DB.prepare("INSERT INTO lockout (k, fails, until, first_at) VALUES ('login', ?, ?, ?) ON CONFLICT(k) DO UPDATE SET fails = excluded.fails, until = excluded.until, first_at = excluded.first_at")
            .bind(fails, fails >= 5 ? now + 15 * 60000 : 0, fresh ? now : lk.first_at).run();
          await new Promise((r) => setTimeout(r, 400));
          return json({ error: 'wrong' }, 401);
        }
        await env.DB.prepare("DELETE FROM lockout WHERE k = 'login'").run();
        const exp = Date.now() + 14 * DAY, sig = await hmac(env.SESSION_SECRET, 'teacher.' + exp);
        return json({ ok: true }, 200, { 'set-cookie': `tk=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${14 * 86400}` });
      }
      let g;
      if ((g = /^\/api\/play\/([a-z0-9]{10})$/.exec(p)) && m === 'GET') {
        const row = await env.DB.prepare('SELECT title, content FROM games WHERE id = ?').bind(g[1]).first();
        return row ? json({ title: row.title, content: JSON.parse(row.content) }) : json({ error: 'not found' }, 404);
      }
      if ((g = /^\/api\/play\/([a-z0-9]{10})\/result$/.exec(p)) && m === 'POST') {
        if (env.RL && !(await env.RL.limit({ key: 'res:' + (req.headers.get('cf-connecting-ip') || 'x') })).success) return json({ error: 'slow down' }, 429);
        const b = await body(req);
        const game = await env.DB.prepare('SELECT content FROM games WHERE id = ?').bind(g[1]).first();
        if (!game) return json({ error: 'not found' }, 404);
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM results WHERE game_id = ?').bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: 'full' }, 429);
        const name = clip(b.name, 30); if (!name) return json({ error: 'name' }, 400);
        // Practice results only. The score is recomputed here from the stored
        // game content; the client's own ok flags are ignored entirely.
        // q names the item (a word, the odd-one-out answer, or a sentence) and
        // a is what the student picked/typed, so an answer is correct only if
        // it matches the stored correct answer for that item:
        //   word item  -> a is the word itself (meaning/listen/spelling) or its
        //                 stored meaning (meaning pick), or "meaning|True/False"
        //                 for true/false items (verified against the meaning).
        //   odd item   -> a is the stored odd word.  sentence -> a is the sentence.
        // Each item counts once, so repeats cannot inflate the score.
        // Note: game content is public to players, so a determined student can
        // still forge answers; this stops casual score faking, it is not an exam.
        const c = JSON.parse(game.content);
        const norm = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?!]+$/, '');
        const meanOf = new Map(c.words.map((x) => [x.de, x.mean]));
        const oddAnswers = new Set(c.odd.map((q) => q.w[q.o]));
        const sentences = new Set(c.sents.split('\n').filter(Boolean));
        const known = new Set([...meanOf.keys(), ...oddAnswers, ...sentences]);
        const seen = new Set();
        const answers = [];
        for (const raw of (Array.isArray(b.answers) ? b.answers : []).slice(0, 150)) {
          const q = clip(raw.q, 80), a = clip(raw.a, 80);
          if (!known.has(q) || seen.has(q)) continue;
          seen.add(q);
          let ok = false;
          if (sentences.has(q) || oddAnswers.has(q)) ok = norm(a) === norm(q);
          else if (meanOf.has(q)) {
            const tf = /^(.*)\|(True|False)$/.exec(a);
            if (tf) ok = (norm(tf[1]) === norm(meanOf.get(q))) === (tf[2] === 'True');
            else ok = norm(a) === norm(q) || norm(a) === norm(meanOf.get(q));
          }
          answers.push({ q, a, ok });
        }
        if (!answers.length) return json({ error: 'answers' }, 400);
        const total = answers.length, correct = answers.filter((a) => a.ok).length, wrong = total - correct;
        const stars = wrong === 0 ? 3 : wrong <= 2 ? 2 : 1;
        await env.DB.prepare('INSERT INTO results (game_id, name, stars, correct, total, answers, created_at, v) VALUES (?,?,?,?,?,?,?,2)')
          .bind(g[1], name, stars, correct, total, JSON.stringify(answers), Date.now()).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/preset\/(konjugation|woerter)\/result$/.exec(p)) && m === 'POST') {
        if (env.RL && !(await env.RL.limit({ key: 'pres:' + (req.headers.get('cf-connecting-ip') || 'x') })).success) return json({ error: 'slow down' }, 429);
        const b = await body(req);
        const name = clip(b.name, 30); if (!name) return json({ error: 'name' }, 400);
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM preset_results WHERE preset = ?').bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: 'full' }, 429);
        const correct = Math.min(60, Math.max(0, b.correct | 0)), total = Math.min(60, Math.max(0, b.total | 0));
        const detail = JSON.stringify({
          mode: b.mode === 'team' ? 'team' : 'solo',
          name2: clip(b.name2, 30) || null,
          score2: b.score2 === undefined ? null : Math.min(60, Math.max(0, b.score2 | 0)),
          wrong: (Array.isArray(b.wrong) ? b.wrong : []).slice(0, 60).map((x) => ({ q: clip(x.q, 80), mine: clip(x.mine, 80) })),
        });
        await env.DB.prepare('INSERT INTO preset_results (preset, name, correct, total, detail, created_at) VALUES (?,?,?,?,?,?)')
          .bind(g[1], name, correct, total, detail, Date.now()).run();
        return json({ ok: true });
      }
      if (!(await isTeacher(req, env))) return json({ error: 'login' }, 401);
      if (p === '/api/games' && m === 'GET') {
        const r = await env.DB.prepare('SELECT g.id, g.title, g.created_at, (SELECT COUNT(*) FROM results r WHERE r.game_id = g.id) AS plays FROM games g ORDER BY g.created_at DESC LIMIT 100').all();
        return json({ games: r.results });
      }
      if (p === '/api/games' && m === 'POST') {
        const b = await body(req); const content = cleanGame(b.content), id = newId();
        await env.DB.prepare('INSERT INTO games (id, title, content, created_at) VALUES (?,?,?,?)').bind(id, clip(b.title, 60) || 'Game', JSON.stringify(content), Date.now()).run();
        return json({ id });
      }
      if ((g = /^\/api\/games\/([a-z0-9]{10})$/.exec(p)) && m === 'DELETE') {
        await env.DB.prepare('DELETE FROM results WHERE game_id = ?').bind(g[1]).run();
        await env.DB.prepare('DELETE FROM games WHERE id = ?').bind(g[1]).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/games\/([a-z0-9]{10})\/results$/.exec(p)) && m === 'GET') {
        const r = await env.DB.prepare('SELECT id, name, stars, correct, total, answers, created_at, v FROM results WHERE game_id = ? ORDER BY created_at DESC').bind(g[1]).all();
        return json({ results: r.results.map((x) => ({ ...x, answers: JSON.parse(x.answers) })) });
      }
      if ((g = /^\/api\/preset\/(konjugation|woerter)\/results$/.exec(p)) && m === 'GET') {
        const r = await env.DB.prepare('SELECT id, name, correct, total, detail, created_at FROM preset_results WHERE preset = ? ORDER BY created_at DESC').bind(g[1]).all();
        return json({ results: r.results.map((x) => ({ ...x, detail: JSON.parse(x.detail) })) });
      }
      if ((g = /^\/api\/preset-results\/(\d+)$/.exec(p)) && m === 'DELETE') {
        await env.DB.prepare('DELETE FROM preset_results WHERE id = ?').bind(Number(g[1])).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/results\/(\d+)$/.exec(p)) && m === 'DELETE') {
        await env.DB.prepare('DELETE FROM results WHERE id = ?').bind(Number(g[1])).run();
        return json({ ok: true });
      }
      return json({ error: 'not found' }, 404);
    } catch { return json({ error: 'bad request' }, 400); }
  },
  async scheduled(_e, env) {
    await env.DB.prepare('DELETE FROM results WHERE created_at < ?').bind(Date.now() - RETAIN_DAYS * DAY).run();
    await env.DB.prepare('DELETE FROM preset_results WHERE created_at < ?').bind(Date.now() - RETAIN_DAYS * DAY).run();
  },
};

// ——— أتوبيس: غرفة واحدة لكل كود، على Durable Object ———
export class BusRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.room = null;
    this.sockets = new Map(); // ws -> playerId
  }

  async load() {
    if (!this.room) this.room = (await this.state.storage.get('room')) || null;
    return this.room;
  }

  save() {
    if (this.room) return this.state.storage.put('room', this.room);
    return Promise.resolve();
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) {}
  }

  view(playerId) {
    return busCore.viewFor(this.room, playerId);
  }

  broadcast() {
    if (!this.room) return;
    for (const [ws, pid] of this.sockets) {
      this.send(ws, { type: 'state', view: this.view(pid) });
    }
  }

  armAlarm() {
    if (this.room && this.room.phase === 'playing' && this.room.roundEndsAt) {
      return this.state.storage.setAlarm(this.room.roundEndsAt);
    }
    return this.state.storage.deleteAlarm();
  }

  async alarm() {
    await this.load();
    if (this.room && this.room.phase === 'playing' && Date.now() >= this.room.roundEndsAt) {
      busCore.reveal(this.room, {});
      await this.save();
      this.broadcast();
    }
  }

  async fetch(req) {
    const url = new URL(req.url);
    const code = (req.headers.get('x-bus-code') || url.searchParams.get('code') || '').toUpperCase();
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    await this.load();
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    server.addEventListener('message', (ev) => this.onMessage(server, ev.data, code));
    server.addEventListener('close', () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async onClose(ws) {
    const pid = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (this.room && pid) {
      const p = busCore.findPlayer(this.room, pid);
      if (p) p.connected = false;
      await this.save();
      this.broadcast();
    }
  }

  async onMessage(ws, raw, code) {
    let msg = null;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (e) { return; }
    if (!msg || !msg.type) return;

    if (msg.type === 'create') {
      if (!this.room) this.room = busCore.createRoom({ code, name: msg.name });
      const pid = this.room.players[0].id;
      this.sockets.set(ws, pid);
      this.send(ws, { type: 'joined', code: this.room.code, playerId: pid });
      await this.save();
      this.broadcast();
      return;
    }

    if (msg.type === 'join') {
      if (!this.room) return this.send(ws, { type: 'error', message: 'مفيش غرفة بالكود ده.' });
      const r = busCore.joinRoom(this.room, { name: msg.name });
      if (r.error) return this.send(ws, { type: 'error', message: r.error });
      this.sockets.set(ws, r.player.id);
      this.send(ws, { type: 'joined', code: this.room.code, playerId: r.player.id });
      await this.save();
      this.broadcast();
      return;
    }

    if (msg.type === 'resume') {
      const p = this.room && busCore.findPlayer(this.room, msg.playerId);
      if (!p) return this.send(ws, { type: 'error', message: 'الغرفة اتقفلت.' });
      p.connected = true;
      this.sockets.set(ws, p.id);
      this.send(ws, { type: 'joined', code: this.room.code, playerId: p.id });
      await this.save();
      this.broadcast();
      return;
    }

    const pid = this.sockets.get(ws);
    if (!this.room || !pid) return this.send(ws, { type: 'error', message: 'مش في غرفة.' });
    if (this.room.phase === 'playing' && Date.now() >= this.room.roundEndsAt) busCore.reveal(this.room, {});

    let out = null;
    switch (msg.type) {
      case 'start': out = busCore.startRound(this.room, {}); break;
      case 'submit': out = busCore.submitAnswers(this.room, pid, msg.answers || {}); break;
      case 'finish': out = busCore.reveal(this.room, {}); break;
      case 'toggleWrong': out = busCore.toggleWrong(this.room, msg.playerId, msg.category); break;
      case 'setSeconds': busCore.setSeconds(this.room, msg.seconds); out = { ok: true }; break;
      case 'setCategories': out = busCore.setCategories(this.room, msg.categories); break;
      // جولة جديدة: حرف جديد وفاضي للكل، والمجموع التراكمي بيفضل زي ما هو
      case 'again': out = busCore.startRound(this.room, {}); break;
      case 'lobby': busCore.resetGame(this.room); out = { ok: true }; break;
      default: out = { error: 'أمر غير معروف.' };
    }
    if (out && out.error) this.send(ws, { type: 'error', message: out.error });
    await this.save();
    await this.armAlarm();
    this.broadcast();
  }
}
