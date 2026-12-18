var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// bus-core.js
var DEFAULT_CATEGORIES = ["\u0627\u0633\u0645", "\u062D\u064A\u0648\u0627\u0646", "\u0646\u0628\u0627\u062A", "\u0628\u0644\u0627\u062F", "\u0623\u0643\u0644\u0629", "\u0645\u0647\u0646\u0629"];
var LETTERS = "\u0627\u0628\u062A\u062B\u062C\u062D\u062E\u062F\u0631\u0632\u0633\u0634\u0635\u0637\u0639\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064A".split("");
var POINTS_UNIQUE = 20;
var POINTS_DUP = 10;
var DEFAULT_SECONDS = 90;
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode(rng = Math.random) {
  let out = "";
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return out;
}
__name(makeCode, "makeCode");
function makeId(rng = Math.random) {
  return Math.floor(rng() * 1e9).toString(36) + Math.floor(rng() * 1e9).toString(36);
}
__name(makeId, "makeId");
function normalizeAr(s) {
  return String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647").replace(/ؤ/g, "\u0648").replace(/ئ/g, "\u064A").replace(/[^\u0621-\u064A0-9A-Za-z]/g, "").trim();
}
__name(normalizeAr, "normalizeAr");
function startsWithLetter(answer, letter) {
  const f = normalizeAr(answer);
  return f.length > 0 && f[0] === letter;
}
__name(startsWithLetter, "startsWithLetter");
function pickLetter(used = [], rng = Math.random) {
  const left = LETTERS.filter((l) => !used.includes(l));
  const pool = left.length ? left : LETTERS;
  return pool[Math.floor(rng() * pool.length)];
}
__name(pickLetter, "pickLetter");
function createRoom({ code, name, now = Date.now(), rng = Math.random }) {
  const host = { id: makeId(rng), name: String(name || "").trim() || "\u0644\u0627\u0639\u0628 \u0661", answers: {}, connected: true };
  return {
    code,
    createdAt: now,
    players: [host],
    phase: "lobby",
    round: 0,
    letter: null,
    seconds: DEFAULT_SECONDS,
    roundEndsAt: null,
    usedLetters: [],
    categories: [...DEFAULT_CATEGORIES],
    scores: { [host.id]: 0 },
    wrong: {},
    lastResult: null
  };
}
__name(createRoom, "createRoom");
function findPlayer(room, id) {
  return room.players.find((p) => p.id === id);
}
__name(findPlayer, "findPlayer");
function joinRoom(room, { name, rng = Math.random }) {
  if (room.players.length >= 2) return { error: "\u0627\u0644\u063A\u0631\u0641\u0629 \u0645\u0644\u064A\u0627\u0646\u0629 \u062E\u0644\u0627\u0635." };
  const player = { id: makeId(rng), name: String(name || "").trim() || "\u0644\u0627\u0639\u0628 \u0662", answers: {}, connected: true };
  room.players.push(player);
  room.scores[player.id] = room.scores[player.id] || 0;
  return { player };
}
__name(joinRoom, "joinRoom");
function setSeconds(room, seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s)) return;
  room.seconds = Math.min(180, Math.max(30, Math.round(s)));
}
__name(setSeconds, "setSeconds");
function setCategories(room, cats) {
  if (!Array.isArray(cats)) return { error: "\u0641\u0626\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." };
  const clean = cats.map((c) => String(c || "").trim().slice(0, 14)).filter(Boolean).slice(0, 6);
  if (clean.length < 2) return { error: "\u0644\u0627\u0632\u0645 \u0641\u0626\u062A\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." };
  room.categories = clean;
  return { ok: true };
}
__name(setCategories, "setCategories");
function startRound(room, { now = Date.now(), rng = Math.random } = {}) {
  if (room.players.length < 2) return { error: "\u0645\u0633\u062A\u0646\u064A \u0627\u0644\u0644\u0627\u0639\u0628 \u0627\u0644\u062A\u0627\u0646\u064A." };
  room.round += 1;
  room.letter = pickLetter(room.usedLetters, rng);
  room.usedLetters.push(room.letter);
  room.phase = "playing";
  room.roundEndsAt = now + room.seconds * 1e3;
  room.lastResult = null;
  room.wrong = {};
  for (const p of room.players) p.answers = {};
  return { ok: true };
}
__name(startRound, "startRound");
function submitAnswers(room, playerId, answers) {
  const p = findPlayer(room, playerId);
  if (!p || room.phase !== "playing") return { error: "\u0645\u0641\u064A\u0634 \u062C\u0648\u0644\u0629 \u0634\u063A\u0627\u0644\u0629." };
  const clean = {};
  for (const c of room.categories) {
    const v = String(answers && answers[c] || "").trim().slice(0, 40);
    if (v) clean[c] = v;
  }
  p.answers = clean;
  return { ok: true };
}
__name(submitAnswers, "submitAnswers");
function computeScores(room) {
  const [a, b] = room.players;
  const rows = {};
  const totals = {};
  for (const p of room.players) {
    rows[p.id] = {};
    totals[p.id] = 0;
  }
  const mark = /* @__PURE__ */ __name((p, cat, raw, ok, dup) => {
    let points = 0;
    let status = "\u0641\u0627\u0636\u064A";
    if (raw && !ok) status = "\u062D\u0631\u0641 \u063A\u0644\u0637";
    else if (raw && ok) {
      points = dup ? POINTS_DUP : POINTS_UNIQUE;
      status = dup ? "\u0645\u062A\u0643\u0631\u0631" : "\u0635\u062D";
    }
    if (raw && room.wrong[p.id] && room.wrong[p.id][cat]) {
      points = 0;
      status = "\u0627\u062A\u0634\u0627\u0644";
    }
    rows[p.id][cat] = { answer: raw, points, status };
    totals[p.id] += points;
  }, "mark");
  for (const cat of room.categories) {
    const rawA = a ? a.answers[cat] || "" : "";
    const rawB = b ? b.answers[cat] || "" : "";
    const okA = startsWithLetter(rawA, room.letter);
    const okB = startsWithLetter(rawB, room.letter);
    const same = okA && okB && normalizeAr(rawA) === normalizeAr(rawB);
    if (a) mark(a, cat, rawA, okA, same);
    if (b) mark(b, cat, rawB, okB, same);
  }
  return { rows, totals };
}
__name(computeScores, "computeScores");
function reveal(room, { now = Date.now() } = {}) {
  if (room.phase !== "playing") return { error: "\u0645\u0641\u064A\u0634 \u062C\u0648\u0644\u0629 \u0634\u063A\u0627\u0644\u0629." };
  room.phase = "reveal";
  const { rows, totals } = computeScores(room);
  room.lastResult = { rows, totals, letter: room.letter, round: room.round, at: now };
  for (const id of Object.keys(totals)) room.scores[id] = (room.scores[id] || 0) + totals[id];
  return { ok: true };
}
__name(reveal, "reveal");
function toggleWrong(room, targetId, category) {
  if (room.phase !== "reveal") return { error: "\u0644\u0633\u0647 \u0645\u0634 \u0648\u0642\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629." };
  if (!room.categories.includes(category)) return { error: "\u0641\u0626\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629." };
  room.wrong[targetId] = room.wrong[targetId] || {};
  if (room.wrong[targetId][category]) delete room.wrong[targetId][category];
  else room.wrong[targetId][category] = true;
  const old = room.lastResult ? room.lastResult.totals : null;
  const { rows, totals } = computeScores(room);
  room.lastResult = { ...room.lastResult, rows, totals };
  for (const id of Object.keys(totals)) {
    if (old && typeof old[id] === "number") room.scores[id] = (room.scores[id] || 0) - old[id] + totals[id];
  }
  return { ok: true };
}
__name(toggleWrong, "toggleWrong");
function resetGame(room) {
  for (const p of room.players) {
    room.scores[p.id] = 0;
    p.answers = {};
  }
  room.round = 0;
  room.usedLetters = [];
  room.phase = "lobby";
  room.letter = null;
  room.roundEndsAt = null;
  room.lastResult = null;
  room.wrong = {};
}
__name(resetGame, "resetGame");
function viewFor(room, playerId, now = Date.now()) {
  const me = findPlayer(room, playerId);
  const players = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    connected: p.connected !== false,
    submitted: room.phase === "playing" ? Object.keys(p.answers).length > 0 : void 0,
    score: room.scores[p.id] || 0,
    answers: room.phase === "playing" && p.id !== playerId ? void 0 : p.answers
  }));
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    letter: room.letter,
    seconds: room.seconds,
    roundEndsAt: room.roundEndsAt,
    serverNow: now,
    categories: room.categories,
    players,
    you: me ? me.id : null,
    result: room.phase === "reveal" ? room.lastResult : null,
    canStart: room.players.length === 2
  };
}
__name(viewFor, "viewFor");

