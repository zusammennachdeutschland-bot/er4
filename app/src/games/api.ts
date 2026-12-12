// spielen teacher API bridge for er4.
// Online-only calls. Auth preserves the existing worker login: the teacher password goes
// only to POST /api/teacher/login; the returned session token (tk cookie value) is kept
// on-device and sent as a Cookie header through the native HTTP layer (Android), or via
// the browser cookie jar when running as a plain web page. No password is ever stored.
import { Capacitor, CapacitorHttp } from '@capacitor/core';

const DEFAULT_BASE = 'https://deutsch-spielen.er4-mgr.workers.dev';
const TK_KEY = 'er4.spielen.tk';

export const apiBase = (): string => {
    try { return localStorage.getItem('er4.spielen.api') || DEFAULT_BASE; } catch { return DEFAULT_BASE; }
};

type Tok = { v: string | null; exp: number };
export const getTok = (): Tok | null => {
    try {
        const s = localStorage.getItem(TK_KEY);
        if (!s) return null;
        const t = JSON.parse(s) as Tok;
        return t.exp > Date.now() ? t : null;
    } catch { return null; }
};
const setTok = (t: Tok | null) => {
    try {
        if (t) localStorage.setItem(TK_KEY, JSON.stringify(t)); else localStorage.removeItem(TK_KEY);
    } catch { /* storage full — non-fatal */ }
};
export const logout = () => setTok(null);

const isWeb = () => Capacitor.getPlatform() === 'web';

export class AuthError extends Error { constructor() { super('auth'); } }

type Resp = { status: number; j: Record<string, unknown>; setCookie: string | null };

async function raw(path: string, method: string, body?: unknown): Promise<Resp> {
    const url = apiBase() + path;
    if (isWeb()) {
        // Browser path (tests / preview): same-origin proxy makes the SameSite=Strict cookie work natively.
        const r = await fetch(url, {
            method, credentials: 'include',
            headers: body ? { 'content-type': 'application/json' } : {},
            body: body ? JSON.stringify(body) : undefined,
        });
        const j = await r.json().catch(() => ({}));
        return { status: r.status, j, setCookie: null };
    }
    const tok = getTok();
    const headers: Record<string, string> = {};
    if (body) headers['content-type'] = 'application/json';
    if (tok?.v) headers['Cookie'] = 'tk=' + tok.v;
    const r = await CapacitorHttp.request({ url, method, headers, data: body as Record<string, unknown> | undefined });
    const setCookie = (r.headers?.['set-cookie'] ?? r.headers?.['Set-Cookie'] ?? null) as string | null;
    let j: Record<string, unknown> = {};
    if (typeof r.data === 'string') { try { j = JSON.parse(r.data); } catch { j = {}; } } else if (r.data && typeof r.data === 'object') j = r.data as Record<string, unknown>;
    return { status: r.status, j, setCookie };
}

export async function login(password: string): Promise<'ok' | 'wrong' | 'locked' | 'error'> {
    try {
        const r = await raw('/api/teacher/login', 'POST', { password });
        if (r.status === 200) {
            let v: string | null = null;
            let exp = Date.now() + 14 * 86400000;
            if (r.setCookie) {
                const m = /tk=(\d+)\.([0-9a-f]+)/.exec(r.setCookie);
                if (m) { v = m[1] + '.' + m[2]; exp = Number(m[1]); }
            }
            // v === null means the browser cookie jar carries the session (web/test path).
            setTok({ v, exp });
            return 'ok';
        }
        if (r.status === 429) return 'locked';
        if (r.status === 401) return 'wrong';
        return 'error';
    } catch { return 'error'; }
}

async function teacher(path: string, method = 'GET', body?: unknown): Promise<Resp> {
    if (!getTok()) throw new AuthError();
    const r = await raw(path, method, body);
    if (r.status === 401) { setTok(null); throw new AuthError(); }
    return r;
}

export type GameRow = { id: string; title: string; created_at: number; plays: number };
export type ResRow = { id: number; name: string; stars: number; correct: number; total: number; answers: { q: string; a: string; ok: boolean }[]; created_at: number; v?: number; secs?: number | null; kind?: string | null };

export async function listGames(): Promise<GameRow[]> {
    const r = await teacher('/api/games');
    return (r.j.games as GameRow[]) || [];
}
export async function gameContent(id: string): Promise<{ title: string; content: unknown } | null> {
    const r = await raw('/api/play/' + id, 'GET');
    return r.status === 200 && r.j.content ? { title: String(r.j.title || ''), content: r.j.content } : null;
}
export async function aiFill(words: string, image?: string): Promise<{ lines?: string; error?: string }> {
    const r = await teacher('/api/ai/fill', 'POST', { words, image });
    if (r.status === 200 && typeof r.j.lines === 'string') return { lines: r.j.lines };
    return { error: String(r.j.error || r.status) };
}
export async function publishGame(title: string, content: unknown): Promise<string> {
    const r = await teacher('/api/games', 'POST', { title, content });
    if (r.status !== 200 || !r.j.id) throw new Error('publish:' + r.status);
    return String(r.j.id);
}
export async function gameResults(id: string): Promise<ResRow[]> {
    const r = await teacher('/api/games/' + id + '/results');
    return (r.j.results as ResRow[]) || [];
}
export async function deleteGame(id: string): Promise<void> {
    await teacher('/api/games/' + id, 'DELETE');
}
export async function deleteResult(id: number): Promise<void> {
    await teacher('/api/results/' + id, 'DELETE');
}

export type PresetResRow = { id: number; name: string; correct: number; total: number; detail: { mode: string; name2: string | null; score2: number | null; wrong: { q: string; mine: string }[]; running?: boolean; of?: number }; created_at: number };
export async function presetResults(preset: string): Promise<PresetResRow[]> {
    const r = await teacher('/api/preset/' + preset + '/results');
    return (r.j.results as PresetResRow[]) || [];
}
export async function deletePresetResult(id: number): Promise<void> {
    await teacher('/api/preset-results/' + id, 'DELETE');
}

export const studentLink = (id: string) => 'https://deutsch-spielen.er4-mgr.workers.dev/p/' + id;
export const teamLink = (id: string) => 'https://deutsch-spielen.er4-mgr.workers.dev/t/' + id;

export type LiveRow = { game_id: string; sid: string; name: string; kind: string; n: number; of_n: number; correct: number; last: string; secs: number; updated: number; done: number; title: string };
export async function livePlays(): Promise<{ now: number; plays: LiveRow[] }> {
    const r = await teacher('/api/live');
    return { now: Number(r.j.now) || Date.now(), plays: (r.j.plays as LiveRow[]) || [] };
}
