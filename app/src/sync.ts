// ER4 sync: end-to-end encrypted. The server only ever stores one opaque blob; the key comes from the sync code and never leaves the device.
import { apiBase } from './games/api';

const CFG = 'er4.sync.cfg';
// Data keys that move between devices. Device-only settings (theme, language, reminders, tokens) stay local.
export const SYNC_KEYS = ['er4-manager.v1', 'er4.sessionstate.v1', 'er4.school.v2', 'er4.priceplan.v1', 'er4.migr.v114', 'er4.tempsessions.v1', 'er4.reports.v1', 'er4.spielen.drafts', 'er4.spielen.published', 'er4.brand.name', 'er4.brand.phone', 'er4.brand.subject'];
const te = new TextEncoder();
const b64 = (u: Uint8Array) => { let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// A strong, easy-to-read code: 16 chars from a 32-symbol alphabet (no 0/O/1/I/L), 80 bits, shown in 4 groups.
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newCode(): string {
    const b = crypto.getRandomValues(new Uint8Array(16));
    const s = Array.from(b, (x) => CODE_ALPHABET[x % CODE_ALPHABET.length]).join('');
    return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16);
}

// الكود بيتقري بأي حالة حروف: كابيتال أو سمول مش فارقة، والمسافات بتتشال. الشرطات بتفضل زي ما هي.
export const normCode = (s: string) => String(s || '').replace(/[\s\u200e\u200f\u00a0]+/g, '').toUpperCase();

export type SyncCfg = { auth: string; key: string; v: number; last: string; at: number; token?: string; texp?: number };
export const getCfg = (): SyncCfg | null => { try { const s = localStorage.getItem(CFG); return s ? (JSON.parse(s) as SyncCfg) : null; } catch { return null; } };
const setCfg = (c: SyncCfg | null) => { try { if (c) localStorage.setItem(CFG, JSON.stringify(c)); else localStorage.removeItem(CFG); } catch { /* non-fatal */ } };
export const disconnect = () => setCfg(null);

async function pbkdf2(code: string, salt: string): Promise<Uint8Array> {
    const k = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: 150000 }, k, 256));
}
export async function derive(code: string): Promise<{ auth: string; key: string }> {
    return { auth: b64(await pbkdf2(code, 'er4-auth-v1')), key: b64(await pbkdf2(code, 'er4-enc-v1')) };
}
const aesKey = (key: string) => crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function encrypt(key: string, plain: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(key), te.encode(plain)));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return b64(out);
}
async function decrypt(key: string, blob: string): Promise<string> {
    const raw = unb64(blob);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await aesKey(key), raw.slice(12)));
}

export function snapshot(): string {
    const o: Record<string, string> = {};
    SYNC_KEYS.forEach((k) => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; });
    return JSON.stringify(o);
}
function applySnapshot(snap: string) {
    const o = JSON.parse(snap) as Record<string, string>;
    SYNC_KEYS.forEach((k) => { if (k in o) localStorage.setItem(k, o[k]); else localStorage.removeItem(k); });
}

async function token(c: SyncCfg): Promise<string> {
    if (c.token && c.texp && Date.now() < c.texp - 3600000) return c.token;
    const r = await fetch(apiBase() + '/api/sync/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ auth: c.auth }) });
    if (r.status === 429) throw new Error('locked');
    if (!r.ok) throw new Error('wrong');
    const j = (await r.json()) as { token: string };
    c.token = j.token; c.texp = Number(j.token.split('.')[0]);
    setCfg(c);
    return j.token;
}
type Remote = { v: number; blob: string | null; updated_at: number };
async function getRemote(c: SyncCfg): Promise<Remote> {
    const r = await fetch(apiBase() + '/api/sync', { headers: { authorization: 'Bearer ' + (await token(c)) } });
    if (!r.ok) throw new Error('net');
    return (await r.json()) as Remote;
}
async function putRemote(c: SyncCfg, snap: string): Promise<{ ok: true; v: number } | { ok: false; remote: Remote }> {
    const blob = await encrypt(c.key, JSON.stringify({ snap, at: Date.now() }));
    const r = await fetch(apiBase() + '/api/sync', { method: 'PUT', headers: { authorization: 'Bearer ' + (await token(c)), 'content-type': 'application/json' }, body: JSON.stringify({ base: c.v, blob }) });
    if (r.status === 409) return { ok: false, remote: (await r.json()) as Remote };
    if (!r.ok) throw new Error('net');
    const j = (await r.json()) as { v: number };
    return { ok: true, v: j.v };
}

export type SyncResult = 'pushed' | 'pulled' | 'same' | 'conflict' | 'offline' | 'wrong' | 'locked';
// One sync pass. onConflict decides when both sides changed: 'remote' takes the other device's copy, 'local' overwrites it.
export async function syncOnce(onConflict: () => 'remote' | 'local'): Promise<SyncResult> {
    const c = getCfg();
    if (!c) return 'same';
    try {
        const remote = await getRemote(c);
        const snap = snapshot();
        const dirty = snap !== c.last;
        if (remote.v > c.v && remote.blob) {
            const apply = async () => { const plain = JSON.parse(await decrypt(c.key, remote.blob as string)) as { snap: string }; applySnapshot(plain.snap); setCfg({ ...c, v: remote.v, last: plain.snap, at: Date.now() }); };
            if (!dirty) { await apply(); return 'pulled'; }
            if (onConflict() === 'remote') { await apply(); return 'pulled'; }
            c.v = remote.v; // keep local changes: push on top of the newer server version
        }
        if (snap === c.last && remote.v === c.v) return 'same';
        if (!dirty && remote.v === c.v) return 'same';
        const res = await putRemote(c, snap);
        if (res.ok) { setCfg({ ...c, v: res.v, last: snap, at: Date.now() }); return 'pushed'; }
        return 'conflict';
    } catch (e) {
        const m = e instanceof Error ? e.message : '';
        return m === 'wrong' ? 'wrong' : m === 'locked' ? 'locked' : 'offline';
    }
}
// First connection on this device: derive keys from the code, check it, then decide direction.
export async function connect(code: string, choose: (serverHasData: boolean) => 'remote' | 'local'): Promise<'ok-pushed' | 'ok-pulled' | 'wrong' | 'locked' | 'offline'> {
    const d = await derive(normCode(code));
    const c: SyncCfg = { auth: d.auth, key: d.key, v: 0, last: '', at: 0 };
    try {
        const remote = await getRemote(c);
        const snap = snapshot();
        if (remote.blob && remote.v > 0 && choose(true) === 'remote') {
            let plain: { snap: string };
            try { plain = JSON.parse(await decrypt(c.key, remote.blob)) as { snap: string }; } catch { return 'wrong'; }
            applySnapshot(plain.snap);
            setCfg({ ...c, v: remote.v, last: plain.snap, at: Date.now() });
            return 'ok-pulled';
        }
        c.v = remote.v;
        const res = await putRemote(c, snap);
        if (!res.ok) return 'offline';
        setCfg({ ...c, v: res.v, last: snap, at: Date.now() });
        return 'ok-pushed';
    } catch (e) {
        const m = e instanceof Error ? e.message : '';
        return m === 'wrong' ? 'wrong' : m === 'locked' ? 'locked' : 'offline';
    }
}
