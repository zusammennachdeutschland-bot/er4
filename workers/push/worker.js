var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Admin-Secret"
};
var json = /* @__PURE__ */ __name((body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors } }), "json");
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
  if (sig !== await hmacSign(payload, env.TOKEN_SECRET))
    return false;
  try {
    const { exp } = JSON.parse(fromB64url(payload));
    return typeof exp === "number" && Date.now() < exp;
  } catch {
    return false;
  }
}
__name(validToken, "validToken");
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
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health")
      return json({ ok: true });
    if (url.pathname === "/zoom/start") {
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
      const roomId = env.ROOMS.idFromName(wsm[1]);
      return env.ROOMS.get(roomId).fetch(req);
    }
    if (url.pathname.startsWith("/call/")) {
      const act = url.pathname.slice(6);
      if (act === "new" && req.method === "POST") {
        const id = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, "0")).join("");
        await env.ER4_KV.put("call/" + id + "/meta", "1", { expirationTtl: 21600 });
        return json({ ok: true, room: id });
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
    if (url.pathname === "/zoom/status")
      return json({ connected: !!(await env.ER4_KV.get("zoom/token")) });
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
      if (!code || await sha256Hex(code) !== env.ACCESS_CODE_HASH) {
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
      if (req.headers.get("X-Admin-Secret") !== env.ADMIN_SECRET)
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
      if (req.headers.get("X-Admin-Secret") !== env.ADMIN_SECRET)
        return json({ error: "auth" }, 401);
      const subs = await listSubs(env);
      const payload = JSON.stringify({ title: "\u062A\u062C\u0631\u0628\u0629 \u0625\u0634\u0639\u0627\u0631\u0627\u062A \u2705", body: "\u0644\u0648 \u0648\u0635\u0644\u0643 \u062F\u0647\u060C \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0634\u063A\u0627\u0644\u0629.", tag: "test" });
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
      await env.ER4_KV.put("ack/last", JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), tag: body.tag ?? "" }), { expirationTtl: 7 * 24 * 3600 });
      return json({ ok: true });
    }
    if (url.pathname === "/push-ack" && req.method === "GET") {
      if (req.headers.get("X-Admin-Secret") !== env.ADMIN_SECRET)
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
        tag: marker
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
var Room = class {
  constructor(state, env) {
    this.sessions = /* @__PURE__ */ new Set();
  }
  async fetch(request) {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.sessions.add(server);
    const drop = () => this.sessions.delete(server);
    server.addEventListener("message", (ev) => {
      for (const s of this.sessions) {
        if (s === server) continue;
        try { s.send(ev.data); } catch (e) { this.sessions.delete(s); }
      }
    });
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: client });
  }
};
__name(Room, "Room");
export {
  Room,
  src_default as default
};
//# sourceMappingURL=index.js.map

