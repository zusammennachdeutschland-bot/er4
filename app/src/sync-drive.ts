// ER4 Google sync: the phone talks to Google Drive directly, in the app's private appDataFolder.
// No server of ours ever sees the data or the key. The key is a random 32-byte value kept in the
// same private folder, so only a device signed in to his Google account can read the copy.
import { Capacitor } from '@capacitor/core';
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';
import { SYNC_KEYS, snapshot } from './sync';

// Web client ID from the Google Cloud project (er4-app-emad). Required on Android too.
export const GOOGLE_CLIENT_ID = '480572523879-u5bcoss2ih7maqjloq4igmomkh5ct5qe.apps.googleusercontent.com';
const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive.appdata';
const KEY_FILE = 'er4-key.b64';
const DATA_FILE = 'er4-sync.json';
const CFG = 'er4.gsync.cfg';

export type DriveCfg = { email: string; userId: string; at: number; last?: string; fileId?: string };
export const getDriveCfg = (): DriveCfg | null => { try { const s = localStorage.getItem(CFG); return s ? (JSON.parse(s) as DriveCfg) : null; } catch { return null; } };
const setDriveCfg = (c: DriveCfg | null) => { try { if (c) localStorage.setItem(CFG, JSON.stringify(c)); else localStorage.removeItem(CFG); } catch { /* non-fatal */ } };
export const driveDisconnect = () => setDriveCfg(null);