// worker.js
var DAY = 864e5;
var RETAIN_DAYS = 90;
var MAX_BODY = 24e3;
var MAX_RESULTS_PER_GAME = 200;
var enc = new TextEncoder();
var json = /* @__PURE__ */ __name((o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } }), "json");
var hex = /* @__PURE__ */ __name((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), "hex");
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
__name(hmac, "hmac");
var safeEq = /* @__PURE__ */ __name((a, b) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}, "safeEq");
var newId = /* @__PURE__ */ __name(() => {
  const a = crypto.getRandomValues(new Uint8Array(10));
  return [...a].map((x) => "abcdefghjkmnpqrstvwxyz23456789"[x % 30]).join("");
}, "newId");
async function isTeacher(req, env) {
  const m = /(?:^|; )tk=(\d+)\.([0-9a-f]+)/.exec(req.headers.get("cookie") || "");
  if (!m || Date.now() > Number(m[1])) return false;
  return safeEq(m[2], await hmac(env.SESSION_SECRET, "teacher." + m[1]));
}
__name(isTeacher, "isTeacher");
async function body(req) {
  const t = await req.text();
  if (t.length > MAX_BODY) throw new Error("big");
  return JSON.parse(t);
}
__name(body, "body");
var clip = /* @__PURE__ */ __name((s, n) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n), "clip");
function cleanGame(c) {
  if (!c || !Array.isArray(c.words) || !Array.isArray(c.odd) || typeof c.sents !== "string") throw new Error("bad");
  return {
    words: c.words.slice(0, 12).map((w) => ({ de: clip(w.de, 30), mean: clip(w.mean, 40) })).filter((w) => w.de && w.mean),
    odd: c.odd.slice(0, 4).map((q) => ({ w: (q.w || []).slice(0, 4).map((x) => clip(x, 30)), o: Math.min(3, Math.max(0, q.o | 0)) })).filter((q) => q.w.length === 4 && q.w.every(Boolean)),
    sents: c.sents.split("\n").map((s) => clip(s, 100)).filter((s) => s.split(" ").length >= 2).slice(0, 6).join("\n")
  };
}
__name(cleanGame, "cleanGame");
var worker_default = {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    try {
      if (!p.startsWith("/api/")) return env.ASSETS.fetch(req);
      if (p === "/api/bus/ws") {
        const code = (url.searchParams.get("code") || makeCode()).toUpperCase();
        const id = env.BUS.idFromName("room:" + code);
        const headers = new Headers(req.headers);
        headers.set("x-bus-code", code);
        const fwd = new Request("https://bus.internal/ws", { headers, method: "GET" });
        return env.BUS.get(id).fetch(fwd);
      }
      if (p === "/api/teacher/login" && m === "POST") {
        if (env.RL && !(await env.RL.limit({ key: "login" })).success) return json({ error: "slow down" }, 429);
        const now = Date.now(), lk = await env.DB.prepare("SELECT fails, until, first_at FROM lockout WHERE k = 'login'").first();
        if (lk && lk.until > now) return json({ error: "locked" }, 429, { "retry-after": String(Math.ceil((lk.until - now) / 1e3)) });
        const { password } = await body(req);
        if (!env.TEACHER_PASSWORD || !safeEq(String(password || ""), env.TEACHER_PASSWORD)) {
          const fresh = !lk || now - lk.first_at > 15 * 6e4, fails = fresh ? 1 : lk.fails + 1;
          await env.DB.prepare("INSERT INTO lockout (k, fails, until, first_at) VALUES ('login', ?, ?, ?) ON CONFLICT(k) DO UPDATE SET fails = excluded.fails, until = excluded.until, first_at = excluded.first_at").bind(fails, fails >= 5 ? now + 15 * 6e4 : 0, fresh ? now : lk.first_at).run();
          await new Promise((r) => setTimeout(r, 400));
          return json({ error: "wrong" }, 401);
        }
        await env.DB.prepare("DELETE FROM lockout WHERE k = 'login'").run();
        const exp = Date.now() + 14 * DAY, sig = await hmac(env.SESSION_SECRET, "teacher." + exp);
        return json({ ok: true }, 200, { "set-cookie": `tk=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${14 * 86400}` });
      }
      let g;
      if ((g = /^\/api\/play\/([a-z0-9]{10})$/.exec(p)) && m === "GET") {
        const row = await env.DB.prepare("SELECT title, content FROM games WHERE id = ?").bind(g[1]).first();
        return row ? json({ title: row.title, content: JSON.parse(row.content) }) : json({ error: "not found" }, 404);
      }
      if ((g = /^\/api\/play\/([a-z0-9]{10})\/result$/.exec(p)) && m === "POST") {
        if (env.RL && !(await env.RL.limit({ key: "res:" + (req.headers.get("cf-connecting-ip") || "x") })).success) return json({ error: "slow down" }, 429);
        const b = await body(req);
        const game = await env.DB.prepare("SELECT content FROM games WHERE id = ?").bind(g[1]).first();
        if (!game) return json({ error: "not found" }, 404);
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM results WHERE game_id = ?").bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: "full" }, 429);
        const name = clip(b.name, 30);
        if (!name) return json({ error: "name" }, 400);
        const c = JSON.parse(game.content);
        const norm = /* @__PURE__ */ __name((x) => String(x ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.?!]+$/, ""), "norm");
        const meanOf = new Map(c.words.map((x) => [x.de, x.mean]));
        const oddAnswers = new Set(c.odd.map((q) => q.w[q.o]));
        const sentences = new Set(c.sents.split("\n").filter(Boolean));
        const known = /* @__PURE__ */ new Set([...meanOf.keys(), ...oddAnswers, ...sentences]);
        const seen = /* @__PURE__ */ new Set();
        const answers = [];
        for (const raw of (Array.isArray(b.answers) ? b.answers : []).slice(0, 150)) {
          const q = clip(raw.q, 80), a = clip(raw.a, 80);
          if (!known.has(q) || seen.has(q)) continue;
          seen.add(q);
          let ok = false;
          if (sentences.has(q) || oddAnswers.has(q)) ok = norm(a) === norm(q);
          else if (meanOf.has(q)) {
            const tf = /^(.*)\|(True|False)$/.exec(a);
            if (tf) ok = norm(tf[1]) === norm(meanOf.get(q)) === (tf[2] === "True");
            else ok = norm(a) === norm(q) || norm(a) === norm(meanOf.get(q));
          }
          answers.push({ q, a, ok });
        }
        if (!answers.length) return json({ error: "answers" }, 400);
        const total = answers.length, correct = answers.filter((a) => a.ok).length, wrong = total - correct;
        const stars = wrong === 0 ? 3 : wrong <= 2 ? 2 : 1;
        await env.DB.prepare("INSERT INTO results (game_id, name, stars, correct, total, answers, created_at, v) VALUES (?,?,?,?,?,?,?,2)").bind(g[1], name, stars, correct, total, JSON.stringify(answers), Date.now()).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/preset\/(konjugation|woerter)\/result$/.exec(p)) && m === "POST") {
        if (env.RL && !(await env.RL.limit({ key: "pres:" + (req.headers.get("cf-connecting-ip") || "x") })).success) return json({ error: "slow down" }, 429);
        const b = await body(req);
        const name = clip(b.name, 30);
        if (!name) return json({ error: "name" }, 400);
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM preset_results WHERE preset = ?").bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: "full" }, 429);
        const correct = Math.min(60, Math.max(0, b.correct | 0)), total = Math.min(60, Math.max(0, b.total | 0));
        const detail = JSON.stringify({
          mode: b.mode === "team" ? "team" : "solo",
          name2: clip(b.name2, 30) || null,
          score2: b.score2 === void 0 ? null : Math.min(60, Math.max(0, b.score2 | 0)),
          wrong: (Array.isArray(b.wrong) ? b.wrong : []).slice(0, 60).map((x) => ({ q: clip(x.q, 80), mine: clip(x.mine, 80) }))
        });
        await env.DB.prepare("INSERT INTO preset_results (preset, name, correct, total, detail, created_at) VALUES (?,?,?,?,?,?)").bind(g[1], name, correct, total, detail, Date.now()).run();
        return json({ ok: true });
      }
      if (!await isTeacher(req, env)) return json({ error: "login" }, 401);
      if (p === "/api/games" && m === "GET") {
        const r = await env.DB.prepare("SELECT g.id, g.title, g.created_at, (SELECT COUNT(*) FROM results r WHERE r.game_id = g.id) AS plays FROM games g ORDER BY g.created_at DESC LIMIT 100").all();
        return json({ games: r.results });
      }
      if (p === "/api/games" && m === "POST") {
        const b = await body(req);
        const content = cleanGame(b.content), id = newId();
        await env.DB.prepare("INSERT INTO games (id, title, content, created_at) VALUES (?,?,?,?)").bind(id, clip(b.title, 60) || "Game", JSON.stringify(content), Date.now()).run();
        return json({ id });
      }
      if ((g = /^\/api\/games\/([a-z0-9]{10})$/.exec(p)) && m === "DELETE") {
        await env.DB.prepare("DELETE FROM results WHERE game_id = ?").bind(g[1]).run();
        await env.DB.prepare("DELETE FROM games WHERE id = ?").bind(g[1]).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/games\/([a-z0-9]{10})\/results$/.exec(p)) && m === "GET") {
        const r = await env.DB.prepare("SELECT id, name, stars, correct, total, answers, created_at, v FROM results WHERE game_id = ? ORDER BY created_at DESC").bind(g[1]).all();
        return json({ results: r.results.map((x) => ({ ...x, answers: JSON.parse(x.answers) })) });
      }
      if ((g = /^\/api\/preset\/(konjugation|woerter)\/results$/.exec(p)) && m === "GET") {
        const r = await env.DB.prepare("SELECT id, name, correct, total, detail, created_at FROM preset_results WHERE preset = ? ORDER BY created_at DESC").bind(g[1]).all();
        return json({ results: r.results.map((x) => ({ ...x, detail: JSON.parse(x.detail) })) });
      }
      if ((g = /^\/api\/preset-results\/(\d+)$/.exec(p)) && m === "DELETE") {
        await env.DB.prepare("DELETE FROM preset_results WHERE id = ?").bind(Number(g[1])).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/results\/(\d+)$/.exec(p)) && m === "DELETE") {
        await env.DB.prepare("DELETE FROM results WHERE id = ?").bind(Number(g[1])).run();
        return json({ ok: true });
      }
      return json({ error: "not found" }, 404);
    } catch {
      return json({ error: "bad request" }, 400);
    }
  },
  async scheduled(_e, env) {
    await env.DB.prepare("DELETE FROM results WHERE created_at < ?").bind(Date.now() - RETAIN_DAYS * DAY).run();
    await env.DB.prepare("DELETE FROM preset_results WHERE created_at < ?").bind(Date.now() - RETAIN_DAYS * DAY).run();
  }
};
var BusRoom = class {
  static {
    __name(this, "BusRoom");
  }
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.room = null;
    this.sockets = /* @__PURE__ */ new Map();
  }
  async load() {
    if (!this.room) this.room = await this.state.storage.get("room") || null;
    return this.room;
  }
  save() {
    if (this.room) return this.state.storage.put("room", this.room);
    return Promise.resolve();
  }
  send(ws, obj) {
    try {
      ws.send(JSON.stringify(obj));
    } catch (e) {
    }
  }
  view(playerId) {
    return viewFor(this.room, playerId);
  }
  broadcast() {
    if (!this.room) return;
    for (const [ws, pid] of this.sockets) {
      this.send(ws, { type: "state", view: this.view(pid) });
    }
  }
  armAlarm() {
    if (this.room && this.room.phase === "playing" && this.room.roundEndsAt) {
      return this.state.storage.setAlarm(this.room.roundEndsAt);
    }
    return this.state.storage.deleteAlarm();
  }
  async alarm() {
    await this.load();
    if (this.room && this.room.phase === "playing" && Date.now() >= this.room.roundEndsAt) {
      reveal(this.room, {});
      await this.save();
      this.broadcast();
    }
  }
  async fetch(req) {
    const url = new URL(req.url);
    const code = (req.headers.get("x-bus-code") || url.searchParams.get("code") || "").toUpperCase();
    if (req.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 426 });
    await this.load();
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    server.addEventListener("message", (ev) => this.onMessage(server, ev.data, code));
    server.addEventListener("close", () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }
  async onClose(ws) {
    const pid = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (this.room && pid) {
      const p = findPlayer(this.room, pid);
      if (p) p.connected = false;
      await this.save();
      this.broadcast();
    }
  }
  async onMessage(ws, raw, code) {
    let msg = null;
    try {
      msg = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch (e) {
      return;
    }
    if (!msg || !msg.type) return;
    if (msg.type === "create") {
      if (!this.room) this.room = createRoom({ code, name: msg.name });
      const pid2 = this.room.players[0].id;
      this.sockets.set(ws, pid2);
      this.send(ws, { type: "joined", code: this.room.code, playerId: pid2 });
      await this.save();
      this.broadcast();
      return;
    }
    if (msg.type === "join") {
      if (!this.room) return this.send(ws, { type: "error", message: "\u0645\u0641\u064A\u0634 \u063A\u0631\u0641\u0629 \u0628\u0627\u0644\u0643\u0648\u062F \u062F\u0647." });
      const r = joinRoom(this.room, { name: msg.name });
      if (r.error) return this.send(ws, { type: "error", message: r.error });
      this.sockets.set(ws, r.player.id);
      this.send(ws, { type: "joined", code: this.room.code, playerId: r.player.id });
      await this.save();
      this.broadcast();
      return;
    }
    if (msg.type === "resume") {
      const p = this.room && findPlayer(this.room, msg.playerId);
      if (!p) return this.send(ws, { type: "error", message: "\u0627\u0644\u063A\u0631\u0641\u0629 \u0627\u062A\u0642\u0641\u0644\u062A." });
      p.connected = true;
      this.sockets.set(ws, p.id);
      this.send(ws, { type: "joined", code: this.room.code, playerId: p.id });
      await this.save();
      this.broadcast();
      return;
    }
    const pid = this.sockets.get(ws);
    if (!this.room || !pid) return this.send(ws, { type: "error", message: "\u0645\u0634 \u0641\u064A \u063A\u0631\u0641\u0629." });
    if (this.room.phase === "playing" && Date.now() >= this.room.roundEndsAt) reveal(this.room, {});
    let out = null;
    switch (msg.type) {
      case "start":
        out = startRound(this.room, {});
        break;
      case "submit":
        out = submitAnswers(this.room, pid, msg.answers || {});
        break;
      case "finish":
        out = reveal(this.room, {});
        break;
      case "toggleWrong":
        out = toggleWrong(this.room, msg.playerId, msg.category);
        break;
      case "setSeconds":
        setSeconds(this.room, msg.seconds);
        out = { ok: true };
        break;
      case "setCategories":
        out = setCategories(this.room, msg.categories);
        break;
      case "again":
        resetGame(this.room);
        out = startRound(this.room, {});
        break;
      case "lobby":
        resetGame(this.room);
        out = { ok: true };
        break;
      default:
        out = { error: "\u0623\u0645\u0631 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641." };
    }
    if (out && out.error) this.send(ws, { type: "error", message: out.error });
    await this.save();
    await this.armAlarm();
    this.broadcast();
  }
};
export {
  BusRoom,
  worker_default as default
};
//# sourceMappingURL=worker.js.map
