var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
// CORS is restricted to the app's own origins (Capacitor shell, OTA/PWA host,
// and this project's workers). Extra origins can be allowed at deploy time via
// the ALLOWED_ORIGINS secret/var (comma-separated), without a code change.
var DEFAULT_ORIGINS = [
  "https://localhost",
  "capacitor://localhost",
  "http://localhost",
  "https://er4-ota.pages.dev",
  "https://er4-push.er4-mgr.workers.dev",
  "https://deutsch-spielen.er4-mgr.workers.dev",
  "https://er4-portal.er4-mgr.workers.dev",
  "https://er4-race.er4-mgr.workers.dev"
];
function corsFor(req, env) {
  const origin = req.headers.get("Origin") ?? "";
  const extra = String(env?.ALLOWED_ORIGINS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const allowed = DEFAULT_ORIGINS.includes(origin) || extra.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin);
  if (!origin || !allowed)
    return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Admin-Secret",
    "Vary": "Origin"
  };
}
__name(corsFor, "corsFor");
// Constant-time string comparison for secrets/signatures.
function safeEq(a, b) {
  const x = String(a ?? ""), y = String(b ?? "");
  let r = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++)
    r |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return r === 0;
}
__name(safeEq, "safeEq");
var json = /* @__PURE__ */ __name((body, status = 200, cors = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors } }), "json");
var te = new TextEncoder();
async function sha256Hex(data) {
  const buf = await crypto.subtle.digest("SHA-256", te.encode(data));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
async function hmacSign(payload, secret) {
  const key = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(hmacSign, "hmacSign");
var b64url = /* @__PURE__ */ __name((s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64url");
var fromB64url = /* @__PURE__ */ __name((s) => atob(s.replace(/-/g, "+").replace(/_/g, "/")), "fromB64url");
async function issueToken(env) {
  const payload = b64url(JSON.stringify({ sub: "owner", exp: Date.now() + 90 * 24 * 3600 * 1e3 }));
  return `${payload}.${await hmacSign(payload, env.TOKEN_SECRET)}`;
}
__name(issueToken, "issueToken");
async function validToken(env, req) {
  const h = req.headers.get("Authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig)
    return false;
  if (!safeEq(sig, await hmacSign(payload, env.TOKEN_SECRET)))
    return false;
  try {
    const { exp } = JSON.parse(fromB64url(payload));
    return typeof exp === "number" && Date.now() < exp;
  } catch {
    return false;
  }
}
__name(validToken, "validToken");
// Push payloads carry a short HMAC of their tag so the service worker can
// prove the ack came from a real notification, not from anyone who knows the URL.
async function ackSig(env, tag) {
  return (await hmacSign("ack:" + String(tag ?? ""), env.TOKEN_SECRET)).slice(0, 32);
}
__name(ackSig, "ackSig");
async function getSchedule(env) {
  return await env.ER4_KV.get("sched/current", "json");
}
__name(getSchedule, "getSchedule");
function cairoNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(/* @__PURE__ */ new Date());
  const get = /* @__PURE__ */ __name((t) => parts.find((p) => p.type === t)?.value ?? "", "get");
  return { date: `${get("year")}-${get("month")}-${get("day")}`, mins: Number(get("hour")) % 24 * 60 + Number(get("minute")) };
}
__name(cairoNow, "cairoNow");
var ZOOM_REDIRECT = "https://er4-push.er4-mgr.workers.dev/zoom/callback";
async function zoomAccess(env) {
  const cached = await env.ER4_KV.get("zoom/access", "json");
  if (cached && cached.exp > Date.now() + 6e4)
    return cached.token;
  const st = await env.ER4_KV.get("zoom/token", "json");
  if (!st || !st.refresh)
    return "";
  const basic = btoa(`${env.ZOOM_CLIENT_ID}:${env.ZOOM_CLIENT_SECRET}`);
  const r = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: { Authorization: "Basic " + basic, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: st.refresh }).toString()
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token)
    return "";
  await env.ER4_KV.put("zoom/access", JSON.stringify({ token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1e3 }), { expirationTtl: 3000 });
  if (j.refresh_token)
    await env.ER4_KV.put("zoom/token", JSON.stringify({ refresh: j.refresh_token, at: Date.now() }));
  return j.access_token;
}
__name(zoomAccess, "zoomAccess");
var src_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsFor(req, env);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors } });
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health")
      return json({ ok: true });
    if (url.pathname === "/zoom/link-code" && req.method === "POST") {
      // Only the signed-in owner can start linking a Zoom account. The app
      // asks for a one-time code, then opens /zoom/start?code=... in a browser
      // (a plain navigation cannot send the Authorization header).
      if (!(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      const code = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
      await env.ER4_KV.put("zoom/link/" + code, "1", { expirationTtl: 600 });
      return json({ ok: true, code, url: url.origin + "/zoom/start?code=" + code, expiresInSeconds: 600 });
    }
    if (url.pathname === "/zoom/start") {
      const linkCode = url.searchParams.get("code") ?? "";
      const codeOk = linkCode && await env.ER4_KV.get("zoom/link/" + linkCode);
      if (codeOk)
        await env.ER4_KV.delete("zoom/link/" + linkCode);
      if (!codeOk && !(await validToken(env, req)))
        return new Response("Unauthorized. Open ER4, sign in, and use the Zoom link button there.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", ...cors } });
      const state = crypto.randomUUID();
      await env.ER4_KV.put("zoom/state/" + state, "1", { expirationTtl: 900 });
      const u = new URL("https://zoom.us/oauth/authorize");
      u.searchParams.set("response_type", "code");
      u.searchParams.set("client_id", env.ZOOM_CLIENT_ID ?? "");
      u.searchParams.set("redirect_uri", ZOOM_REDIRECT);
      u.searchParams.set("state", state);
      return Response.redirect(u.toString(), 302);
    }
    if (url.pathname === "/zoom/callback") {
      const code = url.searchParams.get("code") ?? "";
      const state = url.searchParams.get("state") ?? "";
      if (!code || !state || !(await env.ER4_KV.get("zoom/state/" + state)))
        return new Response("bad state", { status: 400, headers: cors });
      await env.ER4_KV.delete("zoom/state/" + state);
      const basic = btoa(`${env.ZOOM_CLIENT_ID}:${env.ZOOM_CLIENT_SECRET}`);
      const res = await fetch("https://zoom.us/oauth/token", {
        method: "POST",
        headers: { Authorization: "Basic " + basic, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: ZOOM_REDIRECT }).toString()
      });
      const j = await res.json().catch(() => ({}));
      if (!j.refresh_token)
        return json({ ok: false, error: j.reason || j.error || "no_refresh_token" }, 400);
      await env.ER4_KV.put("zoom/token", JSON.stringify({ refresh: j.refresh_token, at: Date.now() }));
      await env.ER4_KV.delete("zoom/access");
      return new Response("Zoom connected. Close this tab and go back to ER4.", { status: 200, headers: { "content-type": "text/plain; charset=utf-8", ...cors } });
    }
    const wsm = url.pathname.match(/^\/ws\/([a-z0-9]{8,32})$/);
    if (wsm) {
      // الدور بيتحدد جوه الغرفة نفسها: مفتاح المضيف في اللينك هو اللي يخلي الواحد مضيف، وغيره ضيف مهما عمل.
      const key = url.searchParams.get("h") || "";
      const inner = new URL(req.url);
      inner.pathname = "/room/" + wsm[1] + "/ws";
      inner.searchParams.set("h", key);
      const fwd = new Request(inner.toString(), req);
      const roomId = env.ROOMS.idFromName(wsm[1]);
      return env.ROOMS.get(roomId).fetch(fwd);
    }
    if (url.pathname === "/call/hostkey" && req.method === "POST") {
      if (!(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      const b = await req.json().catch(() => ({}));
      const room = String(b.room || "");
      if (!/^[a-z0-9]{8,32}$/.test(room))
        return json({ ok: false, error: "bad_room" }, 400);
      const rid = env.ROOMS.idFromName(room);
      const r = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + room + "/claim", { method: "POST" });
      const out = await r.json().catch(() => ({}));
      if (!out.hostKey)
        return json({ ok: false, error: "no_key" }, 500);
      return json({ ok: true, room, hostKey: out.hostKey });
    }

    if (url.pathname === "/api/board/ticket" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const room = String(b.room || "").toLowerCase();
      const key = String(b.h || "");
      const pid = String(b.pid || "");
      if (!/^[a-z0-9]{8,32}$/.test(room)) return json({ ok: false, error: "bad_room" }, 400);
      const rid = env.ROOMS.idFromName(room);
      let role = "";
      if (key) {
        const chk = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + room + "/check", { method: "POST", body: JSON.stringify({ h: key }) });
        const ok = await chk.json().catch(() => ({}));
        if (ok && ok.host) role = "teacher";
      }
      if (!role && pid) {
        // التذكرة مربوطة بجلسة المشارك نفسه، مش بنص الاسم
        const sess = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + room + "/session", { method: "POST", body: JSON.stringify({ pid }) });
        const ok = await sess.json().catch(() => ({}));
        if (ok && ok.ok) role = "student";
      }
      if (!role) return json({ ok: false, error: "not_allowed" }, 403);
      const exp = Date.now() + 2 * 3600 * 1000;
      const ticket = await signTicket(env, JSON.stringify({ room, role, pid: role === "student" ? pid : "", exp }));
      return json({ ok: true, ticket, role, room, exp });
    }
    if (url.pathname === "/api/board/ws") {
      const out = await verifyTicket(env, url.searchParams.get("ticket") || "");
      const room = String(url.searchParams.get("room") || "").toLowerCase();
      if (!out || String(out.room).toLowerCase() !== room) return new Response("forbidden", { status: 403 });
      if (out.role === "student") {
        const rid = env.ROOMS.idFromName(out.room);
        const sess = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + out.room + "/session", { method: "POST", body: JSON.stringify({ pid: out.pid }) });
        const live = await sess.json().catch(() => ({}));
        if (!live || !live.ok) return new Response("forbidden", { status: 403 });
      }
      if (req.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 426 });
      const id = env.BOARD.idFromName("board:" + room);
      const headers = new Headers(req.headers);
      headers.set("x-board-room", room);
      return env.BOARD.get(id).fetch(new Request("https://board.internal/ws", { headers, method: "GET" }));
    }
    if (url.pathname === "/api/board/check" && req.method === "GET") {
      const out = await verifyTicket(env, url.searchParams.get("ticket") || "");
      if (!out) return json({ ok: false }, 403);
      if (out.role === "student") {
        const rid = env.ROOMS.idFromName(out.room);
        const sess = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + out.room + "/session", { method: "POST", body: JSON.stringify({ pid: out.pid }) });
        const live = await sess.json().catch(() => ({}));
        if (!live || !live.ok) return json({ ok: false, error: "session_ended" }, 403);
      }
      return json({ ok: true, room: out.room, role: out.role, exp: out.exp });
    }
    if (url.pathname === "/livekit/token" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const room = String(b.room || "");
      const name = String(b.name || "guest").slice(0, 40);
      const key = String(b.h || "");
      if (!/^[a-z0-9]{8,32}$/.test(room) || !key)
        return json({ ok: false, error: "bad_request" }, 400);
      const rid = env.ROOMS.idFromName(room);
      const chk = await env.ROOMS.get(rid).fetch("https://room.internal/room/" + room + "/check", { method: "POST", body: JSON.stringify({ h: key }) });
      const ok = await chk.json().catch(() => ({}));
      if (!ok || !ok.host)
        return json({ ok: false, error: "unauthorized" }, 401);
      const tk = await livekitToken(env, room, "host-" + name, name);
      if (!tk) return json({ ok: false, error: "livekit_not_configured" }, 409);
      return json({ ok: true, url: env.LIVEKIT_URL, token: tk });
    }
    if ((url.pathname === "/turn" || url.pathname === "/turn-credentials") && (req.method === "GET" || req.method === "POST")) {
      const base = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
      const id = env.TURN_KEY_ID || "";
      const secret = env.TURN_KEY_API_TOKEN || "";
      if (!id || !secret)
        return json({ ok: true, turn: false, iceServers: base });
      try {
        const r = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/" + id + "/credentials/generate-ice-servers", {
          method: "POST",
          headers: { Authorization: "Bearer " + secret, "content-type": "application/json" },
          body: JSON.stringify({ ttl: 7200 })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(j.iceServers))
          return json({ ok: true, turn: false, iceServers: base });
        return json({ ok: true, turn: true, iceServers: base.concat(j.iceServers) });
      } catch (e) {
        return json({ ok: true, turn: false, iceServers: base });
      }
    }
    if ((url.pathname === "/call" || url.pathname === "/call/") && (req.method === "GET" || req.method === "HEAD")) {
      const page = await env.ER4_KV.get("web/call");
      if (!page)
        return new Response("call page not uploaded", { status: 500, headers: cors });
      return new Response(req.method === "HEAD" ? null : page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...cors } });
    }
    if (url.pathname.startsWith("/call/")) {
      const act = url.pathname.slice(6);
      if (act === "new" && req.method === "POST") {
        const id = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, "0")).join("");
        const roomId = env.ROOMS.idFromName(id);
        const created = await env.ROOMS.get(roomId).fetch("https://room.internal/room/" + id + "/create", { method: "POST" });
        const out = await created.json().catch(() => ({}));
        return json({ ok: true, room: id, hostKey: out.hostKey || "" });
      }
      const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const room = String(b.room || url.searchParams.get("room") || "");
      if (!/^[a-z0-9]{8,32}$/.test(room))
        return json({ ok: false, error: "bad_room" }, 400);
      const base = "call/" + room + "/";
      if (act === "offer" && req.method === "POST") {
        await env.ER4_KV.put(base + "offer", String(b.sdp || "").slice(0, 20000), { expirationTtl: 21600 });
        return json({ ok: true });
      }
      if (act === "answer" && req.method === "POST") {
        await env.ER4_KV.put(base + "answer", String(b.sdp || "").slice(0, 20000), { expirationTtl: 21600 });
        return json({ ok: true });
      }
      if (act === "cand" && req.method === "POST") {
        const who = b.from === "host" ? "h" : "g";
        const tag = String(Date.now()) + "-" + Math.random().toString(36).slice(2, 7);
        await env.ER4_KV.put(base + "c/" + who + "/" + tag, JSON.stringify(b.cand || {}), { expirationTtl: 21600 });
        return json({ ok: true });
      }
      if (act === "poll") {
        const offer = (await env.ER4_KV.get(base + "offer")) || "";
        const answer = (await env.ER4_KV.get(base + "answer")) || "";
        const list = await env.ER4_KV.list({ prefix: base + "c/", limit: 200 });
        const cands = [];
        for (const k of list.keys) {
          const v = await env.ER4_KV.get(k.name, "json");
          if (!v) continue;
          cands.push({ from: k.name.includes("/c/h/") ? "host" : "guest", c: v });
        }
        return json({ ok: true, offer, answer, cands, seq: cands.length });
      }
      return json({ ok: false, error: "bad_action" }, 404);
    }
    if (url.pathname === "/zoom/status") {
      if (!(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      return json({ connected: !!(await env.ER4_KV.get("zoom/token")) });
    }
    if (url.pathname === "/zoom/disconnect" && req.method === "POST") {
      if (!(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      await env.ER4_KV.delete("zoom/token");
      await env.ER4_KV.delete("zoom/access");
      return json({ ok: true });
    }
    if (url.pathname === "/zoom/meeting" && req.method === "POST") {
      if (!(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      const st = await env.ER4_KV.get("zoom/token", "json");
      if (!st || !st.refresh)
        return json({ ok: false, error: "zoom_not_connected" }, 409);
      const access = await zoomAccess(env);
      if (!access)
        return json({ ok: false, error: "zoom_token_failed" }, 502);
      const b = await req.json().catch(() => ({}));
      const res = await fetch("https://api.zoom.us/v2/users/me/meetings", {
        method: "POST",
        headers: { Authorization: "Bearer " + access, "content-type": "application/json" },
        body: JSON.stringify({
          topic: b.topic || "ER4 lesson",
          type: 2,
          start_time: b.start,
          duration: Number(b.duration) || 45,
          timezone: b.timezone || "Africa/Cairo",
          settings: { join_before_host: true, waiting_room: false, mute_upon_entry: true, approval_type: 2 }
        })
      });
      const m = await res.json().catch(() => ({}));
      if (!res.ok)
        return json({ ok: false, error: m.message || "zoom_error" }, 400);
      return json({ ok: true, id: String(m.id ?? ""), join_url: m.join_url ?? "", start: m.start_time ?? "", duration: m.duration ?? 0 });
    }
    if (url.pathname === "/vapid-key" && req.method === "GET") {
      return json({ key: env.VAPID_PUBLIC_KEY });
    }
    if (url.pathname === "/unlock" && req.method === "POST") {
      const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
      const lockKey = `lock/${await sha256Hex(ip)}`;
      const lock = await env.ER4_KV.get(lockKey, "json");
      if (lock && lock.until > Date.now())
        return json({ error: "locked", retryAfterSeconds: Math.ceil((lock.until - Date.now()) / 1e3) }, 429);
      const { code } = await req.json().catch(() => ({}));
      if (!code || !safeEq(await sha256Hex(code), env.ACCESS_CODE_HASH)) {
        const fails = (lock?.fails ?? 0) + 1;
        const until = fails >= 5 ? Date.now() + 15 * 60 * 1e3 : 0;
        await env.ER4_KV.put(lockKey, JSON.stringify({ fails: until ? 0 : fails, until }), { expirationTtl: 1800 });
        return json({ error: "wrong_code" }, 403);
      }
      await env.ER4_KV.delete(lockKey);
      return json({ token: await issueToken(env) });
    }
    if (url.pathname === "/schedule" && req.method === "GET") {
      if (!await validToken(env, req))
        return json({ error: "auth" }, 401);
      const sched = await getSchedule(env);
      if (!sched)
        return json({ error: "no_schedule" }, 404);
      return json(sched);
    }
    if (url.pathname === "/schedule" && req.method === "POST") {
      if (!safeEq(req.headers.get("X-Admin-Secret"), env.ADMIN_SECRET))
        return json({ error: "auth" }, 401);
      const body = await req.json().catch(() => null);
      if (!body || !Array.isArray(body.sessions))
        return json({ error: "bad_body" }, 400);
      await env.ER4_KV.put("sched/current", JSON.stringify(body));
      return json({ ok: true, sessions: body.sessions.length });
    }
    if (url.pathname === "/subscribe" && req.method === "POST") {
      if (!await validToken(env, req))
        return json({ error: "auth" }, 401);
      const sub = await req.json().catch(() => null);
      if (!sub || typeof sub !== "object" || !("endpoint" in sub))
        return json({ error: "bad_body" }, 400);
      const key = `sub/${await sha256Hex(JSON.stringify(sub))}`;
      await env.ER4_KV.put(key, JSON.stringify(sub));
      return json({ ok: true });
    }
    if (url.pathname === "/push-test" && req.method === "POST") {
      if (!safeEq(req.headers.get("X-Admin-Secret"), env.ADMIN_SECRET))
        return json({ error: "auth" }, 401);
      const subs = await listSubs(env);
      const payload = JSON.stringify({ title: "\u062A\u062C\u0631\u0628\u0629 \u0625\u0634\u0639\u0627\u0631\u0627\u062A \u2705", body: "\u0644\u0648 \u0648\u0635\u0644\u0643 \u062F\u0647\u060C \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0634\u063A\u0627\u0644\u0629.", tag: "test", ack: await ackSig(env, "test") });
      let sent = 0, failed = 0;
      for (const { sub } of subs) {
        try {
          await sendWebPush(env, sub, payload);
          sent++;
        } catch {
          failed++;
        }
      }
      return json({ ok: true, subscriptions: subs.length, sent, failed });
    }
    if (url.pathname === "/push-ack" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const tag = String(body.tag ?? "");
      const signed = tag && safeEq(body.ack, await ackSig(env, tag));
      if (!signed && !(await validToken(env, req)))
        return json({ ok: false, error: "unauthorized" }, 401);
      await env.ER4_KV.put("ack/last", JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), tag }), { expirationTtl: 7 * 24 * 3600 });
      return json({ ok: true });
    }
    if (url.pathname === "/push-ack" && req.method === "GET") {
      if (!safeEq(req.headers.get("X-Admin-Secret"), env.ADMIN_SECRET))
        return json({ error: "auth" }, 401);
      const ack = await env.ER4_KV.get("ack/last", "json");
      return ack ? json(ack) : json({ error: "no_ack" }, 404);
    }
    return json({ error: "not_found" }, 404);
  },
  async scheduled(_event, env) {
    const sched = await getSchedule(env);
    if (!sched)
      return;
    const now = cairoNow();
    const due = sched.sessions.filter((s) => s.d === now.date && s.start - now.mins >= 15 && s.start - now.mins <= 20);
    if (!due.length)
      return;
    const subs = await listSubs(env);
    for (const s of due) {
      const marker = `sent/${s.d}-${s.name}-${s.start}`;
      if (await env.ER4_KV.get(marker))
        continue;
      const hh = Math.floor(s.start / 60) % 12 || 12;
      const mm = String(s.start % 60).padStart(2, "0");
      const payload = JSON.stringify({
        title: `\u062D\u0635\u0629 ${s.name} \u0627\u0644\u0633\u0627\u0639\u0629 ${hh}:${mm}`,
        body: `\u064A\u0641\u0636\u0644 \u062D\u0648\u0627\u0644\u064A \u0631\u0628\u0639 \u0633\u0627\u0639\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u064A\u0639\u0627\u062F${s.online ? " (\u0623\u0648\u0646\u0644\u0627\u064A\u0646)" : ""}`,
        tag: marker,
        ack: await ackSig(env, marker)
      });
      for (const { sub } of subs) {
        try {
          await sendWebPush(env, sub, payload);
        } catch {
        }
      }
      await env.ER4_KV.put(marker, "1", { expirationTtl: 2 * 24 * 3600 });
    }
  }
};
async function listSubs(env) {
  const subs = [];
  let cursor;
  do {
    const page = await env.ER4_KV.list({ prefix: "sub/", cursor });
    for (const k of page.keys) {
      const sub = await env.ER4_KV.get(k.name, "json");
      if (sub)
        subs.push({ key: k.name, sub });
    }
    cursor = page.list_complete ? void 0 : page.cursor;
  } while (cursor);
  return subs;
}
__name(listSubs, "listSubs");
function b64urlBytes(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes)
    s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64urlBytes, "b64urlBytes");