const te = new TextEncoder();
const b64 = (u: Uint8Array) => { let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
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

/** Sign in with Google and keep the short-lived access token in memory only. */
let access: string | null = null;
let ready = false;
// على المتصفح: بلجن جوجل مابيفتحش أي صفحة غير لما يبقى معاه redirectUrl، والتوكن بيرجع في الـhash بعد التحويل.
const IS_WEB = !Capacitor.isNativePlatform();
const WEB_REDIRECT = IS_WEB && typeof location !== 'undefined' ? location.origin + '/' : '';
const WEB_TOK = 'er4.gsign.web';
async function ensureInit() {
    if (ready) return;
    await GoogleSignIn.initialize({ clientId: GOOGLE_CLIENT_ID, scopes: ['openid', 'email', 'profile', SCOPE_DRIVE], ...(WEB_REDIRECT ? { redirectUrl: WEB_REDIRECT } : {}) });
    ready = true;
}
/** على الويب: بنقرا التوكن اللي جوجل رجّعه في الـhash ونحفظه للجلسة. بيرجع true لو فيه رجوع اتعالج. */
export async function webGoogleReturn(): Promise<boolean> {
    if (!IS_WEB || typeof location === 'undefined') return false;
    // الراوتر بيمسح الـhash، فبنرجّع اللي main.tsx حفظه قبل الرسم.
    if (!/id_token=|access_token=/.test(location.hash)) {
        try {
            const saved = sessionStorage.getItem('er4.gsign.ret');
            if (saved && /id_token=|access_token=/.test(saved)) { sessionStorage.removeItem('er4.gsign.ret'); location.hash = saved; }
        } catch { /* ignore */ }
    }
    if (!/id_token=|access_token=/.test(location.hash)) return false;
    try {
        await ensureInit();
        const r = await GoogleSignIn.handleRedirectCallback();
        access = r.accessToken ?? null;
        try { sessionStorage.setItem(WEB_TOK, JSON.stringify({ at: r.accessToken || '', email: r.email || '', userId: r.userId || '' })); sessionStorage.removeItem('er4.gsign.ret'); } catch { /* ignore */ }
        return !!access;
    } catch {
        access = null;
        try {
            sessionStorage.removeItem(WEB_TOK);
            sessionStorage.removeItem('er4.gsign.ret');
            history.replaceState(null, '', location.pathname + location.search);
        } catch { /* ignore */ }
        return false;
    }
}
/** فيه رجوع من جوجل مستني يتقرا؟ (توكن محفوظ، أو hash اتلقط قبل الراوتر) */
export const webGooglePending = (): boolean => { if (!IS_WEB) return false; try { return !!(sessionStorage.getItem(WEB_TOK) || sessionStorage.getItem('er4.gsign.ret')); } catch { return false; } };
export const webGoogleClear = (): void => { try { sessionStorage.removeItem(WEB_TOK); } catch { /* ignore */ } };
export async function googleSignIn(): Promise<{ email: string; userId: string } | null> {
    try {
        await ensureInit();
        if (IS_WEB && !access) {
            try {
                const raw = sessionStorage.getItem(WEB_TOK);
                if (raw) { const o = JSON.parse(raw) as { at?: string; email?: string; userId?: string }; access = o.at || null; if (access) return { email: o.email || '', userId: o.userId || '' }; }
            } catch { /* ignore */ }
        }
        const r = await GoogleSignIn.signIn();
        access = r.accessToken;
        if (!access) return null;
        return { email: r.email || '', userId: r.userId || '' };
    } catch { return null; }
}
export async function googleSignInToken(): Promise<{ idToken: string; email: string } | null> {
    try {
        await ensureInit();
        const r = await GoogleSignIn.signIn();
        access = r.accessToken;
        return { idToken: r.idToken || '', email: r.email || '' };
    } catch { return null; }
}
export async function googleSignOut(): Promise<void> {
    try { await GoogleSignIn.signOut(); } catch { /* ignore */ }
    access = null;
}

type DriveFile = { id: string; name: string; modifiedTime?: string };
async function api(path: string, init?: RequestInit): Promise<Response> {
    if (!access) throw new Error('auth');
    const h = new Headers(init?.headers || {});
    h.set('authorization', 'Bearer ' + access);
    const r = await fetch('https://www.googleapis.com' + path, { ...init, headers: h });
    if (r.status === 401) { access = null; throw new Error('auth'); }
    if (!r.ok) throw new Error('net');
    return r;
}
async function find(name: string): Promise<DriveFile | null> {
    const r = await api('/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=' + encodeURIComponent("name='" + name + "' and trashed=false"));
    const j = (await r.json()) as { files?: DriveFile[] };
    return j.files && j.files.length ? j.files[0] : null;
}
async function readText(id: string): Promise<string> {
    const r = await api('/drive/v3/files/' + id + '?alt=media');
    return await r.text();
}
async function createFile(name: string, body: string): Promise<string> {
    const boundary = 'er4' + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({ name, parents: ['appDataFolder'] });
    const payload = '--' + boundary + '\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n' + meta +
        '\r\n--' + boundary + '\r\ncontent-type: application/json\r\n\r\n' + body + '\r\n--' + boundary + '--';
    const r = await api('/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST', headers: { 'content-type': 'multipart/related; boundary=' + boundary }, body: payload,
    });
    const j = (await r.json()) as { id: string };
    return j.id;
}
async function updateFile(id: string, body: string): Promise<void> {
    await api('/upload/drive/v3/files/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body });
}

export type DriveResult = 'pushed' | 'pulled' | 'missing' | 'same' | 'auth' | 'net' | 'wrong';

/** First link on this device: if a copy already exists, ask; otherwise upload only (nothing on the phone is touched). */
export async function driveConnect(choose: (remoteExists: boolean) => 'remote' | 'local', restoreOnly = false): Promise<DriveResult> {
    const who = await googleSignIn();
    if (!who) return 'auth';
    try {
        const keyFile = await find(KEY_FILE);
        const snap = snapshot();
        if (!keyFile) {
            if (restoreOnly) return 'missing';
            const key = b64(crypto.getRandomValues(new Uint8Array(32)));
            await createFile(KEY_FILE, key);
            const dataId = await createFile(DATA_FILE, await encrypt(key, JSON.stringify({ snap, at: Date.now() })));
            setDriveCfg({ email: who.email, userId: who.userId, at: Date.now(), last: snap, fileId: dataId });
            return 'pushed';
        }
        const key = (await readText(keyFile.id)).trim();
        const dataFile = await find(DATA_FILE);
        if (dataFile && (restoreOnly || choose(true) === 'remote')) {
            const plain = JSON.parse(await decrypt(key, await readText(dataFile.id))) as { snap: string };
            applySnapshot(plain.snap);
            setDriveCfg({ email: who.email, userId: who.userId, at: Date.now(), last: plain.snap, fileId: dataFile.id });
            return 'pulled';
        }
        if (restoreOnly) return 'missing';
        const body = await encrypt(key, JSON.stringify({ snap, at: Date.now() }));
        let id = '';
        if (dataFile) { await updateFile(dataFile.id, body); id = dataFile.id; }
        else id = await createFile(DATA_FILE, body);
        setDriveCfg({ email: who.email, userId: who.userId, at: Date.now(), last: snap, fileId: id });
        return 'pushed';
    } catch (e) {
        return e instanceof Error && e.message === 'auth' ? 'auth' : 'net';
    }
}

/** Push this device's copy when it changed. Never pulls: pulling is only the first-link choice. */
export async function drivePush(): Promise<DriveResult> {
    const c = getDriveCfg();
    if (!c) return 'same';
    if (!access) {
        const who = await googleSignIn();
        if (!who || !who.userId || who.userId !== c.userId) { access = null; return 'auth'; }
    }
    try {
        const snap = snapshot();
        if (snap === c.last && c.fileId) return 'same';
        const keyFile = await find(KEY_FILE);
        if (!keyFile) return 'wrong';
        const key = (await readText(keyFile.id)).trim();
        const body = await encrypt(key, JSON.stringify({ snap, at: Date.now() }));
        let id = c.fileId || (await find(DATA_FILE))?.id || '';
        if (id) await updateFile(id, body);
        else id = await createFile(DATA_FILE, body);
        setDriveCfg({ ...c, at: Date.now(), last: snap, fileId: id });
        return 'pushed';
    } catch (e) {
        return e instanceof Error && e.message === 'auth' ? 'auth' : 'net';
    }
}

function applySnapshot(snap: string) {
    const o = JSON.parse(snap) as Record<string, string>;
    SYNC_KEYS.forEach((k) => { if (k in o) localStorage.setItem(k, o[k]); else localStorage.removeItem(k); });
}
