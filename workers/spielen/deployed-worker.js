var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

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
async function isPreset(env, req, id) {
  try {
    const r = await env.ASSETS.fetch(new URL("/presets.json", req.url));
    const l = await r.json();
    return Array.isArray(l) && l.some((x) => x && x.id === id);
  } catch {
    return false;
  }
}
__name(isPreset, "isPreset");
async function isTeacher(req, env) {
  const m = /(?:^|; )tk=(\d+)\.([0-9a-f]+)/.exec(req.headers.get("cookie") || "");
  if (!m || Date.now() > Number(m[1])) return false;
  return safeEq(m[2], await hmac(env.SESSION_SECRET, "teacher." + m[1]));
}
__name(isTeacher, "isTeacher");
async function body(req, max = MAX_BODY) {
  const t = await req.text();
  if (t.length > max) throw new Error("big");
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
var SYNC_MAX = 9e5;
var corsSync = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,PUT,POST,OPTIONS", "access-control-max-age": "86400" };
var sjson = /* @__PURE__ */ __name((o, s = 200) => json(o, s, corsSync), "sjson");
var syncReady = false;
async function syncInit(env) {
  if (syncReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS er4_sync (id INTEGER PRIMARY KEY CHECK (id = 1), v INTEGER NOT NULL, blob TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
  syncReady = true;
}
__name(syncInit, "syncInit");
async function syncAuthed(req, env) {
  const m = /^Bearer (\d+)\.([0-9a-f]+)$/.exec(req.headers.get("authorization") || "");
  if (!m || Date.now() > Number(m[1])) return false;
  return safeEq(m[2], await hmac(env.SESSION_SECRET, "sync." + m[1]));
}
__name(syncAuthed, "syncAuthed");
async function syncRoute(req, env, p, m) {
  if (m === "OPTIONS") return new Response(null, { status: 204, headers: corsSync });
  if (!env.SYNC_CODE_HASH) return sjson({ error: "not_configured" }, 503);
  await syncInit(env);
  if (p === "/api/sync/auth" && m === "POST") {
    const now = Date.now(), lk = await env.DB.prepare("SELECT fails, until, first_at FROM lockout WHERE k = 'sync'").first();
    if (lk && lk.until > now) return sjson({ error: "locked" }, 429);
    const { auth } = await body(req);
    const h = hex(await crypto.subtle.digest("SHA-256", enc.encode("er4sync:" + String(auth || ""))));
    if (!safeEq(h, env.SYNC_CODE_HASH)) {
      const fresh = !lk || now - lk.first_at > 15 * 6e4, fails = fresh ? 1 : lk.fails + 1;
      await env.DB.prepare("INSERT INTO lockout (k, fails, until, first_at) VALUES ('sync', ?, ?, ?) ON CONFLICT(k) DO UPDATE SET fails = excluded.fails, until = excluded.until, first_at = excluded.first_at").bind(fails, fails >= 5 ? now + 15 * 6e4 : 0, fresh ? now : lk.first_at).run();
      await new Promise((r) => setTimeout(r, 400));
      return sjson({ error: "wrong" }, 401);
    }
    await env.DB.prepare("DELETE FROM lockout WHERE k = 'sync'").run();
    const exp = now + 60 * DAY;
    return sjson({ token: exp + "." + await hmac(env.SESSION_SECRET, "sync." + exp) });
  }
  if (p === "/api/sync" && (m === "GET" || m === "PUT")) {
    if (!await syncAuthed(req, env)) return sjson({ error: "auth" }, 401);
    const cur = await env.DB.prepare("SELECT v, blob, updated_at FROM er4_sync WHERE id = 1").first();
    if (m === "GET") return cur ? sjson(cur) : sjson({ v: 0, blob: null, updated_at: 0 });
    const t = await req.text();
    if (t.length > SYNC_MAX) return sjson({ error: "big" }, 413);
    const b = JSON.parse(t);
    if (typeof b.blob !== "string" || !/^[A-Za-z0-9+/=_-]+$/.test(b.blob) || b.blob.length < 40) return sjson({ error: "bad" }, 400);
    const base = cur ? cur.v : 0;
    if ((b.base | 0) !== base) return sjson({ error: "conflict", v: cur.v, blob: cur.blob, updated_at: cur.updated_at }, 409);
    const v = base + 1, at = Date.now();
    await env.DB.prepare("INSERT INTO er4_sync (id, v, blob, updated_at) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v, blob = excluded.blob, updated_at = excluded.updated_at").bind(v, b.blob, at).run();
    return sjson({ ok: true, v, updated_at: at });
  }
  return sjson({ error: "not found" }, 404);
}
__name(syncRoute, "syncRoute");
var colsOk = false;
async function ensureCols(env) {
  if (colsOk) return;
  for (const c of ["secs INTEGER", "kind TEXT"]) {
    try {
      await env.DB.prepare("ALTER TABLE results ADD COLUMN " + c).run();
    } catch {
    }
  }
  colsOk = true;
}
__name(ensureCols, "ensureCols");
var worker_default = {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    try {
      if (m === "GET" && /^\/[pt]\/[a-z0-9]{10}\/?$/.test(p) && !url.searchParams.has("old")) {
        const r = await env.ASSETS.fetch(new URL("/s/student", req.url));
        if (r.ok) return new Response(r.body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
      }
      if (!p.startsWith("/api/")) return env.ASSETS.fetch(req);
      if (p === "/api/sync" || p.startsWith("/api/sync/")) {
        try {
          return await syncRoute(req, env, p, m);
        } catch {
          return sjson({ error: "bad" }, 400);
        }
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
      if ((g = /^\/api\/play\/([a-z0-9]{10})\/live$/.exec(p)) && m === "POST") {
        if (env.RL && !(await env.RL.limit({ key: "live:" + (req.headers.get("cf-connecting-ip") || "x") })).success) return json({ ok: false }, 429);
        const b = await body(req);
        const sid = clip(b.sid, 24);
        if (!sid) return json({ error: "sid" }, 400);
        const gm = await env.DB.prepare("SELECT 1 AS x FROM games WHERE id = ?").bind(g[1]).first();
        if (!gm) return json({ error: "not found" }, 404);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS live_play (game_id TEXT NOT NULL, sid TEXT NOT NULL, name TEXT, kind TEXT, n INTEGER, of_n INTEGER, correct INTEGER, last TEXT, secs INTEGER, started INTEGER, updated INTEGER, done INTEGER, PRIMARY KEY (game_id, sid))").run();
        const now = Date.now(), ni = /* @__PURE__ */ __name((x, mx) => Math.min(mx, Math.max(0, x | 0)), "ni");
        await env.DB.prepare("INSERT INTO live_play (game_id, sid, name, kind, n, of_n, correct, last, secs, started, updated, done) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(game_id, sid) DO UPDATE SET name=excluded.name, kind=excluded.kind, n=excluded.n, of_n=excluded.of_n, correct=excluded.correct, last=excluded.last, secs=excluded.secs, updated=excluded.updated, done=excluded.done").bind(g[1], sid, clip(b.name, 61), clip(b.kind, 20), ni(b.n, 999), ni(b.of, 999), ni(b.correct, 999), b.last === "ok" ? "ok" : b.last === "no" ? "no" : "", ni(b.secs, 36e3), now - ni(b.secs, 36e3) * 1e3, now, b.done ? 1 : 0).run();
        await env.DB.prepare("DELETE FROM live_play WHERE updated < ?").bind(now - 6 * 3600 * 1e3).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/play\/([a-z0-9]{10})\/result$/.exec(p)) && m === "POST") {
        if (env.RL && !(await env.RL.limit({ key: "res:" + (req.headers.get("cf-connecting-ip") || "x") })).success) return json({ error: "slow down" }, 429);
        const b = await body(req);
        await ensureCols(env);
        const game = await env.DB.prepare("SELECT content FROM games WHERE id = ?").bind(g[1]).first();
        if (!game) return json({ error: "not found" }, 404);
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM results WHERE game_id = ?").bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: "full" }, 429);
        const name = clip(b.name, 61);
        if (!name) return json({ error: "name" }, 400);
        if (b.race === true) {
          const rtotal = Math.min(999, Math.max(0, b.total | 0)), rcorrect = Math.min(rtotal, Math.max(0, b.correct | 0));
          if (!rtotal) return json({ error: "answers" }, 400);
          const rans = (Array.isArray(b.wrong) ? b.wrong : []).slice(0, 60).map((a) => ({ q: clip(a && a.q, 80), a: clip(a && a.mine, 80), ok: false }));
          const rstars = rtotal - rcorrect === 0 ? 3 : rtotal - rcorrect <= 2 ? 2 : 1;
          await ensureCols(env);
          await env.DB.prepare("INSERT INTO results (game_id, name, stars, correct, total, answers, created_at, v, secs, kind) VALUES (?,?,?,?,?,?,?,2,?,?)").bind(g[1], name, rstars, rcorrect, rtotal, JSON.stringify(rans), Date.now(), Math.min(36e3, Math.max(0, b.secs | 0)), b.kind === "race-team" ? "race-team" : "race").run();
          return json({ ok: true });
        }
        const c = JSON.parse(game.content);
        const known = /* @__PURE__ */ new Set([...c.words.map((x) => x.de), ...c.odd.map((q) => q.w[q.o]), ...c.sents.split("\n").filter(Boolean)]);
        const answers = (Array.isArray(b.answers) ? b.answers : []).slice(0, 150).map((a) => ({ q: clip(a.q, 80), a: clip(a.a, 80), ok: !!a.ok })).filter((a) => known.has(a.q));
        if (!answers.length) return json({ error: "answers" }, 400);
        const secs = Math.min(36e3, Math.max(0, b.secs | 0)), kind = ["quiz", "team-quiz", "penalty"].includes(b.kind) ? b.kind : null;
        const total = answers.length, correct = answers.filter((a) => a.ok).length, wrong = total - correct;
        const stars = wrong === 0 ? 3 : wrong <= 2 ? 2 : 1;
        await env.DB.prepare("INSERT INTO results (game_id, name, stars, correct, total, answers, created_at, v, secs, kind) VALUES (?,?,?,?,?,?,?,2,?,?)").bind(g[1], name, stars, correct, total, JSON.stringify(answers), Date.now(), secs, kind).run();
        return json({ ok: true });
      }
      if ((g = /^\/api\/preset\/([a-z][a-z0-9]{2,23})\/result$/.exec(p)) && m === "POST" && await isPreset(env, req, g[1])) {
        if (env.RL && !(await env.RL.limit({ key: "pres:" + (req.headers.get("cf-connecting-ip") || "x") })).success) return json({ error: "slow down" }, 429);
        const b = await body(req);
        const name = clip(b.name, 30);
        if (!name) return json({ error: "name" }, 400);
        const aid = typeof b.aid === "string" && /^[a-z0-9]{8,40}$/.test(b.aid) ? b.aid : null;
        const running = b.running === true;
        const correct = Math.min(999, Math.max(0, b.correct | 0)), total = Math.min(999, Math.max(0, b.total | 0));
        const detail = JSON.stringify({
          mode: b.mode === "team" ? "team" : "solo",
          name2: clip(b.name2, 30) || null,
          score2: b.score2 === void 0 ? null : Math.min(999, Math.max(0, b.score2 | 0)),
          game: b.game === "mystery" || b.game === "bamboozle" ? b.game : null,
          wrong: (Array.isArray(b.wrong) ? b.wrong : []).slice(0, 60).map((x) => ({ q: clip(x.q, 200), mine: clip(x.mine, 200) })),
          running,
          of: Math.min(60, Math.max(0, b.of | 0)),
          aid
        });
        if (aid) {
          const ex = await env.DB.prepare("SELECT id, detail FROM preset_results WHERE preset = ? AND json_extract(detail, '$.aid') = ? LIMIT 1").bind(g[1], aid).first();
          if (ex) {
            if (running) {
              let d0 = {};
              try {
                d0 = JSON.parse(ex.detail);
              } catch {
              }
              if (d0.running === false) return json({ ok: true });
            }
            await env.DB.prepare("UPDATE preset_results SET name = ?, correct = ?, total = ?, detail = ?, created_at = ? WHERE id = ?").bind(name, correct, total, detail, Date.now(), ex.id).run();
            return json({ ok: true });
          }
        }
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM preset_results WHERE preset = ?").bind(g[1]).first();
        if (n.n >= MAX_RESULTS_PER_GAME) return json({ error: "full" }, 429);
        await env.DB.prepare("INSERT INTO preset_results (preset, name, correct, total, detail, created_at) VALUES (?,?,?,?,?,?)").bind(g[1], name, correct, total, detail, Date.now()).run();
        return json({ ok: true });
      }
      if (!await isTeacher(req, env)) return json({ error: "login" }, 401);
      if (p === "/api/ai/fill" && m === "POST") {
        if (!env.AI) return json({ error: "ai-off" }, 503);
        const b = await body(req, 7e5);
        const words = String(b.words || "").split("\n").map((x) => clip(x, 40)).filter(Boolean).slice(0, 30);
        const img = typeof b.image === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(b.image) && b.image.length < 6e5 ? b.image : "";
        if (!words.length && !img) return json({ error: "empty" }, 400);
        const rules = "Du bist Deutschlehrer fuer arabische Kinder (Niveau A1-A2). Gib je Wort genau eine Zeile im Format:\nDeutsches Wort mit Artikel | kurze arabische Bedeutung | Plural | kurzer einfacher deutscher Satz | ein passendes Emoji\nRegeln: Nomen immer mit der/die/das. Verben im Infinitiv ohne Artikel. Kein Plural: schreibe -. Die arabische Bedeutung ist kurz und kindgerecht. Das Emoji muss zur Bedeutung passen. Nur die Zeilen, keine Nummern, keine Tabelle, kein Fettdruck, kein weiterer Text.";
        const content = img ? [{ type: "text", text: rules + "\nLies die deutschen Woerter auf dem Bild (nur Vokabeln, keine Ueberschriften) und mache die Zeilen." + (words.length ? "\nNur diese Woerter beachten:\n" + words.join("\n") : "") }, { type: "image_url", image_url: { url: img } }] : rules + "\nWoerter:\n" + words.join("\n");
        const models = img ? ["@cf/mistralai/mistral-small-3.1-24b-instruct"] : ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/mistralai/mistral-small-3.1-24b-instruct"];
        let lastErr = "";
        for (const model of models) {
          try {
            const out = await env.AI.run(model, { messages: [{ role: "user", content }], max_tokens: 2500 });
            const text = String(out && (out.response ?? out.result ?? "") || "");
            if (text.includes("|")) return json({ lines: text.slice(0, 12e3), model });
            lastErr = "format";
          } catch (e) {
            lastErr = String(e);
            if (/3036|10,000|neurons|allocation/i.test(lastErr)) return json({ error: "quota" }, 429);
          }
        }
        return json({ error: "ai-failed" }, 502);
      }
      if (p === "/api/live" && m === "GET") {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS live_play (game_id TEXT NOT NULL, sid TEXT NOT NULL, name TEXT, kind TEXT, n INTEGER, of_n INTEGER, correct INTEGER, last TEXT, secs INTEGER, started INTEGER, updated INTEGER, done INTEGER, PRIMARY KEY (game_id, sid))").run();
        const r = await env.DB.prepare("SELECT l.game_id, l.sid, l.name, l.kind, l.n, l.of_n, l.correct, l.last, l.secs, l.updated, l.done, g.title, g.content FROM live_play l JOIN games g ON g.id = l.game_id WHERE l.updated > ? ORDER BY l.updated DESC LIMIT 60").bind(Date.now() - 30 * 60 * 1e3).all();
        return json({ now: Date.now(), plays: r.results.map((x) => {
          let title = x.title;
          if (["", "Game", "Spiel ohne Namen", "Unnamed game"].includes(title)) {
            try {
              const ws = (JSON.parse(x.content).words || []).slice(0, 3).map((q) => q.de).filter(Boolean);
              if (ws.length) title = "W\xF6rter: " + ws.join(", ");
            } catch (e) {
            }
          }
          delete x.content;
          x.title = title;
          return x;
        }) });
      }
      if (p === "/api/games" && m === "GET") {
        const r = await env.DB.prepare("SELECT g.id, g.title, CASE WHEN g.title IN ('','Game','Spiel ohne Namen','Unnamed game') THEN g.content END AS content, g.created_at, (SELECT COUNT(*) FROM results r WHERE r.game_id = g.id) AS plays FROM games g ORDER BY g.created_at DESC LIMIT 100").all();
        return json({ games: r.results.map((x) => {
          if (x.content !== null && x.content !== void 0) {
            try {
              const ws = (JSON.parse(x.content).words || []).slice(0, 3).map((q) => q.de).filter(Boolean);
              if (ws.length) x.title = "W\xF6rter: " + ws.join(", ");
            } catch (e) {
            }
          }
          delete x.content;
          return x;
        }) });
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
        await ensureCols(env);
        const r = await env.DB.prepare("SELECT id, name, stars, correct, total, answers, created_at, v, secs, kind FROM results WHERE game_id = ? ORDER BY created_at DESC").bind(g[1]).all();
        return json({ results: r.results.map((x) => ({ ...x, answers: JSON.parse(x.answers) })) });
      }
      if ((g = /^\/api\/preset\/([a-z][a-z0-9]{2,23})\/results$/.exec(p)) && m === "GET" && await isPreset(env, req, g[1])) {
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
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