function bytesFromB64url(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
__name(bytesFromB64url, "bytesFromB64url");
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
__name(hmac, "hmac");
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
__name(concat, "concat");
async function hkdf(salt, ikm, info, length) {
  const prk = await hmac(salt, ikm);
  const block = await hmac(prk, concat(info, new Uint8Array([1])));
  return block.slice(0, length);
}
__name(hkdf, "hkdf");
async function vapidJwt(endpoint, env) {
  const pub = bytesFromB64url(env.VAPID_PUBLIC_KEY);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: b64urlBytes(pub.slice(1, 33)),
    y: b64urlBytes(pub.slice(33, 65)),
    d: env.VAPID_PRIVATE_KEY
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64urlBytes(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64urlBytes(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1e3) + 12 * 3600,
    sub: env.VAPID_SUBJECT
  })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(`${header}.${body}`));
  return `${header}.${body}.${b64urlBytes(sig)}`;
}
__name(vapidJwt, "vapidJwt");
async function encryptPayload(sub, payload) {
  const uaPublic = bytesFromB64url(sub.keys?.p256dh ?? "");
  const authSecret = bytesFromB64url(sub.keys?.auth ?? "");
  if (uaPublic.length !== 65 || authSecret.length !== 16)
    throw new Error("bad subscription keys");
  const asKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(te.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const padded = concat(te.encode(payload), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}
__name(encryptPayload, "encryptPayload");
async function sendWebPush(env, sub, payload) {
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth)
    throw new Error("bad subscription");
  const [body, jwt] = await Promise.all([encryptPayload(sub, payload), vapidJwt(sub.endpoint, env)]);
  const resp = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      TTL: "3600",
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`
    },
    body
  });
  if (resp.status === 404 || resp.status === 410)
    throw new Error("subscription gone");
  if (!resp.ok && resp.status !== 201)
    throw new Error(`push failed: ${resp.status}`);
}
__name(sendWebPush, "sendWebPush");
async function livekitToken(env, room, identity, name) {
  if (!env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) return "";
  const header = b64urlBytes(te.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const now = Math.floor(Date.now() / 1e3);
  const payload = b64urlBytes(te.encode(JSON.stringify({
    iss: env.LIVEKIT_API_KEY,
    sub: identity,
    name: name || identity,
    nbf: now - 10,
    exp: now + 7200,
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true }
  })));
  const key = await crypto.subtle.importKey("raw", te.encode(env.LIVEKIT_API_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, te.encode(header + "." + payload)));
  return header + "." + payload + "." + b64urlBytes(sig);
}
var MAX_IN_CALL = 5;
var Room = class {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.host = null;
    this.guests = /* @__PURE__ */ new Map();
  }
  async fetch(request) {
    const u = new URL(request.url);
    const m = u.pathname.match(/^\/room\/[a-z0-9]{8,32}\/(create|claim|check|member|session|ws)$/);
    if (!m) return new Response("bad room path", { status: 400 });
    if (m[1] === "check") {
      const stored0 = (await this.state.storage.get("hostKey")) || "";
      let body0 = {};
      try { body0 = await request.json(); } catch (e) { body0 = {}; }
      return new Response(JSON.stringify({ host: Boolean(stored0 && safeEq(body0.h, stored0)) }), { headers: { "content-type": "application/json" } });
    }
    if (m[1] === "session") {
      const b = await request.json().catch(() => ({}));
      const pid = String(b.pid || "");
      const sess = (await this.state.storage.get("sessions")) || {};
      const one = sess[pid];
      const ok = !!one && one.approved === true && one.connected === true;
      return new Response(JSON.stringify({ ok }), { headers: { "content-type": "application/json" } });
    }
    if (m[1] === "member") {
      const b = await request.json().catch(() => ({}));
      const who = String(b.name || "").trim().toLowerCase();
      const allowed = (await this.state.storage.get("allowed")) || [];
      const ok = !!who && allowed.some((n) => String(n).trim().toLowerCase() === who);
      return new Response(JSON.stringify({ ok }), { headers: { "content-type": "application/json" } });
    }
    if (m[1] === "create" || m[1] === "claim") {
      let hostKey = m[1] === "claim" ? (await this.state.storage.get("hostKey")) || "" : "";
      if (!hostKey) {
        hostKey = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
        await this.state.storage.put("hostKey", hostKey);
      }
      return new Response(JSON.stringify({ ok: true, hostKey }), { headers: { "content-type": "application/json" } });
    }
    const roomName = (u.pathname.match(/^\/room\/([a-z0-9]{8,32})\//) || [])[1] || "";
    this.roomName = roomName;
    if (roomName) await this.state.storage.put("roomName", roomName);
    const stored = (await this.state.storage.get("hostKey")) || "";
    const key = u.searchParams.get("h") || "";
    const isHost = Boolean(key && stored && safeEq(key, stored));
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    const send = (sock, obj) => { try { sock.send(JSON.stringify(obj)); } catch (e) {} };
    const myId = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const others = (selfId) => {
      const list = [];
      if (this.host && this.host.id !== selfId) list.push({ id: this.host.id, role: "host", name: "" });
      for (const [gid, g] of this.guests) if (g.approved && gid !== selfId) list.push({ id: gid, role: "guest", name: g.name });
      return list;
    };
    const broadcastPeers = () => {
      if (this.host) send(this.host.sock, { t: "peers", list: others(this.host.id) });
      for (const [gid, g] of this.guests) if (g.approved) send(g.sock, { t: "peers", list: others(gid) });
    };
    const countAll = () => (this.host ? 1 : 0) + this.guests.size;
    if (isHost) {
      if (this.host) { try { this.host.sock.close(); } catch (e) {} }
      this.host = { id: myId, sock: server };
      send(server, { t: "you", id: myId, role: "host", max: MAX_IN_CALL });
      send(server, { t: "members", list: (await this.state.storage.get("allowed")) || [] });
      {
        const tk = await livekitToken(this.env, roomName, "host-" + myId, "host");
        if (tk) send(server, { t: "livekit", url: this.env.LIVEKIT_URL, token: tk });
      }
      for (const [gid, g] of this.guests) if (!g.approved && g.name) send(server, { t: "join", id: gid, name: g.name });
    } else {
      if (countAll() >= MAX_IN_CALL) {
        send(server, { t: "full", max: MAX_IN_CALL });
        try { server.close(); } catch (e) {}
        return new Response(null, { status: 101, webSocket: client });
      }
      this.guests.set(myId, { sock: server, name: "", approved: false });
      {
        const sess = (await this.state.storage.get("sessions")) || {};
        sess[myId] = { name: "", approved: false, connected: true, at: Date.now() };
        await this.state.storage.put("sessions", sess);
      }
      send(server, { t: "you", id: myId, role: "guest", max: MAX_IN_CALL });
    }
    broadcastPeers();
    server.addEventListener("message", async (ev) => {
      let msg = null;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      const me = isHost ? this.host : this.guests.get(myId);
      if (!me) return;
      if (msg.t === "hello") {
        if (isHost) return;
        me.name = String(msg.name || "").slice(0, 40);
        {
          const sess = (await this.state.storage.get("sessions")) || {};
          if (sess[myId]) { sess[myId].name = me.name; await this.state.storage.put("sessions", sess); }
        }
        const allowed = (await this.state.storage.get("allowed")) || [];
        const known = allowed.find((n) => String(n).trim().toLowerCase() === me.name.trim().toLowerCase());
        if (known) {
          me.approved = true;
          send(server, { t: "allowed", auto: true });
          {
            const tk = await livekitToken(this.env, roomName, myId, me.name);
            if (tk) send(server, { t: "livekit", url: this.env.LIVEKIT_URL, token: tk });
          }
          if (this.host) send(this.host.sock, { t: "member", id: myId, name: me.name });
          broadcastPeers();
          return;
        }
        if (this.host) send(this.host.sock, { t: "join", id: myId, name: me.name });
        return;
      }
      if (msg.t === "revoke") {
        if (!isHost) return;
        const who = String(msg.name || "").trim().toLowerCase();
        const allowed = (await this.state.storage.get("allowed")) || [];
        const next = allowed.filter((n) => String(n).trim().toLowerCase() !== who);
        await this.state.storage.put("allowed", next);
        {
          const sess = (await this.state.storage.get("sessions")) || {};
          let ch = false;
          for (const k of Object.keys(sess)) {
            if (String(sess[k].name || "").trim().toLowerCase() === who) { sess[k].approved = false; sess[k].connected = false; ch = true; }
          }
          if (ch) await this.state.storage.put("sessions", sess);
        }
        for (const [gid, g] of [...this.guests]) {
          if (String(g.name).trim().toLowerCase() === who) {
            send(g.sock, { t: "denied" });
            this.guests.delete(gid);
            try { g.sock.close(); } catch (e) {}
          }
        }
        send(server, { t: "members", list: next });
        broadcastPeers();
        return;
      }
      if (msg.t === "allow" || msg.t === "deny") {
        if (!isHost) return;
        const gid = String(msg.id || "");
        const g = this.guests.get(gid);
        if (!g) return;
        if (msg.t === "deny") {
          send(g.sock, { t: "denied" });
          this.guests.delete(gid);
          try { g.sock.close(); } catch (e) {}
          {
            const sess = (await this.state.storage.get("sessions")) || {};
            if (sess[gid]) { sess[gid].approved = false; sess[gid].connected = false; await this.state.storage.put("sessions", sess); }
          }
          broadcastPeers();
          return;
        }
        g.approved = true;
        {
          const sess = (await this.state.storage.get("sessions")) || {};
          if (sess[gid]) { sess[gid].approved = true; sess[gid].connected = true; await this.state.storage.put("sessions", sess); }
        }
        if (g.name) {
          const allowed = (await this.state.storage.get("allowed")) || [];
          if (!allowed.some((n) => String(n).trim().toLowerCase() === String(g.name).trim().toLowerCase()))
            await this.state.storage.put("allowed", [...allowed, String(g.name).trim()]);
        }
        send(g.sock, { t: "allowed", id: gid });
        try {
          const roomName = this.roomName || (await this.state.storage.get("roomName")) || "";
          const tk = await livekitToken(this.env, roomName, gid, g.name);
          if (tk) send(g.sock, { t: "livekit", url: this.env.LIVEKIT_URL, token: tk });
          else send(g.sock, { t: "err", e: "no_tk" });
        } catch (e) {
          send(g.sock, { t: "err", e: String(e && e.message || e).slice(0, 120) });
        }
        send(server, { t: "members", list: (await this.state.storage.get("allowed")) || [] });
        broadcastPeers();
        return;
      }
      if (msg.t === "sig") {
        const to = String(msg.to || "");
        const target = this.host && this.host.id === to ? this.host.sock : (this.guests.get(to) || {}).sock;
        if (target) send(target, { t: "sig", from: myId, m: msg.m || {} });
        return;
      }
      if (msg.t === "ctl") {
        if (isHost) {
          for (const [, g] of this.guests) if (g.approved) send(g.sock, { t: "ctl", from: myId, m: msg.m || {} });
        } else if (me.approved && this.host) {
          send(this.host.sock, { t: "ctl", from: myId, m: msg.m || {} });
        }
        return;
      }
    });
    const drop = async () => {
      if (isHost) {
        if (this.host && this.host.id === myId) this.host = null;
        for (const [, g] of this.guests) if (g.approved) send(g.sock, { t: "hostgone" });
        broadcastPeers();
        return;
      }
      if (!this.guests.has(myId)) return;
      this.guests.delete(myId);
      {
        const sess = (await this.state.storage.get("sessions")) || {};
        if (sess[myId]) { sess[myId].connected = false; sess[myId].approved = false; await this.state.storage.put("sessions", sess); }
      }
      if (this.host) send(this.host.sock, { t: "gone", id: myId, role: "guest" });
      broadcastPeers();
    };
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: client });
  }
};
__name(Room, "Room");

// ——— تذاكر السبورة: مين يقدر يفتح سبورة الدرس (مدرس / طالب متقبل) ———
function boardB64(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function ticketKey(env) {
  const secret = env.BOARD_SECRET || env.LIVEKIT_API_SECRET || env.TURN_KEY_API_TOKEN || "er4-board-dev";
  const data = new TextEncoder().encode("er4-board|" + secret);
  return crypto.subtle.importKey("raw", data, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function signTicket(env, body) {
  const payload = boardB64(new TextEncoder().encode(body));
  const sig = await crypto.subtle.sign("HMAC", await ticketKey(env), new TextEncoder().encode(payload));
  return payload + "." + boardB64(sig);
}
async function verifyTicket(env, ticket) {
  const parts = String(ticket || "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const b64 = (x) => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const ok = await crypto.subtle.verify("HMAC", await ticketKey(env), b64(parts[1]), new TextEncoder().encode(parts[0]));
    if (!ok) return null;
    const obj = JSON.parse(new TextDecoder().decode(b64(parts[0])));
    if (!obj || !obj.exp || obj.exp < Date.now()) return null;
    return obj;
  } catch (e) { return null; }
}


// ——— سبورة الدرس: غرفة واحدة لكل درس، بتخزن سجل التعديلات وبتوزعها على المسموح لهم بس ———
class BoardRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.socks = new Set();
  }

  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    this.socks.add(server);
    const log = (await this.state.storage.get("log")) || [];
    try { server.send(JSON.stringify({ t: "snap", list: log })); } catch (e) {}
    server.addEventListener("message", async (ev) => {
      let m = null;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || m.t !== "upd" || typeof m.d !== "string" || m.d.length > 400000) return;
      const cur = (await this.state.storage.get("log")) || [];
      cur.push(m.d);
      if (cur.length > 3000) cur.splice(0, cur.length - 3000);
      await this.state.storage.put("log", cur);
      for (const s of this.socks) {
        if (s === server) continue;
        try { s.send(JSON.stringify({ t: "upd", d: m.d })); } catch (e) {}
      }
    });
    const drop = () => this.socks.delete(server);
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export {
  Room,
  BoardRoom,
  src_default as default
};
//# sourceMappingURL=index.js.map

