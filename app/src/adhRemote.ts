// أذكار المساء اللي مقطعهاش جوّه التطبيق: أول ما الذكر يتفتح ويتدوس على التشغيل،
// المقطع بيتنزّل من السيرفر ويتحفظ على الجهاز، وبعد كده بيشتغل من غير نت.
// جوه الـAPK التشغيل بيمشي في خدمة أمامية (mediaPlayback) عشان الصوت يكمل والشاشة مقفولة.
import { isNative, playAdhkarRemote, stopAdhkarAudio, onAdhkarAudioEnded } from './native';
const BASE = 'https://er4-ota.pages.dev/adhkar/ev/';
const DB = 'er4adh';
const ST = 'ev';

function db(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => {
            const d = r.result;
            if (!d.objectStoreNames.contains(ST)) d.createObjectStore(ST);
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
}

async function get(id: string): Promise<Blob | null> {
    try {
        const d = await db();
        return await new Promise<Blob | null>((res) => {
            const t = d.transaction(ST, 'readonly').objectStore(ST).get(id);
            t.onsuccess = () => { const v = t.result as Blob | undefined; d.close(); res(v ?? null); };
            t.onerror = () => { d.close(); res(null); };
        });
    } catch { return null; }
}

async function put(id: string, b: Blob): Promise<void> {
    try {
        const d = await db();
        await new Promise<void>((res) => {
            const t = d.transaction(ST, 'readwrite');
            t.objectStore(ST).put(b, id);
            t.oncomplete = () => { d.close(); res(); };
            t.onerror = () => { d.close(); res(); };
        });
    } catch { /* لو التخزين مش متاح، بنشغّل من الشبكة بس */ }
}

let el: HTMLAudioElement | null = null;
let url = '';

export function stopAdhRemote(): void {
    // جوه الـAPK الصوت شغال في الخدمة، فبنوقفها هي كمان.
    if (isNative) void stopAdhkarAudio();
    if (!el) return;
    const a = el;
    el = null;
    a.onended = null;
    a.onerror = null;
    try { a.pause(); } catch { /* ignore */ }
    a.removeAttribute('src');
    if (url) { URL.revokeObjectURL(url); url = ''; }
}

export async function playAdhRemote(id: string, onEnd: () => void): Promise<void> {
    stopAdhRemote();
    if (isNative) {
        const off = onAdhkarAudioEnded(() => { off(); onEnd(); });
        const ok = await playAdhkarRemote(BASE + id + '.mp3', id);
        if (ok) return;
        off();
        throw new Error('remote');
    }
    let b = await get(id);
    if (!b) {
        const r = await fetch(BASE + id + '.mp3');
        if (!r.ok) throw new Error('clip ' + r.status);
        b = await r.blob();
        void put(id, b);
    }
    const src = URL.createObjectURL(b);
    const a = new Audio(src);
    el = a;
    url = src;
    a.onended = () => { stopAdhRemote(); onEnd(); };
    try {
        await a.play();
    } catch (e) {
        stopAdhRemote();
        throw e;
    }
}
