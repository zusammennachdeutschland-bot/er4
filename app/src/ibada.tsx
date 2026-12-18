// قسم العبادة: أوقات الصلاة والأذان، الأذكار، القرآن، التسبيح، الأدعية. كله محلي على الجهاز، بدون نت وبدون حساب.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Caption, Group, Header, Ic, useLocalState } from './kit';
import { digits, getLang } from './i18n';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ADHAN_BASE, ADHAN_N, DUAS, duaAt, ensureAyat, duaSlot as setDuaSlot, duaWindow, winFrom, winTo, rotMinutes, syncDua, syncSalawat, syncSuhoor, syncPrayerOngoing, salawatTest, setQuiet, quietStatus, syncAdhOverlay, pendingAdhOpen, adhOverlayTest, adhVoiceName, ayahKhatma, ayahPageDone, ayahProgress, isNative, netAllows, setAdhanActive, playAdhkarAudio, stopAdhkarAudio, onAdhkarAudioEnded, hasAdhAudio, speakAdhkar, adhArabicVoice, hasAdhSet, playAdhSet, stopAdhSet, adhSetStatus, overlayAllowed, openOverlayPref, notifAllowed, notifAsk, exactAlarmAllowed, openExactAlarmPref, testNotification } from './native';
import { playAdhRemote, stopAdhRemote } from './adhRemote';
import { MORNING, EVENING, LEAVING } from './adhkar';
import { HISN_CHAPTERS, HISN_PINNED, HisnChapter, hisnLegacy } from './hisn';
import { ayahSrc, pageOffline, clearQuranAudio, cacheList, countCached, deleteList } from './qaudio';
import { ADH_TIMES } from './adhTimes';
import { GUEST, PUBLIC_SHARE } from './variant';
import { brandProfile } from './brand';
import { getDriveCfg } from './sync-drive';
// تنزيل السورة كاملة: جاهز في الكود، مقفول لحد ما عماد يطلبه (هو قال «مش دلوقتي»).
const SURAH_DL = true;

const L = (ar: string, de: string, en?: string): string => { const l = getLang(); return l === 'ar' ? ar : l === 'de' ? de : (en ?? de); };
const num = (n: number | string): string => digits(String(n));

/** عدّ تصاعدي لرقم صغير في الدايرة. */
function useCountUp(target: number, ms = 520): number {
    const [v, setV] = useState(0);
    useEffect(() => {
        const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) { setV(target); return; }
        let raf = 0;
        const t0 = performance.now();
        const step = (t: number) => {
            const p = Math.min(1, (t - t0) / ms);
            setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
            if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [target, ms]);
    return v;
}

// ---------- مواقيت الصلاة (القاهرة، الهيئة المصرية العامة للمساحة: فجر 19.5 وعشاء 17.5) ----------
const LAT = 30.0444, LNG = 31.2357, FAJR_ANGLE = 19.5, ISHA_ANGLE = 17.5;
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
const fixA = (a: number) => { a %= 360; return a < 0 ? a + 360 : a; };
const fixH = (h: number) => { h %= 24; return h < 0 ? h + 24 : h; };
function julian(y: number, m: number, d: number): number {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPos(jd: number): { decl: number; eqt: number } {
    const D = jd - 2451545.0, g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
    const Lm = fixA(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)));
    const e = 23.439 - 0.00000036 * D;
    const RA = fixH(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(Lm)), Math.cos(rad(Lm)))) / 15);
    return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(Lm)))), eqt: q / 15 - RA };
}
function cairoOffsetHours(y: number, m: number, d: number): number {
    const t = new Date(Date.UTC(y, m - 1, d, 12));
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t);
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - t.getTime()) / 3600000;
}
export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYER_KEYS: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
/** Prayer times for a Cairo calendar day, as epoch ms. */
export function prayerTimes(y: number, m: number, d: number): Record<PrayerKey, number> {
    const jd0 = julian(y, m, d) - LNG / 360;
    const mid = (t: number) => fixH(12 - sunPos(jd0 + t).eqt);
    const angleT = (angle: number, t: number, ccw: boolean) => {
        const { decl } = sunPos(jd0 + t);
        const v = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(LAT))) / (Math.cos(rad(decl)) * Math.cos(rad(LAT)));
        const h = deg(Math.acos(Math.max(-1, Math.min(1, v)))) / 15;
        return mid(t) + (ccw ? -h : h);
    };
    const asrT = (t: number) => {
        const { decl } = sunPos(jd0 + t);
        const ang = -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(LAT - decl))))));
        return angleT(ang, t, false);
    };
    const off = cairoOffsetHours(y, m, d), adj = off - LNG / 15;
    const base = Date.UTC(y, m - 1, d) - off * 3600000;
    const at = (h: number) => Math.round((base + (h + adj - (off - LNG / 15) + (off - LNG / 15)) * 3600000) / 60000) * 60000;
    // hours here are local-mean based; shift them to Cairo wall time
    const wall = (h: number) => Math.round((base + (h + adj) * 3600000) / 60000) * 60000;
    void at;
    return {
        fajr: wall(angleT(FAJR_ANGLE, 5 / 24, true)),
        sunrise: wall(angleT(0.833, 6 / 24, true)),
        dhuhr: wall(mid(12 / 24)),
        asr: wall(asrT(13 / 24)),
        maghrib: wall(angleT(0.833, 18 / 24, false)),
        isha: wall(angleT(ISHA_ANGLE, 18 / 24, false)),
    };
}
export const cairoYMD = (ms: number): { y: number; m: number; d: number } => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return { y: g('year'), m: g('month'), d: g('day') };
};
const cairoDateKey = (ms: number): string => { const { y, m, d } = cairoYMD(ms); return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
/** صفحة خلصت من كارت الآية بتتحسب في الورد مرة واحدة في اليوم، وبترجع عدّاد الآيات. */
export async function mergeAyahPages(): Promise<{ day: number; total: number }> {
    const st = await ayahProgress();
    try {
        if (st.doneToday.length) {
            const raw = localStorage.getItem('er4.quran.v1');
            const q = (raw ? JSON.parse(raw) : {}) as QState;
            const key = cairoDateKey(Date.now());
            const log = { ...(q.log ?? {}) }, marks = { ...(q.done ?? {}) };
            const list: number[] = [...(marks[key] ?? [])];
            let add = 0;
            st.doneToday.forEach((pg) => { if (!list.includes(pg)) { list.push(pg); add++; } });
            if (add) {
                marks[key] = list;
                log[key] = (log[key] ?? 0) + add;
                localStorage.setItem('er4.quran.v1', JSON.stringify({ ...q, log, done: marks }));
            }
        }
    } catch { /* non-fatal */ }
    return { day: st.day, total: st.total };
}
const fmtClock = (ms: number): string => num(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)));
/** Fajr..Isha (no sunrise) for the next `days` Cairo days from `from`, future ones only. Used by the adhan alerts. */
export function upcomingPrayers(from: number, days: number): { key: PrayerKey; at: number }[] {
    const out: { key: PrayerKey; at: number }[] = [];
    for (let i = 0; i < days; i++) {
        const { y, m, d } = cairoYMD(from + i * 86400000);
        const t = prayerTimes(y, m, d);
        (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).forEach((k) => { if (t[k] > from + 30000) out.push({ key: k, at: t[k] }); });
    }
    return out;
}
export const prayerName = (k: PrayerKey): string => ({
    fajr: L('الفجر', 'Fadschr', 'Fajr'), sunrise: L('الشروق', 'Sonnenaufgang', 'Sunrise'), dhuhr: L('الظهر', 'Dhuhr', 'Dhuhr'),
    asr: L('العصر', 'Asr', 'Asr'), maghrib: L('المغرب', 'Maghrib', 'Maghrib'), isha: L('العشاء', 'Ischa', 'Isha'),
}[k]);
const countdown = (ms: number): string => {
    const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60), r = m % 60;
    return h > 0 ? L(`${num(h)} س ${num(r)} د`, `${h} Std ${r} Min`) : L(`${num(r)} دقيقة`, `${r} Min`);
};

// التاريخ الهجري والشمسي — من Intl بتقويم أم القرى، بتوقيت القاهرة.
const dateLoc = (): string => { const l = getLang(); return l === 'ar' ? 'ar-EG-u-nu-latn' : l === 'de' ? 'de-DE' : 'en-GB'; };
export function hijriDate(ms: number): string {
    try { return new Intl.DateTimeFormat(dateLoc() + '-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(ms)); } catch { return ''; }
}
export function gregDate(ms: number): string {
    try { return new Intl.DateTimeFormat(dateLoc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(ms)); } catch { return ''; }
}

/** كارت الرئيسية: الصلاة الجاية + العد التنازلي + التاريخ الهجري والميلادي واليوم. */
export function HomePrayerCard() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 15000); return () => window.clearInterval(t); }, []);
    const { y, m, d } = cairoYMD(now);
    const today = useMemo(() => prayerTimes(y, m, d), [y, m, d]);
    const next = useMemo(() => {
        const list = (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).map((k) => ({ key: k, at: today[k] })).filter((x) => x.at > now);
        if (list.length) return list[0];
        const t = cairoYMD(now + 86400000); return { key: 'fajr' as PrayerKey, at: prayerTimes(t.y, t.m, t.d).fajr };
    }, [today, now]);
    return <a className="hd-pray" href="#/ibada?p=1" style={{ textDecoration: 'none', color: 'inherit' }}>
        <div className="hd-pray-top"><span className="hd-pray-n">{prayerName(next.key)}</span><bdi className="hd-pray-t">{fmtClock(next.at)}</bdi></div>
        <div className="hd-pray-c">{L('بعد', 'in', 'in')} {countdown(next.at - now)}</div>
        <div className="hd-pray-d"><bdi>{hijriDate(now)}</bdi><span>{gregDate(now)}</span></div>
    </a>;
}

/** أصوات الأذان المتاحة: مدمجة في التطبيق (مجلد adhan)، ومصادرها وتراخيصها موثقة. */
export type AdhanVoice = { id: string; file: string; secs: number; ar: string; de: string; credit: string | null; fajrOnly?: boolean };
export const ADHAN_VOICES: AdhanVoice[] = [
    // أذان: مشاري راشد العفاسي، التسجيل الكامل (اختاره عماد بالسمع ١٠ ديسمبر ٢٠٢٦: «ركب ده أوضح»).
    // المصدر: https://archive.org/details/Afasy_Adhan_uP_bY_mUSLEm (ملف adhan-1.mp3) — الصفحة مش بتذكر ترخيص.
    // اتشال الكلام الفاضي من الأول والآخر واتظبط مستواه واتحول لـ56k mono، ونسخة منه جوه الـAPK في res/raw/adhan_v1.mp3.
    // عماد سمع الاتنين وأكّد (١٢ ديسمبر): اللي فيه «الصلاة خير من النوم» هو الطويل ٤:٣١ (v1)، والـ٣:٠٨ (v4) من غيره.
    // فالطويل للفجر بس، والـ٣:٠٨ هو الافتراضي لباقي الصلوات.
    { id: 'v1', file: 'adhan/v1.mp3', secs: 271, ar: 'أذان الفجر — مشاري العفاسي', de: 'Fajr-Adhan — Mishary al-Afasy', credit: 'Mishary Rashid al-Afasy (archive.org)', fajrOnly: true },
    { id: 'v2', file: 'adhan/v2.mp3', secs: 183, ar: 'آذان بصوت عالٍ', de: 'Kräftiger Adhan', credit: 'Andrewler (CC BY-SA 4.0)' }, // commons.wikimedia.org/wiki/File:Azan.ogg
    { id: 'v3', file: 'adhan/v3.mp3', secs: 86, ar: 'آذان قصير', de: 'Kurzer Adhan', credit: 'Aaqib Azeez (CC BY-SA 4.0)' }, // commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3
    // أذان الفجر: مشاري راشد العفاسي، فيه «الصلاة خير من النوم» في مكانها (عماد سمعها وأكدها ٩ ديسمبر ٢٠٢٦).
    // المصدر: https://archive.org/details/adhan.notifications (Mishary_Rashid_al_Afasy_Fajr_Adhan.mp3) — الترخيص على صفحة المصدر: Public Domain Mark 1.0.
    // 56k mono جوه الـAPK في res/raw/adhan_v4.mp3.
    // عماد بلّغ ١٧ ديسمبر إن الظهر والعصر والمغرب والعشاء لسه بيقولوا «الصلاة خير من النوم»، والتسجيل ده هو
    // اللي كان شغال عليهم، فهو أذان فجر كامل وفيه الجملة. عشان كده بقى fajrOnly زي v1، والافتراضي
    // لباقي الصلوات بقى v2 (أذان عادي من غير الجملة).
    { id: 'v4', file: 'adhan/v4.mp3', secs: 188, ar: 'أذان مشاري العفاسي', de: 'Adhan — Mishary al-Afasy', credit: 'Mishary Rashid al-Afasy (Public Domain Mark 1.0)' },
];
const voiceById = (id: string): AdhanVoice => ADHAN_VOICES.find((v) => v.id === id) ?? ADHAN_VOICES[0];

/** أصوات المستخدم الخاصة: الملف نفسه في IndexedDB على الجهاز، والقائمة (الأسماء والمدد) في localStorage. مفيش حاجة بتطلع من الموبايل. */
export type CustomVoice = { id: string; name: string; secs: number };
const CUSTOM_KEY = 'er4.adhan.custom';
export const customVoices = (): CustomVoice[] => { try { const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string') : []; } catch { return []; } };
const idbOpen = (): Promise<IDBDatabase> => new Promise((res, rej) => { const r = indexedDB.open('er4-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function idbPut(key: string, blob: Blob): Promise<void> { const db = await idbOpen(); await new Promise<void>((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(blob, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); db.close(); }
async function idbGet(key: string): Promise<Blob | null> { const db = await idbOpen(); const out = await new Promise<Blob | null>((res, rej) => { const tx = db.transaction('files', 'readonly'); const rq = tx.objectStore('files').get(key); rq.onsuccess = () => res((rq.result as Blob) ?? null); rq.onerror = () => rej(rq.error); }); db.close(); return out; }
async function idbDel(key: string): Promise<void> { const db = await idbOpen(); await new Promise<void>((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').delete(key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); db.close(); }
const readLS = (k: string, d: string): string => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return typeof v === 'string' && v ? v : d; } catch { return d; } };
// صوت الصلوات العادية: لو المحفوظ على الجهاز صوت مخصص للفجر (فيه «الصلاة خير من النوم») بنرجّعه للصوت الأساسي،
// عشان الفجر بس هو اللي يتقال فيه السطر ده. بيحصل على الجهاز اللي عنده الاختيار القديم من غير ما يفتح الإعدادات.
const isFajrOnly = (id: string): boolean => ADHAN_VOICES.some((v) => v.id === id && v.fajrOnly);
// الافتراضي v2 (أذان عادي مؤكد إنه من غير «الصلاة خير من النوم»). v4 (٣:٠٨) لسه متاح في القايمة،
// بس مش افتراضي لحد ما نتأكد إنه من غير الجملة أو نوفر تسجيل مشاري نضيف.
export const adhanVoice = (): string => { const id = readLS('er4.adhan.voice', 'v2'); return isFajrOnly(id) ? 'v2' : id; };
export const adhanVoiceFajr = (): string => {
    const id = readLS('er4.adhan.voice.fajr', 'v1');
    // تصحيح مرة واحدة بعد تبديل التسجيلين: النسخ القديمة كانت بتحفظ v4 كافتراضي للفجر، وv4 بقى التسجيل العادي.
    if (id === 'v4' && readLS('er4.adhan.swap2', '') !== '1') {
        // بنكتب v1 في التخزين نفسه عشان الشاشة تعرض نفس اللي هيشتغل.
        try { localStorage.setItem('er4.adhan.voice.fajr', JSON.stringify('v1')); localStorage.setItem('er4.adhan.swap2', JSON.stringify('1')); } catch { /* ignore */ }
        return 'v1';
    }
    return id;
}; // الافتراضي: أذان الفجر (العفاسي) — و«نفس الصوت» بتخليه فاضي
// صوت مستقل لكل صلاة: 'er4.adhan.voices' فيه اختيار الصلوات اللي المستخدم حددلها صوت، والباقي بيمشي على الافتراضي.
const PRAYER_VOICES_KEY = 'er4.adhan.voices';
export const prayerVoices = (): Record<string, string> => {
    try { const v = JSON.parse(localStorage.getItem(PRAYER_VOICES_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, string> : {}; } catch { return {}; }
};
/** الصوت اللي الصلاة دي هتشغله فعلًا: اختيارها الخاص، وإلا الافتراضي (والفجر ليه افتراضيه القديم). */
export const adhanVoiceFor = (key: string): string => {
    const own = prayerVoices()[key];
    if (own && ADHAN_VOICES.some((v) => v.id === own)) return own;
    return key === 'fajr' ? (adhanVoiceFajr() || adhanVoice()) : adhanVoice();
};
const channelFor = (key: string): string => {
    const pickId = adhanVoiceFor(key);
    // حماية أخيرة: صوت الفجر مايتشغلش في صلاة تانية ولا بالغلط.
    const id = key === 'fajr' ? pickId : (isFajrOnly(pickId) ? 'v2' : pickId);
    // صوت خاص من المستخدم مبيقدرش يبقى صوت قناة إشعار (لازم ملف مدمج في الـAPK) — القناة العادية بصوت النظام.
    if (!ADHAN_VOICES.some((v) => v.id === id)) return 'adhan';
    return `adhan3_${id}`;
};

/** Fresh channel ids (adhan2_*) so a stale silent channel from an older build is replaced; the old ones are deleted. */
async function ensureAdhanChannels(): Promise<boolean> {
    let ok = true;
    for (const v of ADHAN_VOICES) { await LocalNotifications.deleteChannel({ id: `adhan_${v.id}` }).catch(() => undefined); await LocalNotifications.deleteChannel({ id: `adhan2_${v.id}` }).catch(() => undefined); }
    for (const v of ADHAN_VOICES) {
        try { await LocalNotifications.createChannel({ id: `adhan3_${v.id}`, name: `الأذان — ${v.ar}`, description: 'تنبيه أوقات الصلاة بصوت الأذان', importance: 5, visibility: 1, vibration: true, sound: `adhan_${v.id}` }); } catch { ok = false; }
    }
    try { await LocalNotifications.createChannel({ id: 'adhan', name: 'الأذان', description: 'تنبيه أوقات الصلاة', importance: 5, visibility: 1, vibration: true }); } catch { /* older Android */ }
    return ok;
}
/** Test: fires an adhan notification in ~5 s on the real channel and returns the live channel state. */
export async function testAdhan(): Promise<string> {
    if (!isNative) return L('مش على الموبايل', 'Nur auf dem Handy', 'Phone only');
    const perm = await LocalNotifications.requestPermissions().catch(() => null);
    if (!perm || perm.display !== 'granted') return L('الإشعارات مقفولة', 'Benachrichtigungen aus', 'Notifications off');
    if (hasAdhanNative()) {
        await AdhanN.test({ voice: nativeVoice('asr') }).catch(() => undefined);
        try {
            const st = await AdhanN.status();
            return [st.notif ? '' : L('الإشعارات مقفولة', 'Benachrichtigungen aus', 'Notifications off'), st.fullScreen ? '' : L('الشاشة الكاملة مقفولة', 'Vollbild aus', 'Full screen off')].filter(Boolean).join(' · ') || L('تمام', 'OK', 'OK');
        } catch { return ''; }
    }
    const ok = await ensureAdhanChannels();
    const chId = ok ? channelFor('asr') : 'adhan';
    await LocalNotifications.schedule({ notifications: [{ id: 8990100, title: `🕌 ${L('حان الآن موعد أذان', 'Gebetszeit', 'Prayer time')} ${prayerName('asr')}`, body: L('تجربة', 'Test', 'Test'), channelId: chId, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }, smallIcon: 'ic_stat_notify' }] }).catch(() => undefined);
    let info = '';
    try {
        const { channels } = await LocalNotifications.listChannels();
        const c = channels.find((x) => x.id === chId);
        const snd = c?.sound ? L('الصوت شغال', 'Ton an', 'Sound on') : L('الصوت مقفول', 'Ton aus', 'Sound off');
        info = c ? `${snd} · ${L('الأهمية', 'Wichtigkeit', 'Importance')} ${num(c.importance ?? 0)}` : L('القناة مش موجودة', 'Kanal fehlt', 'No channel');
    } catch { info = ''; }
    return info;
}

type AdhanNative = { schedule(o: { items: { at: number; key: string; voice: string }[] }): Promise<unknown>; cancel(): Promise<unknown>; test(o: { voice: string }): Promise<unknown>; preview(o: { voice: string }): Promise<unknown>; stopPreview(): Promise<unknown>; status(): Promise<{ on: boolean; next: number; notif: boolean; fullScreen: boolean }> };
const AdhanN = registerPlugin<AdhanNative>('Adhan');
const hasAdhanNative = (): boolean => isNative && Capacitor.isPluginAvailable('Adhan');
const nativeVoice = (key: string): string => { const id = adhanVoiceFor(key); return ADHAN_VOICES.some((v) => v.id === id) ? id : 'v2'; };

/** Schedules the next 4 days of adhan alerts as local notifications (works offline). The APK with the native adhan sound plays the recording; plain notification otherwise. */
export async function syncAdhan(on: boolean): Promise<void> {
    setAdhanActive(on);
    if (!isNative) return;
    const ids = Array.from({ length: ADHAN_N }, (_, i) => ({ id: ADHAN_BASE + i }));
    await LocalNotifications.cancel({ notifications: ids }).catch(() => undefined);
    if (!on) { if (hasAdhanNative()) await AdhanN.cancel().catch(() => undefined); return; }
    const perm = await LocalNotifications.requestPermissions().catch(() => null);
    if (!perm || perm.display !== 'granted') return;
    if (hasAdhanNative()) {
        // native alarm path: plays on the alarm stream and shows the full-screen card
        await AdhanN.schedule({ items: upcomingPrayers(Date.now(), 4).map((x) => { const v = nativeVoice(x.key); return { at: x.at, key: x.key, voice: x.key !== 'fajr' && (v === 'v1' || v === 'v4') ? 'v2' : v }; }) }).catch(() => undefined);
        return;
    }
    const channelsOk = await ensureAdhanChannels();
    const list = upcomingPrayers(Date.now(), 4).slice(0, ADHAN_N);
    if (!list.length) return;
    await LocalNotifications.schedule({ notifications: list.map((x, i) => ({
        id: ADHAN_BASE + i, title: `🕌 ${L('حان الآن موعد أذان', 'Gebetszeit', 'Prayer time')} ${prayerName(x.key)}`, body: L('القاهرة', 'Kairo', 'Cairo'),
        channelId: channelsOk ? channelFor(x.key) : 'adhan', schedule: { at: new Date(x.at), allowWhileIdle: true }, smallIcon: 'ic_stat_notify',
    })) });
}


/** اختيار صوت المؤذن: قائمة بزرار تشغيل للتجربة، «أضف صوت» من الموبايل (نسخة عماد بس، بيتخزن على الجهاز)، واختيار منفصل لأذان الفجر. */
type VoiceEntry = { id: string; label: string; secs: number; file?: string; custom?: boolean };
function AdhanVoicePicker() {
    const [voice, setVoice] = useLocalState<string>('er4.adhan.voice', 'v2');
    // اختيار قديم كان ممكن يكون صوت الفجر — بنصلحه أول ما الشاشة تفتح.
    useEffect(() => { if (isFajrOnly(voice)) { setVoice('v2'); void syncAdhan(true); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [voice]);
    // الافتراضي لأذان الفجر: تسجيل العفاسي اللي فيه «الصلاة خير من النوم» (v4)، وباقي الصلوات على الصوت الأساسي.
    const [fajrVoice, setFajrVoice] = useLocalState<string>('er4.adhan.voice.fajr', 'v1');
    // تبديل التسجيلين (١٢ ديسمبر): الافتراضي القديم للفجر كان v4، وv4 بقى التسجيل العادي لباقي الصلوات. تصحيح مرة واحدة.
    useEffect(() => {
        try {
            if (localStorage.getItem('er4.adhan.swap2') === null) {
                localStorage.setItem('er4.adhan.swap2', JSON.stringify('1'));
                const f = localStorage.getItem('er4.adhan.voice.fajr');
                if (f === null || f === '"v4"') setFajrVoice('v1');
            }
        } catch { /* ignore */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const [custom, setCustom] = useLocalState<CustomVoice[]>(CUSTOM_KEY, []);
    const [pv, setPv] = useLocalState<Record<string, string>>(PRAYER_VOICES_KEY, {});
    const setPrayerVoice = (k: PrayerKey, id: string) => {
        const next: Record<string, string> = { ...pv };
        if (id) next[k] = id; else delete next[k];
        setPv(next);
        window.setTimeout(() => void syncAdhan(true), 300);
    };
    const [playing, setPlaying] = useState<string | null>(null);
    const [addMsg, setAddMsg] = useState('');
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const fileRef = useRef<HTMLInputElement | null>(null);
    useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null; if (hasAdhanNative()) void AdhanN.stopPreview().catch(() => undefined); }, []);
    const stop = () => { audioRef.current?.pause(); audioRef.current = null; if (hasAdhanNative()) void AdhanN.stopPreview().catch(() => undefined); setPlaying(null); };
    const playUrl = (id: string, url: string, revoke: boolean) => {
        stop();
        const a = new Audio(url);
        audioRef.current = a;
        const done = () => { setPlaying((p) => (p === id ? null : p)); if (revoke) URL.revokeObjectURL(url); };
        a.onended = done;
        a.onerror = done;
        void a.play().then(() => setPlaying(id)).catch(done);
    };
    const toggle = (v: VoiceEntry) => {
        if (playing === v.id) { stop(); return; }
        // الأصوات المدمجة بتتجرّب من الجافا على قناة المنبه، زي الأذان نفسه بالظبط.
        if (!v.custom && hasAdhanNative()) {
            stop();
            setPlaying(v.id);
            void AdhanN.preview({ voice: v.id }).catch(() => setPlaying(null));
            window.setTimeout(() => setPlaying((p) => (p === v.id ? null : p)), (v.secs + 2) * 1000);
            return;
        }
        if (v.custom) {
            void idbGet(`custom:${v.id}`).then((b) => { if (b) playUrl(v.id, URL.createObjectURL(b), true); });
        } else {
            playUrl(v.id, `${import.meta.env.BASE_URL}${v.file ?? 'adhan/v2.mp3'}`, false);
        }
    };
    const addFile = (f: File) => {
        setAddMsg('...');
        const id = `c${Date.now().toString(36)}`;
        const url = URL.createObjectURL(f);
        const probe = new Audio();
        const finish = (secs: number) => {
            URL.revokeObjectURL(url);
            void idbPut(`custom:${id}`, f).then(() => {
                const name = f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 40) || L('صوتي', 'Meine Datei', 'My file');
                setCustom([...custom, { id, name, secs }]);
                setAddMsg('');
            }).catch(() => setAddMsg(L('ماحفظش الملف — المساحة ممكن تكون مليانة.', 'Datei konnte nicht gespeichert werden — eventuell ist der Speicher voll.', 'Could not save the file — storage may be full.')));
        };
        probe.onloadedmetadata = () => finish(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
        probe.onerror = () => finish(0);
        probe.src = url;
    };
    const removeCustom = (v: VoiceEntry) => {
        if (!window.confirm(L(`تمسح «${v.label}» من الموبايل؟`, `„${v.label}" vom Gerät löschen?`, `Delete "${v.label}" from this device?`))) return;
        stop();
        void idbDel(`custom:${v.id}`);
        setCustom(custom.filter((x) => x.id !== v.id));
        if (voice === v.id) setVoice('v2');
        if (fajrVoice === v.id) setFajrVoice('');
    };
    const [testMsg, setTestMsg] = useState('');
    const [trying, setTrying] = useState<string | null>(null);
    const mmss = (sec: number) => sec > 0 ? `${num(Math.floor(sec / 60))}:${num(String(sec % 60).padStart(2, '0'))}` : '—';
    const built: VoiceEntry[] = ADHAN_VOICES.map((v) => ({ id: v.id, label: L(v.ar, v.de), secs: v.secs, file: v.file }));
    const mine: VoiceEntry[] = custom.map((c) => ({ id: c.id, label: c.name, secs: c.secs, custom: true }));
    const all = [...built, ...mine];
    // قايمة «صوت الأذان» (باقي الصلوات) مابتعرّضش صوت الفجر خالص؛ هو متاح في اختيار «أذان الفجر» بس.
    const general = all.filter((v) => !isFajrOnly(v.id));
    // مفيش مدة في القايمة المنسدلة: المدة مكتوبة في السطور اللي فوق، والقايمة الضيقة كانت بتقصّها.
    const optLabel = (v: VoiceEntry) => (v.secs > 0 ? `${v.label} · ${mmss(v.secs)}` : v.label);
    const pick = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { setter(e.target.value); window.setTimeout(() => void syncAdhan(true), 300); };
    const row = (v: VoiceEntry) => (
        <div key={v.id} className="ib-voice">
            <button type="button" className={'ib-play' + (playing === v.id ? ' is-on' : '')} aria-label={L('شغّل', 'Abspielen', 'Play')} onClick={() => toggle(v)}><Ic n={playing === v.id ? 'stop' : 'play'} s={16} w={2} /></button>
            <span className="ib-voice-n">{v.label}{v.custom ? <span className="ib-voice-tag">{L(' · صوتك', ' · deins', ' · yours')}</span> : null}</span>
            <bdi className="ib-voice-l">{mmss(v.secs)}</bdi>
            {v.custom ? <button type="button" className="ib-del" aria-label={L('امسح', 'Löschen', 'Delete')} onClick={() => removeCustom(v)}>✕</button> : null}
        </div>
    );
    const isCustomPicked = (id: string) => id && !ADHAN_VOICES.some((v) => v.id === id);
    // تجربة كل صلاة لوحدها: بيشغّل نفس الملف اللي الصلاة دي هتشغله بالظبط، بنفس اختيار الصوت ونفس مسار الجافا.
    const tryPrayer = (k: PrayerKey) => {
        if (trying === k) { stop(); setTrying(null); setTestMsg(''); return; }
        stop();
        const v = nativeVoice(k);
        const e = ADHAN_VOICES.find((x) => x.id === v);
        setTrying(k);
        setTestMsg(`${prayerName(k)} · ${e ? L(e.ar, e.de) : v}`);
        // الملف اللي في الويب نسخة مطابقة بالبايت للي في res/raw، فالتجربة هنا هي نفس اللي هيسمعه في الصلاة.
        if (e) playUrl(k, `${import.meta.env.BASE_URL}${e.file}`, false);
        window.setTimeout(() => setTrying((t) => (t === k ? null : t)), ((e?.secs ?? 60) + 2) * 1000);
    };
    return <>
        <div className="ib-voices">
            {built.map(row)}
            {mine.length ? mine.map(row) : null}
            {GUEST ? null : <>
                <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) addFile(f); e.target.value = ''; }} />
                <button type="button" className="em-ghost ib-addvoice" onClick={() => fileRef.current?.click()}>＋ {L('أضف صوت أذان من موبايلك', 'Eigenen Adhan vom Handy hinzufügen', 'Add your own adhan from the phone')}</button>
                {addMsg ? <Caption>{addMsg}</Caption> : null}
            </>}
            <Caption>{L('أذان: مشاري راشد العفاسي', 'Adhan: Mishary Rashid al-Afasy', 'Adhan: Mishary Rashid al-Afasy')}</Caption>
        </div>
        <div className="ib-row">
            <span className="ib-lbl">{L('الصوت الافتراضي', 'Standard-Stimme', 'Default voice')}</span>
            <select className="em-input ib-select" value={voice} onChange={pick(setVoice)}>
                {general.map((v) => <option key={v.id} value={v.id}>{optLabel(v)}</option>)}
            </select>
        </div>
        <Caption>{L('الافتراضي بيشتغل لأي صلاة مش محدّد لها صوت لوحدها.', 'Die Standard-Stimme gilt für jede Gebetszeit ohne eigene Auswahl.', 'The default plays for any prayer without its own choice.')}</Caption>
        {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).map((k) => {
            const own = pv[k] ?? '';
            const effId = own && all.some((v) => v.id === own) ? own : (k === 'fajr' ? (fajrVoice || voice) : voice);
            const effName = all.find((v) => v.id === effId)?.label ?? '';
            return <div className="ib-row" key={k}>
                <button type="button" className={'ib-play' + (trying === k ? ' is-on' : '')} aria-label={L('شغّل', 'Abspielen', 'Play')} onClick={() => tryPrayer(k)}>
                    <Ic n={trying === k ? 'stop' : 'play'} s={16} w={2} />
                </button>
                <span className="ib-lbl">{prayerName(k)}{own ? ' ✓' : ''}</span>
                <select className="em-input ib-select" value={own} onChange={(e) => setPrayerVoice(k, e.target.value)} aria-label={prayerName(k)}>
                    <option value="">{`${L('افتراضي', 'Standard', 'Default')} (${effName})`}</option>
                    {(k === 'fajr' ? all.filter((v) => v.id !== 'v4') : general).map((v) => <option key={v.id} value={v.id}>{optLabel(v)}</option>)}
                </select>
            </div>;
        })}
        <button type="button" className="em-ghost ib-addvoice" onClick={() => { setTestMsg('...'); void testAdhan().then(setTestMsg); }}>{L('جرّب الأذان دلوقتي', 'Adhan jetzt testen', 'Test adhan now')}</button>
        {testMsg ? <Caption>{testMsg}</Caption> : null}
    </>;
}

function PrayerSection() {
    const [adhanOn, setAdhanOn] = useLocalState<boolean>('er4.adhan.on', false);
    const [notifDenied, setNotifDenied] = useState(false);
    useEffect(() => {
        if (!GUEST) return;
        void (async () => {
            try {
                const { LocalNotifications } = await import('@capacitor/local-notifications');
                const perm = await LocalNotifications.checkPermissions();
                setNotifDenied(perm.display !== 'granted');
            } catch { /* web or no plugin */ }
        })();
    }, []);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 20000); return () => window.clearInterval(t); }, []);
    const { y, m, d } = cairoYMD(now);
    const today = useMemo(() => prayerTimes(y, m, d), [y, m, d]);
    const next = useMemo(() => {
        const list = (['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).map((k) => ({ key: k, at: today[k] })).filter((x) => x.key !== 'sunrise' && x.at > now);
        if (list.length) return list[0];
        const t = cairoYMD(now + 86400000); return { key: 'fajr' as PrayerKey, at: prayerTimes(t.y, t.m, t.d).fajr };
    }, [today, now]);
    useEffect(() => { void syncAdhan(adhanOn); }, [adhanOn]);
    useEffect(() => { if (!adhanOn) return; const t = window.setInterval(() => void syncAdhan(true), 6 * 3600000); return () => window.clearInterval(t); }, [adhanOn]);
    return <Group label={L('مواقيت الصلاة', 'Gebetszeiten', 'Prayer times')} heading>
        <div className="ib-next"><div className="ib-next-n">{prayerName(next.key)} <bdi>{fmtClock(next.at)}</bdi></div><div className="ib-next-c">{L('بعد', 'in', 'in')} {countdown(next.at - now)}</div></div>
        <div className="ib-row"><span className="ib-lbl">{L('التاريخ الهجري', 'Hijri-Datum', 'Hijri date')}</span><bdi>{hijriDate(now)}</bdi></div>
        <div className="ib-times">
            {PRAYER_KEYS.map((k) => <div key={k} className={'ib-time' + (k === next.key ? ' is-next' : '') + (k === 'sunrise' ? ' is-sun' : '')}><span>{prayerName(k)}</span><bdi>{fmtClock(today[k])}</bdi></div>)}
        </div>
            <PrayerOngoingRow today={today} />
            <SuhoorRow />
            {GUEST && !adhanOn ? <div className="ib-note">{L('الآذان مقفول', 'Adhan ist aus', 'Adhan is off')}</div> : null}
            {GUEST && adhanOn && notifDenied ? <div className="ib-note">{L('الإشعارات مقفولة في الموبايل', 'Benachrichtigungen sind aus', 'Notifications are off')}</div> : null}
    </Group>;
}

/** إشعار ثابت في شريط الإشعارات: الصلاة الجاية ووقتها والوقت الباقي. */
function PrayerOngoingRow({ today }: { today: Record<string, number> }) {
    const [on, setOn] = useLocalState<boolean>('er4.prayer.ongoing', true);
    useEffect(() => {
        if (!isNative) return;
        void syncPrayerOngoing(on, { fajr: today.fajr, dhuhr: today.dhuhr, asr: today.asr, maghrib: today.maghrib, isha: today.isha });
        if (!on) return;
        const t = window.setInterval(() => void syncPrayerOngoing(true, { fajr: today.fajr, dhuhr: today.dhuhr, asr: today.asr, maghrib: today.maghrib, isha: today.isha }), 6 * 3600000);
        return () => window.clearInterval(t);
    }, [on, today]);
    return <div className="ib-row">
        <span className="ib-lbl">{L('إشعار الصلاة الثابت', 'Ständige Gebetsanzeige', 'Ongoing prayer notice')}</span>
        <div className="ib-seg" role="group">
            <button type="button" className={on ? 'is-on' : ''} onClick={() => setOn(true)}>{L('شغال', 'An', 'On')}</button>
            <button type="button" className={!on ? 'is-on' : ''} onClick={() => setOn(false)}>{L('مش شغال', 'Aus', 'Off')}</button>
        </div>
    </div>;
}

/** منبه السحور: بيختار مدة قبل الفجر بس، والمنبه بيتظبط على فجر اليوم نفسه. */
const SUHOOR_OFFSETS = [15, 30, 60, 90, 120];
function SuhoorRow() {
    const [on, setOn] = useLocalState<boolean>('er4.suhoor.on', false);
    const [min, setMin] = useLocalState<number>('er4.suhoor.min', 90);
    const { y, m, d } = cairoYMD(Date.now());
    const pt = useMemo(() => prayerTimes(y, m, d), [y, m, d]);
    const fajrMin = useMemo(() => { const t = new Date(pt.fajr); return t.getHours() * 60 + t.getMinutes(); }, [pt]);
    useEffect(() => { void syncSuhoor(on, min, fajrMin); }, [on, min, fajrMin]);
    const at = useMemo(() => { const t = new Date(pt.fajr); t.setMinutes(t.getMinutes() - min); return t.getTime(); }, [pt, min]);
    const label = (v: number) => v === 15 ? L('ربع ساعة', 'Viertelstunde', 'Quarter hour')
        : v === 30 ? L('نص ساعة', 'Halbe Stunde', 'Half hour')
        : v === 60 ? L('ساعة', 'Stunde', 'Hour')
        : v === 90 ? L('ساعة ونص', 'Anderthalb Stunden', '90 minutes')
        : L('ساعتين', 'Zwei Stunden', 'Two hours');
    return <>
        <div className="ib-row">
            <span className="ib-lbl">{L('منبه السحور', 'Sahur-Wecker', 'Suhoor alarm')}</span>
            <div className="ib-seg" role="group">
                <button type="button" className={on ? 'is-on' : ''} onClick={() => setOn(true)}>{L('شغال', 'An', 'On')}</button>
                <button type="button" className={!on ? 'is-on' : ''} onClick={() => setOn(false)}>{L('مش شغال', 'Aus', 'Off')}</button>
            </div>
        </div>
        {on ? <>
            <div className="ib-seg ib-suhoor-seg" role="group" aria-label={L('قبل الفجر بكام', 'Wie lange vor Fajr', 'How long before Fajr')}>
                {SUHOOR_OFFSETS.map((v) => <button key={v} type="button" className={min === v ? 'is-on' : ''} onClick={() => setMin(v)}>{label(v)}</button>)}
            </div>
            <div className="ib-note">{L('هيرن', 'Klingelt', 'Rings') + ' ' + fmtClock(at) + ' · ' + label(min) + ' ' + L('قبل الفجر', 'vor Fajr', 'before Fajr')}</div>
        </> : null}
    </>;
}

// ---------- الأذكار ----------
// الأذكار والعدد من حصن المسلم (باب أذكار الصباح والمساء)، والترتيب زي نسك:
// آية الكرسي، المعوذات، أصبحنا وأصبح الملك لله... ومكانها من الفجر للعصر، والمساء من العصر للفجر.
const REP: Record<number, string> = { 1: 'مرة واحدة', 2: 'كررها مرتين', 3: 'كررها ثلاث', 4: 'كررها أربع', 5: 'كررها خمس', 7: 'كررها سبع', 10: 'كررها عشر', 100: 'كررها مائة' };
type AdhkarState = { date: string; m: Record<number, number>; e: Record<number, number>; x?: Record<number, number> };

// حالة كارت الأذكار العايم: شغال ولا لأ، مواعيده، وإيه اللي مانعه لو مش بيطلع.
function AdhkarCardState() {
    const [on, setOn] = useState<boolean>(true);
    const [ov, setOv] = useState(true);
    const [nt, setNt] = useState(true);
    const [ex, setEx] = useState(true);
    const [times, setTimes] = useState<{ f: string; a: string }>({ f: '', a: '' });
    const refresh = () => {
        try {
            const rawOn = localStorage.getItem('er4.adhkar.popup');
            setOn(rawOn === null ? true : String(rawOn).replace(/"/g, '') !== 'false');
            const rawD = localStorage.getItem('er4.adhkar.delay');
            const delay = Number(String(rawD ?? '0').replace(/"/g, '')) || 0;
            const t = cairoYMD(Date.now());
            const p = prayerTimes(t.y, t.m, t.d);
            const hm = (ms: number) => { const d = new Date(ms + delay * 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
            setTimes({ f: hm(p.fajr), a: hm(p.asr) });
        } catch { /* ignore */ }
        void overlayAllowed().then(setOv).catch(() => undefined);
        void notifAllowed().then(setNt).catch(() => undefined);
        void exactAlarmAllowed().then(setEx).catch(() => undefined);
    };
    useEffect(() => {
        refresh();
        const f = () => refresh();
        window.addEventListener('er4-adh-changed', f);
        document.addEventListener('visibilitychange', f);
        return () => { window.removeEventListener('er4-adh-changed', f); document.removeEventListener('visibilitychange', f); };
    }, []);
    const turnOn = () => { try { localStorage.setItem('er4.adhkar.popup', 'true'); } catch { /* ignore */ } setOn(true); window.dispatchEvent(new Event('er4-adh-changed')); };
    return <>
        <div className="ib-note">{on ? L('كارت الأذكار شغال', 'Adhkar-Karte an', 'Adhkar card on') + ' · ' + times.f + ' · ' + times.a : L('كارت الأذكار مقفول', 'Adhkar-Karte aus', 'Adhkar card off')}</div>
        {!on ? <button type="button" className="em-ghost" onClick={turnOn}>{L('شغّله', 'Einschalten', 'Turn on')}</button> : null}
        {!ov ? <><div className="ib-note">{L('محتاج إذن الظهور فوق التطبيقات', 'Braucht Overlay-Erlaubnis', 'Needs overlay permission')}</div><button type="button" className="em-ghost" onClick={() => void openOverlayPref()}>{L('فعّله', 'Aktivieren', 'Enable')}</button></> : null}
        {!ex ? <><div className="ib-note">{L('التنبيهات الدقيقة مقفولة', 'Exakte Alarme aus', 'Exact alarms off')}</div><button type="button" className="em-ghost" onClick={() => void openExactAlarmPref()}>{L('فعّلها', 'Aktivieren', 'Enable')}</button></> : null}
        {!nt ? <><div className="ib-note">{L('الإشعارات مقفولة في الموبايل', 'Benachrichtigungen aus', 'Notifications off')}</div><button type="button" className="em-ghost" onClick={() => void notifAsk()}>{L('فعّلها', 'Aktivieren', 'Enable')}</button></> : null}
    </>;
}

// كارت الذكر بيكبر على قد النص، والخط بيصغر لما الذكر يطول عشان النص كله يبان.
// ذكر واحد ممكن يكون له أكتر من مقطع (زي الإخلاص والمعوذتين): بنفصلهم بفاصلة.
const adhClips = (v?: string): string[] => (v ? v.split(',').map((t) => t.trim()).filter((t) => t.length > 0) : []);
const adhFont = (s: string): string => {
    const n = (s || '').replace(/\s+/g, ' ').trim().length;
    return n > 320 ? '16.5px' : n > 230 ? '18px' : n > 140 ? '19.5px' : '22px';
};
function AdhkarSection({ chapter, start, onBack }: { chapter: HisnChapter; start?: number; onBack: () => void }) {
    const today = cairoDateKey(Date.now());
    const [st, setSt] = useLocalState<AdhkarState>('er4.adhkar.v1', { date: today, m: {}, e: {} });
    // نافذة كل طقم من مواقيت النهاردة: الصباح من الفجر للعصر، والمساء من العصر للفجر.
    const win = useMemo(() => { const t = cairoYMD(Date.now()); const p = prayerTimes(t.y, t.m, t.d); const now = Date.now(); return { morning: now >= p.fajr && now < p.asr }; }, []);
    // الباب هو اللي بيحدد الصوت والعدّاد: الصباح والمساء والخروج ليهم مخزنهم القديم، وأي باب جديد ليه مفتاحه.
    const which: 'm' | 'e' | 'x' = chapter.id === 'morning' ? 'm' : chapter.id === 'evening' ? 'e' : 'x';
    const legacy = hisnLegacy(chapter.id);
    const cur: AdhkarState = st.date === today ? st : { date: today, m: {}, e: {} };
    const [hs, setHs] = useLocalState<{ date: string; c: Record<string, number> }>('er4.hisn.v1', { date: today, c: {} });
    const list = chapter.items;
    const counts: Record<number, number> = {};
    list.forEach((it, k) => {
        const v = legacy ? ((cur[which] ?? {})[k] ?? 0) : (hs.date === today ? hs.c[chapter.id + ':' + it.id] ?? 0 : 0);
        if (v) counts[k] = v;
    });
    const bump = (k: number) => {
        if (legacy) { setSt((p) => { const b: AdhkarState = p.date === today ? p : { date: today, m: {}, e: {} }; const bw = b[which] ?? {}; const c2 = bw[k] ?? 0; return c2 >= list[k].n ? b : { ...b, [which]: { ...bw, [k]: c2 + 1 } }; }); return; }
        setHs((p) => { const b = p.date === today ? p : { date: today, c: {} }; const key = chapter.id + ':' + list[k].id; const c2 = b.c[key] ?? 0; return c2 >= list[k].n ? b : { ...b, c: { ...b.c, [key]: c2 + 1 } }; });
    };
    const setTitle = L(chapter.title, chapter.titleDe, chapter.titleEn);
    const [i, setI] = useState(Math.max(0, Math.min(start ?? 0, list.length - 1)));
    // لو الكارت العايم فتح التطبيق: نروح على الطقم والذكر اللي كان ظاهر وقت الدوسة.
    useEffect(() => { void pendingAdhOpen().then((p) => { if (!p) return; if (p.set === 'm' && chapter.id !== 'morning') return; if (p.set === 'e' && chapter.id !== 'evening') return; setI(Math.max(0, Math.min(p.at, list.length - 1))); }); }, []);
    const at = Math.max(0, Math.min(i, list.length - 1));
    const x = list[at], c = counts[at] ?? 0, left = Math.max(0, x.n - c), ok = left === 0;
    const done = list.filter((d2, k) => (counts[k] ?? 0) >= d2.n).length;
    const pct = Math.round((done * 100) / list.length);
    const go = (d2: number) => setI((p) => Math.max(0, Math.min(list.length - 1, p + d2)));
    const tap = () => {
        if (ok) return;
        try { navigator.vibrate?.(12); } catch { /* no haptics */ }
        bump(at);
        if (left === 1 && at < list.length - 1) { const w0 = which; window.setTimeout(() => { if (w0 === which) setI(at + 1); }, 420); }
    };
    // السحب: التمرير جوه النص مش بغيّر الذكر. تغيير الذكر بس بسحب أفقي واضح من بره منطقة النص.
    const ges = useRef({ x: 0, y: 0, axis: '' as '' | 'x' | 'y', inText: false });
    const cardStart = (e: React.TouchEvent) => {
        e.stopPropagation();
        const t = e.touches[0]; if (!t) return;
        const el = e.target as HTMLElement | null;
        ges.current = { x: t.clientX, y: t.clientY, axis: '', inText: !!el?.closest?.('.ib-adh-text') };
    };
    const cardMove = (e: React.TouchEvent) => {
        e.stopPropagation();
        const t = e.touches[0]; const g = ges.current;
        if (!t || g.axis) return;
        const dx = t.clientX - g.x, dy = t.clientY - g.y;
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        g.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    };
    const cardEnd = (e: React.TouchEvent) => {
        e.stopPropagation();
        const g = ges.current; const t = e.changedTouches[0];
        ges.current = { ...g, axis: '' };
        if (!t) return;
        if (g.inText || g.axis === 'y') return;
        const dx = t.clientX - g.x, dy = t.clientY - g.y;
        if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        go(dx < 0 ? 1 : -1);
    };
    const scrRef = useRef<HTMLDivElement | null>(null);
    // الأذكار كلها في صفحة واحدة، وكل ذكر ليه زرار تشغيل وزرار عدّ بتاعه.
    const [playAt, setPlayAt] = useState(-1);
    const [fz, setFz] = useState(19);
    // تشغيل الطقم كله: نفس تسجيل العفاسي المتصل، والذكر اللي بيتقرا بيتعلّم ويتابع الصفحة.
    const [setOn, setSetOn] = useState(false);
    const setRef = useRef<HTMLAudioElement | null>(null);
    const timesRef = useRef<Record<string, [number, number][]> | null>(null);
    const [hl, setHl] = useState(-1);
    const seqRef = useRef(0);
    const stopSet = () => { seqRef.current++; void stopAdhSet(); void stopAdhkarAudio(); stopAdhRemote(); const a = setRef.current; if (a) { try { a.pause(); a.removeAttribute('src'); } catch { /* ignore */ } } setRef.current = null; setSetOn(false); setHl(-1); };
    // طقم الخروج مالوش تسجيل واحد: بنشغّل مقاطعه ورا بعض.
    // طقم الباب كله: بنمشي على بنود الباب نفسه — اللي له تسجيل بيتشغّل، واللي مالوش بيتقرا بصوت الموبايل.
    const playSeq = async () => {
        const tok = ++seqRef.current;
        setSetOn(true); setBusy(false); setSetErr(false);
        for (let k = 0; k < list.length; k++) {
            if (seqRef.current !== tok) return;
            setHl(k);
            const el2 = document.querySelector(`[data-adh="${k}"]`);
            if (el2) el2.scrollIntoView({ block: 'center', behavior: 'smooth' });
            const cs = adhClips(list[k].a);
            const txt = list[k].t;
            await new Promise<void>((res) => {
                let done = false;
                const fin = () => { if (done) return; done = true; off(); res(); };
                const off = cs.length ? onAdhkarAudioEnded(fin) : () => { /* مفيش تسجيل */ };
                if (cs.length) void playAdhkarAudio(cs);
                else if (hasAdhAudio()) void speakAdhkar(txt).then((ok) => { if (!ok) fin(); });
                else { fin(); return; }
                window.setTimeout(fin, 90000);
            });
        }
        if (seqRef.current === tok) { setHl(-1); setSetOn(false); }
    };
    const [busy, setBusy] = useState(false);
    const [setErr, setSetErr] = useState(false);
    const withTimeout = <T,>(p2: Promise<T>, ms: number, fallback: T): Promise<T> => Promise.race([p2.catch(() => fallback), new Promise<T>((r) => window.setTimeout(() => r(fallback), ms))]);
    const playSet = async () => {
        if (busy) { stopSet(); setBusy(false); return; }
        if (setOn) { stopSet(); return; }
        setSetErr(false);
        // جوه الـAPK: كل ذكر ليه مقطعه جوّه التطبيق، فبنشغّلهم ورا بعض من غير نت خالص.
        if (isNative && hasAdhAudio() && list.some((x) => x.a)) {
            const tok = ++seqRef.current;
            setSetOn(true);
            for (let k = 0; k < list.length; k++) {
                if (seqRef.current !== tok) return;
                setHl(k);
                const el2 = document.querySelector(`[data-adh="${k}"]`);
                if (el2) el2.scrollIntoView({ block: 'center', behavior: 'smooth' });
                const cs = adhClips(list[k].a);
                if (!cs.length) continue;
                await new Promise<void>((res) => {
                    const off = onAdhkarAudioEnded(() => { off(); res(); });
                    void playAdhkarAudio(cs);
                    window.setTimeout(() => { off(); res(); }, 90000);
                });
            }
            if (seqRef.current === tok) { setHl(-1); setSetOn(false); }
            return;
        }
        if (which === 'x') { void playSeq(); return; }
        setBusy(true);
        void stopAdhkarAudio(); stopAdhRemote(); setPlayAt(-1);
        timesRef.current = ADH_TIMES as Record<string, [number, number][]>;
        // جوه الـ APK التسجيل متحطوط في التطبيق نفسه، فبيشتغل في لحظة ومن غير نت؛ على الويب بيجي من السيرفر.
        const remote = `https://er4-ota.pages.dev/adhkar/${which === 'm' ? 'sabah' : 'masaa'}.mp3`;
        // الملف بيتنزّل مرة واحدة ويتحفظ على الجهاز، فبيشتغل بعد كده من غير نت.
        if (hasAdhSet()) {
            const ok2 = await withTimeout(playAdhSet(remote, setTitle, which === 'm' ? 'sabah' : 'masaa'), 3000, false);
            if (ok2) {
                setSetOn(true); setHl(-1); setBusy(false);
                // لو الخدمة ما بدأتش تشغّل فعلاً، منسيبش الزرار معلّق: بنشغّل من مشغّل الصفحة.
                window.setTimeout(() => {
                    void adhSetStatus().then((st2) => {
                        if (!st2 || st2.playing || st2.pos > 0) return;
                        void stopAdhSet();
                        let a2 = setRef.current;
                        if (!a2) { a2 = new Audio(); a2.className = 'ib-adh-audio'; a2.preload = 'auto'; document.body.appendChild(a2); setRef.current = a2; }
                        a2.src = remote;
                        a2.onended = () => stopSet();
                        a2.onerror = () => { setSetErr(true); setSetOn(false); };
                        void a2.play().then(() => { setSetOn(true); setSetErr(false); }).catch(() => { setSetErr(true); setSetOn(false); });
                    });
                }, 5000);
                return;
            }
        }
        let a = setRef.current;
        if (!a) { a = new Audio(); a.className = 'ib-adh-audio'; a.preload = 'auto'; document.body.appendChild(a); }
        setRef.current = a;
        a.src = remote;
        a.onended = () => stopSet();
        a.onerror = () => { setSetErr(true); stopSet(); };
        a.ontimeupdate = () => {
            const list2 = timesRef.current?.[which === 'm' ? 'sabah' : 'masaa'];
            if (!list2) return;
            const t = a.currentTime;
            let k = -1;
            for (const [idx, st] of list2) { if (t >= st) k = idx - 1; else break; }
            if (k < 0 && list2.length) k = list2[0][0] - 1;
            if (k !== hl) { setHl(k); const el2 = document.querySelector(`[data-adh="${k}"]`); if (el2) el2.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        };
        const played = await withTimeout(a.play().then(() => true).catch(() => false), 8000, false);
        if (played) { setSetOn(true); } else { setSetErr(true); stopSet(); }
        setBusy(false);
    };
    useEffect(() => () => stopSet(), []); // eslint-disable-line react-hooks/exhaustive-deps
    const shareDhikr = async (t: string) => { try { if (navigator.share) { await navigator.share({ text: t }); return; } await navigator.clipboard.writeText(t); } catch { /* المستخدم قفل المشاركة */ } };
    const playItem = (k: number) => {
        const d2 = list[k];
        if (!d2) return;
        if (playAt === k) { void stopAdhkarAudio(); stopAdhRemote(); setPlayAt(-1); return; }
        void stopAdhkarAudio(); stopAdhRemote();
        if (d2.a && hasAdhAudio()) { void playAdhkarAudio(adhClips(d2.a)); setPlayAt(k); return; }
        if (hasAdhAudio()) { setPlayAt(k); void speakAdhkar(d2.t).then((okk) => { if (!okk) { setPlayAt(-1); setNoAr(true); } }); }
    };
    const tapAt = (k: number) => {
        const d2 = list[k]; if (!d2) return;
        const c2 = counts[k] ?? 0; if (c2 >= d2.n) return;
        try { navigator.vibrate?.(12); } catch { /* no haptics */ }
        bump(k);
    };
    useEffect(() => { const el = scrRef.current; if (!el) return; el.scrollTop = 0; el.classList.toggle('is-end', el.scrollHeight <= el.clientHeight + 4); }, [at, which]);
    // الذكر بيتقرأ لوحده لما يظهر (زي الصلاة على النبي)، وبيرجع يتقرأ لو داس على الزرار تاني.
    const [playing, setPlaying] = useState(false);
    // لو الموبايل مفيهوش صوت عربي منقراش الذكر بصوت هندي؛ بنقول للمستخدم بدل كده.
    const [noAr, setNoAr] = useState(false);
    useEffect(() => { if (!hasAdhAudio()) return; void adhArabicVoice().then((ok) => { if (ok !== true) setNoAr(true); }); }, []);
    useEffect(() => { const off = onAdhkarAudioEnded(() => setPlaying(false)); return () => { off(); void stopAdhkarAudio(); stopAdhRemote(); }; }, []);
    // مفيش تشغيل لوحده: الذكر بيفضل ساكت لحد ما يتدوس على زرار التشغيل.
    useEffect(() => { void stopAdhkarAudio(); stopAdhRemote(); setPlaying(false); }, [at, which]);
    const toggleSound = () => {
        if (playing) { void stopAdhkarAudio(); stopAdhRemote(); setPlaying(false); return; }
        if (x.a && hasAdhAudio()) { void playAdhkarAudio(adhClips(x.a)); setPlaying(true); return; }
        // مفيش تسجيل للذكر: صوت جوجل اللي في الموبايل بيقراه، بس لو فيه صوت عربي بس.
        if (hasAdhAudio()) {
            setPlaying(true);
            void speakAdhkar(x.t).then((ok) => { if (!ok) { setPlaying(false); setNoAr(true); } });
        }
    };
    const body = <>
        <button type="button" className="em-ghost ib-hisn-back" onClick={onBack}>‹ {L('كل الأبواب', 'Alle Kapitel', 'All chapters')}</button>
        {chapter.window === 'morning' ? <div className="ib-adh-win">{L('من بعد الفجر حتى العصر', 'Von Fadschr bis Asr', 'After Fajr until Asr')}</div> : chapter.window === 'evening' ? <div className="ib-adh-win">{L('من بعد العصر حتى الفجر', 'Von Asr bis Fadschr', 'After Asr until Fajr')}</div> : chapter.id === 'leaving' ? <div className="ib-adh-win">{L('وقت الخروج من البيت', 'Beim Verlassen des Hauses', 'When leaving the house')}</div> : null}
        <div className="ib-adh-prog"><span style={{ width: pct + '%' }} /></div>
        <div className="ib-adh-pct"><bdi dir="ltr">{num(at + 1) + ' / ' + num(list.length)}</bdi><bdi dir="ltr">{num(pct) + '٪'}</bdi></div>
        <div className="ib-adh-top">
            <div className="ib-adh-ttl">{setTitle}</div>
            <div className="ib-adh-tools">
                <button type="button" className="ib-adh-tool" onClick={() => setFz((v) => Math.max(15, v - 1))} aria-label={L('صغّر الخط', 'Kleiner', 'Smaller')}>A−</button>
                <button type="button" className="ib-adh-tool" onClick={() => setFz((v) => Math.min(30, v + 1))} aria-label={L('كبّر الخط', 'Größer', 'Bigger')}>A+</button>
                <button type="button" className={'ib-adh-set' + (setOn ? ' is-on' : '')} onClick={() => { void playSet(); }} aria-label={setOn ? L('وقف الأذكار', 'Adhkar stoppen', 'Stop the adhkar') : L('شغّل الأذكار كلها', 'Alle Adhkar abspielen', 'Play all adhkar')}><Ic n={setOn ? 'stop' : 'play'} s={16} w={2} /><span>{busy ? L('بيحمّل…', 'Lädt…', 'Loading…') : setOn ? L('وقف', 'Stopp', 'Stop') : L('شغّل الكل', 'Alle', 'Play all')}</span></button>
            </div>
        </div>
        {setErr ? <div className="ib-note">{L('التسجيل مش بيتحمّل دلوقتي، جرّب تاني', 'Aufnahme lädt nicht, versuch es nochmal', 'The recording is not loading, try again')}</div> : null}
        <div className="ib-adh-stack">
            {list.map((d2, k) => {
                const c2 = counts[k] ?? 0, left2 = Math.max(0, d2.n - c2), okk = left2 === 0;
                // الذكر اللي خلص بيختفي من القايمة، وبيرجع لوحده لما الطقم يتصفّر (تاريخ جديد) أو لما يتشال العدّ.
                if (okk) return null;
                const on = playAt === k;
                return <div className={'ib-adh-item' + (on ? ' is-on' : '') + (hl === k ? ' is-rec' : '')} key={k} data-adh={k}>
                    <div className="ib-adh-body" role="button" tabIndex={0} onClick={() => tapAt(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapAt(k); } }}>
                        <div className="ib-ar ib-adh-txt" dir="rtl" lang="ar" style={{ fontSize: fz }}>{d2.t}</div>
                    </div>
                    <div className="ib-adh-foot">
                        <button type="button" className={'ib-adh-fbtn ib-adh-fplay' + (on ? ' is-on' : '')} onClick={() => playItem(k)} disabled={!d2.a && (!hasAdhAudio() || noAr)} aria-label={on ? L('وقف القراءة', 'Vorlesen stoppen', 'Stop reading') : L('اقرأ الذكر', 'Vorlesen', 'Read aloud')}><Ic n={on ? 'stop' : 'play'} s={16} w={2} /></button>
                        <button type="button" className="ib-adh-fbtn ib-adh-fshare" onClick={() => { void shareDhikr(d2.t); }} aria-label={L('شارك', 'Teilen', 'Share')}><Ic n="share" s={16} w={2} /><span>{L('مشاركة', 'Teilen', 'Share')}</span></button>
                        <span className="ib-adh-frep">{L('التكرار', 'Wiederholen', 'Repeat')}</span>
                        <button type="button" className={'ib-adh-fcount' + (okk ? ' is-done' : '')} onClick={() => tapAt(k)} aria-label={L('عدّ', 'Zählen', 'Count')}>{okk ? '✓' : <bdi dir="ltr">{num(left2)}</bdi>}</button>
                    </div>
                    {!GUEST && !d2.a && !hasAdhAudio() ? <div className="ib-note">{L('مفيش تسجيل للذكر ده', 'Keine Aufnahme für diesen Dhikr', 'No recording for this dhikr')}</div> : null}
                    {!GUEST && !d2.a && hasAdhAudio() && noAr ? <div className="ib-note">{L('مفيش صوت عربي على الموبايل، نزّل صوت عربي من إعدادات الصوت', 'Keine arabische Stimme auf dem Handy', 'No Arabic voice installed on this phone')}</div> : null}
                </div>;
            })}
        </div>
        {!GUEST ? <AdhkarCardState /> : null}
        {done === list.length ? <Caption>{L('خلّصت أذكار النهاردة ✅', 'Heute fertig ✅', 'Done for today ✅')}</Caption> : null}

    </>;
    return body;
}

// ---------- القرآن (النص كامل محلي، ٦٠٤ صفحة مصحف المدينة) ----------
type QData = { sn: string[]; p: [number, number, string][][]; j: number[] };
type QState = { page: number; size: number; target: number; log: Record<string, number>; khatmas: number; done?: Record<string, number[]> };
const Q0: QState = { page: 1, size: 24, target: 4, log: {}, khatmas: 0, done: {} };
const surahStart = (q: QData): number[] => { const out: number[] = []; q.p.forEach((pg, i) => pg.forEach(([s, n]) => { if (n === 1 && out[s - 1] === undefined) out[s - 1] = i + 1; })); return out; };
function streakOf(log: Record<string, number>): number {
    let n = 0, ms = Date.now();
    if (!(log[cairoDateKey(ms)] > 0)) ms -= 86400000;
    while (log[cairoDateKey(ms)] > 0) { n++; ms -= 86400000; }
    return n;
}
function QuranSection() {
    const [qs, setQs] = useLocalState<QState>('er4.quran.v1', Q0);
    const q: QState = { ...Q0, ...qs };
    const [data, setData] = useState<QData | null>(null);
    const [ay, setAy] = useState({ day: 0, total: 0 });
    const [err, setErr] = useState(false);
    const [open, setOpen] = useState(false);
    const topRef = useRef<HTMLDivElement>(null);
    useEffect(() => { if (!open || data) return; void import('./quran.json').then((m) => setData((m as unknown as { default: QData }).default)).catch(() => setErr(true)); }, [open, data]);
    useEffect(() => {
        let live = true;
        void mergeAyahPages().then((r) => {
            if (!live) return;
            setAy(r);
            try { const raw = localStorage.getItem('er4.quran.v1'); if (raw) setQs(JSON.parse(raw) as QState); } catch { /* ignore */ }
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const starts = useMemo(() => (data ? surahStart(data) : []), [data]);
    const today = cairoDateKey(Date.now()), todayN = q.log[today] ?? 0;
    const set = (patch: Partial<QState>) => setQs({ ...q, ...patch });
    const goPage = (p: number) => { set({ page: Math.min(604, Math.max(1, p)) }); topRef.current?.scrollIntoView({ block: 'start' }); };
    const markRead = () => {
        const nextPage = q.page >= 604 ? 1 : q.page + 1;
        set({ page: nextPage, log: { ...q.log, [today]: todayN + 1 }, khatmas: q.page >= 604 ? q.khatmas + 1 : q.khatmas });
        // الصفحة اللي خلّصها بتتسجل في عدّاد الآيات، ومن غير ما تتعدّ مرتين.
        void ayahPageDone(q.page);
        if (q.page >= 604) void ayahKhatma();
        topRef.current?.scrollIntoView({ block: 'start' });
    };
    const juz = data ? Math.max(1, data.j.filter((s) => s <= q.page).length) : Math.max(1, Math.ceil(q.page / 20.1));
    const pageAyahs = data?.p[q.page - 1] ?? [];
    // تلاوة المصحف: تشغيل للسورة والصفحة والآية بيمشوا مع القارئ (مشاري راشد العفاسي).
    const [rec, setRec] = useState('');
    const [off, setOff] = useState({ have: 0, total: 0 });
    const [dl, setDl] = useState({ run: false, have: 0, total: 0, surah: 0 });
    // التنزيل على بيانات الموبايل مقفول افتراضيًا: بنستنى واي فاي لحد ما عماد يختار بنفسه.
    const [dlBlocked, setDlBlocked] = useState(false);
    const dlCancel = useRef(false);
    const dlRun = useRef(false);
    const recRef = useRef<{ p: number; i: number } | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const stopRec = () => {
        recRef.current = null;
        setRec('');
        const a = audioRef.current;
        if (a) { try { a.pause(); a.removeAttribute('src'); } catch { /* ignore */ } }
    };
    const playAt = (pg: number, i: number): void => {
        if (!data) return;
        const list = data.p[pg - 1] ?? [];
        if (i < 0 || i >= list.length) { if (pg >= 604) { stopRec(); return; } playAt(pg + 1, 0); return; }
        const [s, n] = list[i];
        recRef.current = { p: pg, i };
        setRec(`${s}:${n}`);
        set({ page: pg });
        const a = audioRef.current ?? new Audio();
        audioRef.current = a;
        a.onended = () => { const r = recRef.current; if (r) playAt(r.p, r.i + 1); };
        a.onerror = () => { const r = recRef.current; if (r) playAt(r.p, r.i + 1); };
        // الملف بيتحفظ أول مرة، فالمرة الجاية بتشتغل من غير نت.
        void ayahSrc(s, n).then((src) => {
            if (recRef.current?.p !== pg || recRef.current?.i !== i) return;
            a.src = src;
            void a.play().catch(() => undefined);
            window.setTimeout(() => { void pageOffline(data.p[pg - 1] ?? []).then(setOff); }, 900);
        });
    };
    useEffect(() => { if (!rec) return; const el = document.querySelector('.ib-ayah.is-rec'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [rec]);
    useEffect(() => { if (!open || !data) return; void pageOffline(data.p[q.page - 1] ?? []).then(setOff); }, [open, data, q.page, rec]);
    // السورة اللي الصفحة دي فيها، وكل آياتها، عشان ننزّلها مرة واحدة.
    const surahNo = pageAyahs.length ? pageAyahs[0][0] : 0;
    const surahList = useMemo(() => {
        if (!data || !surahNo) return [] as [number, number][];
        const out: [number, number][] = [];
        for (const pg of data.p) for (const a of pg) if (a[0] === surahNo) out.push([a[0], a[1]]);
        return out;
    }, [data, surahNo]);
    useEffect(() => {
        if (!SURAH_DL || !open || !surahList.length || dlRun.current) return;
        let live = true;
        void countCached(surahList).then((have) => { if (live && !dlRun.current) setDl({ run: false, have, total: surahList.length, surah: surahNo }); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, surahList]);
    const downloadSurah = async (force = false) => {
        if (dlRun.current) { dlCancel.current = true; dlRun.current = false; setDl((d) => ({ ...d, run: false })); return; }
        if (!surahList.length) return;
        const g = await netAllows(force);
        if (!g.ok) { setDlBlocked(g.net === 'mobile'); setDl((d) => ({ ...d, run: false })); return; }
        setDlBlocked(false);
        dlCancel.current = false; dlRun.current = true;
        setDl({ run: true, have: 0, total: surahList.length, surah: surahNo });
        const r = await cacheList(surahList, (have, total) => setDl({ run: true, have, total, surah: surahNo }), () => dlCancel.current);
        dlRun.current = false;
        setDl({ run: false, have: r.have, total: r.total, surah: surahNo });
        if (data) void pageOffline(data.p[q.page - 1] ?? []).then(setOff);
    };
    useEffect(() => { if (!open) stopRec(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
    useEffect(() => () => stopRec(), []); // eslint-disable-line react-hooks/exhaustive-deps
    return <Group label={L('القرآن', 'Koran', 'Quran')} heading>
        <div className="ib-q-card">
            <div className="ib-q-big">{L('وصلت لصفحة', 'Du bist auf Seite', 'You are on page')} <bdi>{num(q.page)}</bdi> <span className="ib-q-of"><bdi dir="ltr">/ {num(604)}</bdi></span></div>
            <div className="ib-bar"><i style={{ width: `${(q.page / 604) * 100}%` }} /></div>
            <div className="ib-q-meta">{L(`الجزء ${num(juz)} · النهاردة ${num(todayN)} من ${num(q.target)} صفحات · أيام متتالية ${num(streakOf(q.log))}${q.khatmas ? ` · ختمات ${num(q.khatmas)}` : ''}${ay.day > 0 ? ` · آيات ${num(ay.day)}` : ''}`, `Dschuz ${juz} · heute ${todayN} von ${q.target} Seiten · Serie ${streakOf(q.log)} Tage${q.khatmas ? ` · Khatmas ${q.khatmas}` : ''}`)}</div>
            <div className="ib-row"><button type="button" className="em-ghost ib-main" onClick={() => setOpen((o) => !o)}>{open ? L('اقفل المصحف', 'Mushaf schließen') : L('افتح المصحف', 'Mushaf öffnen')}</button></div>
        </div>
        {open ? <>
            <div ref={topRef} />
            {err ? <Caption>{L('تعذّر تحميل النص. اقفل وافتح.', 'Text konnte nicht geladen werden.')}</Caption> : null}
            {!data && !err ? <Caption>{L('بيتحمّل…', 'Lädt…')}</Caption> : null}
            {data ? <>
                <div className="ib-q-tools">
                    <select className="em-input" aria-label={L('سورة', 'Sure')} value="" onChange={(e) => { if (e.target.value) goPage(Number(e.target.value)); }}>
                        <option value="">{L('اذهب إلى سورة…', 'Zur Sure…')}</option>
                        {data.sn.map((n, i) => <option key={i} value={starts[i] ?? 1}>{`${num(i + 1)}. ${n}`}</option>)}
                    </select>
                    <select className="em-input" aria-label={L('جزء', 'Dschuz')} value="" onChange={(e) => { if (e.target.value) goPage(Number(e.target.value)); }}>
                        <option value="">{L('جزء…', 'Dschuz…')}</option>
                        {data.j.map((p, i) => <option key={i} value={p}>{L(`الجزء ${num(i + 1)}`, `Dschuz ${i + 1}`)}</option>)}
                    </select>
                    <input className="em-input ib-pg" type="number" inputMode="numeric" min={1} max={604} value={q.page} onChange={(e) => { const v = Number(e.target.value); if (v >= 1 && v <= 604) goPage(v); }} aria-label={L('رقم الصفحة', 'Seitenzahl')} />
                </div>
                <div className="ib-row ib-rec-row">
                    <button type="button" className={'em-ghost ib-rec' + (rec ? ' is-on' : '')} onClick={() => { if (rec) { stopRec(); return; } playAt(q.page, 0); }}>{rec ? L('وقف التلاوة', 'Rezitation stoppen', 'Stop recitation') : L('شغّل التلاوة', 'Rezitation', 'Play recitation')}</button>
                </div>
                {off.total ? <div className="ib-note ib-q-off">
                    {dl.run
                        ? L(`بنزّل ${num(dl.have)} من ${num(dl.total)}`, `Lädt ${num(dl.have)} von ${num(dl.total)}`, `Downloading ${num(dl.have)} of ${num(dl.total)}`)
                        : dl.total > 0 && dl.have >= dl.total
                            ? L('السورة متاحة أوفلاين', 'Sure offline verfügbar', 'Surah available offline')
                            : off.have >= off.total
                                ? L('التلاوة متاحة أوفلاين', 'Rezitation offline verfügbar', 'Recitation available offline')
                                : L(`أوفلاين ${num(off.have)} من ${num(off.total)} آية`, `Offline ${num(off.have)} von ${num(off.total)}`, `Offline ${num(off.have)} of ${num(off.total)}`)}
                    {SURAH_DL ? (dl.run
                        ? <button type="button" className="em-ghost" onClick={() => void downloadSurah()}>{L('وقف التنزيل', 'Download stoppen', 'Stop download')}</button>
                        : dl.total > 0 && dl.have < dl.total
                            ? <button type="button" className="em-ghost" onClick={() => void downloadSurah()}>{dl.have > 0 ? L(`كمّل تنزيل السورة`, 'Sure weiterladen', 'Continue downloading') : L('نزّل السورة', 'Sure laden', 'Download the surah')}</button>
                            : null) : null}
                    {dlBlocked ? <span className="ib-note">{L('مستني واي فاي', 'Wartet auf WLAN', 'Waiting for Wi-Fi')}</span> : null}
                    {dlBlocked ? <button type="button" className="em-ghost" onClick={() => void downloadSurah(true)}>{L('نزّل على الباقة', 'Über Mobilfunk laden', 'Download on mobile data')}</button> : null}
                    {dl.total > 0 && dl.have > 0 ? <button type="button" className="em-ghost" onClick={() => { void deleteList(surahList).then(() => { setDl({ run: false, have: 0, total: dl.total, surah: dl.surah }); if (data) void pageOffline(data.p[q.page - 1] ?? []).then(setOff); }); }}>{L('امسح السورة', 'Sure löschen', 'Delete the surah')}</button> : null}
                    {off.have > 0 || dl.have > 0 ? <button type="button" className="em-ghost" onClick={() => { void clearQuranAudio().then(() => { setOff({ have: 0, total: off.total }); setDl({ run: false, have: 0, total: dl.total, surah: dl.surah }); }); }}>{L('امسح المحفوظ', 'Gespeichertes löschen', 'Clear saved audio')}</button> : null}
                </div> : null}
                <div className="ib-q-page" dir="rtl" lang="ar" style={{ fontSize: q.size }}>
                    {(() => {
                        const groups: { s: number; items: [number, number, string][] }[] = [];
                        pageAyahs.forEach(([s, n, t]) => {
                            const g = groups[groups.length - 1];
                            if (g && g.s === s) g.items.push([s, n, t]); else groups.push({ s, items: [[s, n, t]] });
                        });
                        return groups.map((g) => <div className="ib-sura-block" key={`b${g.s}`}>
                            {g.items[0][1] === 1 ? <div className="ib-surah">{data.sn[g.s - 1]}</div> : null}
                            {g.items[0][1] === 1 && g.s !== 1 && g.s !== 9 ? <div className="ib-basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div> : null}
                            <div className="ib-sura-text">
                                {g.items.map(([s, n, t]) => <span key={`${s}:${n}`} className={'ib-ayah' + (rec === `${s}:${n}` ? ' is-rec' : '')}>{n === 1 && s !== 1 && s !== 9 ? stripBasmala(t) : t} <span className="ib-no">﴿{digits2ar(n)}﴾</span> </span>)}
                            </div>
                        </div>);
                    })()}
                </div>
                <div className="ib-row ib-pager">
                    <button type="button" className="em-ghost" onClick={() => goPage(q.page + 1)} disabled={q.page >= 604}>{L('التالية', 'Weiter')}</button>
                    <button type="button" className="em-ghost ib-main" onClick={markRead}>{L('✓ قرأت الصفحة', '✓ Seite gelesen')}</button>
                    <button type="button" className="em-ghost" onClick={() => goPage(q.page - 1)} disabled={q.page <= 1}>{L('السابقة', 'Zurück')}</button>
                </div>
                <div className="ib-row">
                    <span className="ib-lbl">{L('حجم الخط', 'Schriftgröße')}</span>
                    <button type="button" className="em-ghost" onClick={() => set({ size: Math.max(16, q.size - 2) })}>A−</button>
                    <button type="button" className="em-ghost" onClick={() => set({ size: Math.min(44, q.size + 2) })}>A+</button>
                </div>
            </> : null}
        </> : null}
        <div className="ib-row">
            <span className="ib-lbl">{L('وردي اليومي (صفحات)', 'Tagesziel (Seiten)')}</span>
            <button type="button" className="em-ghost" onClick={() => set({ target: Math.max(1, q.target - 1) })}>−</button>
            <b className="ib-val">{num(q.target)}</b>
            <button type="button" className="em-ghost" onClick={() => set({ target: Math.min(60, q.target + 1) })}>+</button>
        </div>
    </Group>;
}
const AR_DIAC = /[\u0610-\u061A\u064B-\u065F\u0670\u0671\u06D6-\u06ED\u0640]/g;
const stripBasmala = (t: string): string => {
    const w = t.trim().split(/\s+/);
    const head = w.slice(0, 2).join(' ').replace(AR_DIAC, '').trim();
    return head.startsWith('بسم') ? w.slice(4).join(' ') : t;
};
const AR_DIG = '٠١٢٣٤٥٦٧٨٩';
const digits2ar = (n: number): string => String(n).replace(/\d/g, (d) => AR_DIG[Number(d)]);

// ---------- التسبيح ----------
const ZIKR = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'أَسْتَغْفِرُ اللَّهَ', 'لَا إِلَٰهَ إِلَّا اللَّهُ', 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ'];
type TasbihState = { z: number; c: number; target: number; day: string; today: number; rounds: number };
function TasbihSection() {
    const [ts, setTs] = useLocalState<TasbihState>('er4.tasbih.v1', { z: 0, c: 0, target: 33, day: '', today: 0, rounds: 0 });
    const day = cairoDateKey(Date.now());
    const s: TasbihState = ts.day === day ? ts : { ...ts, day, today: 0, rounds: 0 };
    const tap = () => {
        try { navigator.vibrate?.(s.target > 0 && s.c + 1 >= s.target ? [60, 40, 60] : 10); } catch { /* no haptics */ }
        setTs((p) => {
            const b: TasbihState = p.day === day ? p : { ...p, day, today: 0, rounds: 0 };
            const c = b.c + 1, hit = b.target > 0 && c >= b.target;
            return { ...b, c: hit ? 0 : c, today: b.today + 1, rounds: b.rounds + (hit ? 1 : 0) };
        });
    };
    const custom = () => { const v = Number(window.prompt(L('الهدف (عدد)', 'Ziel (Anzahl)'), String(s.target)) ?? ''); if (v >= 1 && v <= 10000) setTs({ ...s, target: Math.floor(v), c: 0 }); };
    return <Group label={L('عدّاد التسبيح', 'Tasbih-Zähler', 'Tasbih counter')} heading>
        <div className="ib-zikr-pick">{ZIKR.map((z, i) => <button key={i} type="button" className={'ib-chip' + (s.z === i ? ' is-on' : '')} onClick={() => setTs({ ...s, z: i, c: 0 })} dir="rtl" lang="ar">{z}</button>)}</div>
        <button type="button" className="ib-tasbih" onClick={tap} aria-label={L('سبّح', 'Zählen')}>
            <span className="ib-tasbih-z" dir="rtl" lang="ar">{ZIKR[s.z]}</span>
            <span className="ib-tasbih-n">{num(s.c)}</span>
            <span className="ib-tasbih-t"><bdi dir="ltr">/ {num(s.target)}</bdi></span>
        </button>
        <div className="ib-row ib-targets">
            {[33, 100, 1000].map((v) => <button key={v} type="button" className={'em-ghost' + (s.target === v ? ' ib-on' : '')} onClick={() => setTs({ ...s, target: v, c: 0 })}>{num(v)}</button>)}
            <button type="button" className="em-ghost" onClick={custom}>{L('هدف تاني', 'Eigenes Ziel')}</button>
        </div>
        <Caption>{L(`النهاردة ${num(s.today)} تسبيحة · دورات ${num(s.rounds)}`, `Heute ${s.today} · Runden ${s.rounds}`)}</Caption>
        <button type="button" className="em-ghost" onClick={() => { if (s.c === 0 || window.confirm(L('تصفّر العدّاد؟', 'Zähler zurücksetzen?'))) setTs({ ...s, c: 0 }); }}>{L('تصفير العدّاد', 'Zähler zurücksetzen')}</button>
    </Group>;
}

// ---------- الأدعية ----------
/** كارت الذكر والدعاء: صلاة على النبي ودعاء الوالدين بس، نص من غير صوت. بيتغير كل ٥ دقايق، ولمسة تنقله للي بعده. */
function DhikrCard() {
    const [now, setNow] = useState(() => Date.now());
    const [skip, setSkip] = useState(0);
    const [play, setPlay] = useState(false);
    useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 20000); return () => window.clearInterval(t); }, []);
    useEffect(() => { const off = onAdhkarAudioEnded(() => setPlay(false)); return () => { off(); void stopAdhkarAudio(); }; }, []);
    const d = duaAt(now + skip * 300000);
    // الكارت بيتقرأ لوحده لما الذكر يتغيّر (كل ٥ دقايق)، ووضع الهدوء بيمنع الصوت.
    const autoFor = useRef<string>(d.v ?? '');
    useEffect(() => {
        const v = d.v;
        if (!v || autoFor.current === v) return;
        autoFor.current = v;
        let alive = true;
        void quietStatus().then((q) => {
            if (!alive || q.on) return;
            setPlay(true);
            void playAdhkarAudio([v]);
        }).catch(() => undefined);
        return () => { alive = false; };
    }, [d.v]);
    const hear = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (play) { void stopAdhkarAudio(); setPlay(false); return; }
        if (!d.v) return;
        setPlay(true);
        void playAdhkarAudio([d.v]);
    };
    return <div className="ib-dh" dir="rtl" lang="ar" role="button" tabIndex={0}
        onClick={() => setSkip((n) => n + 1)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSkip((n) => n + 1); } }}>
        <div className="ib-dh-main">{d.t}</div>
        {d.v ? <button type="button" className={'ib-dh-play' + (play ? ' is-on' : '')} onClick={hear} aria-label={L('اسمع الذكر', 'Anhören', 'Listen')}><Ic n={play ? 'stop' : 'play'} s={16} w={2} /></button> : null}
    </div>;
}
/** الصلاة على النبي كل ١٠ دقايق بصوت: صف واحد في الأدعية، والمنبه نفسه في الموبايل. */
function SalawatRow() {
    const [on, setOn] = useLocalState<boolean>('er4.sal.on', true);
    const [min, setMin] = useLocalState<number>('er4.sal.min', 10);
    const [heard, setHeard] = useState(false);
    useEffect(() => { void syncSalawat(on, min); }, [on, min]);
    const hear = () => { setHeard(true); void salawatTest().finally(() => window.setTimeout(() => setHeard(false), 5000)); };
    return <div className="em-setrow">
        <span className="em-setrow-label">{L(`الصلاة على النبي كل ${min === 5 ? '٥' : min === 15 ? '١٥' : '١٠'} دقايق`, `Salawat alle ${min} Minuten`, `Salawat every ${min} minutes`)}</span>
        <span className="em-setrow-side">
            <button type="button" className={'ib-adh-tool' + (heard ? ' is-on' : '')} onClick={hear} aria-label={L('اسمع الصلاة على النبي', 'Salawat hören', 'Hear the salawat')}><Ic n="play" s={16} w={2} /></button>
            <button type="button" className={'em-statebtn' + (on ? ' is-on' : '')} role="switch" aria-checked={on} onClick={() => setOn(!on)}>
                <span className="em-statebtn-dot" aria-hidden="true" />
                <span>{on ? L('شغال', 'An', 'On') : L('مقفول', 'Aus', 'Off')}</span>
            </button>
        </span>
        <div className="em-seg" role="group" aria-label={L('كل قد إيه', 'Wie oft', 'How often')}>
            {[5, 10, 15].map((m) => <button key={m} type="button" className={'em-seg-btn' + (min === m ? ' is-on' : '')} onClick={() => setMin(m)}>{m === 5 ? '٥' : m === 10 ? '١٠' : '١٥'}{L(' د', ' Min', ' min')}</button>)}
        </div>
    </div>;
}
/** الأدعية: اللي ليه تسجيل بياخد زرار تشغيل، واللي مالوش بيفضل نص بس من غير زرار فاضي. */
function DuaList() {
    const [at, setAt] = useState(-1);
    useEffect(() => { const off = onAdhkarAudioEnded(() => setAt(-1)); return () => { off(); void stopAdhkarAudio(); }; }, []);
    const hear = (i: number, v: string) => {
        if (at === i) { void stopAdhkarAudio(); setAt(-1); return; }
        void stopAdhkarAudio();
        setAt(i);
        void playAdhkarAudio([v]);
    };
    return <div className="ib-duas">{DUAS.map((d, i) => <div key={i} className="ib-dua" dir="rtl" lang="ar">
        {d.t}
        <div className="ib-dua-src">{d.s}</div>
        {d.v ? <button type="button" className={'ib-dua-play' + (at === i ? ' is-on' : '')} onClick={() => hear(i, d.v as string)} aria-label={L('اسمع الدعاء', 'Anhören', 'Listen')}><Ic n={at === i ? 'stop' : 'play'} s={16} w={2} /></button> : null}
    </div>)}</div>;
}
function DuaSection({ onBack }: { onBack: () => void }) {
    return <>
        <button type="button" className="em-ghost ib-hisn-back" onClick={onBack}>‹ {L('كل الأبواب', 'Alle Kapitel', 'All chapters')}</button>
        <DhikrCard />
        {!GUEST ? <AdhkarCardState /> : null}
        <DuaList />
    </>;
}

/** Mounted once at app level: re-schedules the adhan alerts on every app open. */
export function AdhanSync() {
    useRaceSync();
    // الكارت بتاع الدعاء كل ٥ دقايق بيتحدّث من هنا (النص جاي من التطبيق للمنبه)، من غير ما نلمس الإعداد.
    useEffect(() => {
        if (!isNative) return;
        // نافذة الذكر: الصباح من الفجر للعصر، والمساء من العصر للفجر — بندفعه للموبايل مع كل تحديث.
        const go = () => {
            try {
                if (localStorage.getItem('er4.dua.on') !== 'true') return;
                const d = cairoYMD(Date.now()), pt = prayerTimes(d.y, d.m, d.d);
                const mins = (ms: number) => { const c = new Date(ms); return c.getHours() * 60 + c.getMinutes(); };
                // الآيات بتتجاب من المصحف الأول عشان الدورة تبقى كاملة (ذكر · دعاء · تسبيح · حمد · آية).
                void setDuaSlot(rotMinutes()).catch(() => undefined);
                void duaWindow(winFrom(), winTo()).catch(() => undefined);
                void ensureAyat().then(() => syncDua(true, { fajr: mins(pt.fajr), asr: mins(pt.asr) })).catch(() => undefined);
            } catch { /* ignore */ }
        };
        const t0 = window.setTimeout(go, 6000); const t = window.setInterval(go, 6 * 3600000);
        // كارت الأذكار العايم: الفجر للصباح والعصر للمساء، مع تأخير اختياري من الإعدادات.
        const goAdh = () => {
            try {
                const d = cairoYMD(Date.now()), pt = prayerTimes(d.y, d.m, d.d);
                const rawOn = localStorage.getItem('er4.adhkar.popup');
                const on = rawOn === null ? true : String(rawOn).replace(/"/g, '') !== 'false';
                const rawD = localStorage.getItem('er4.adhkar.delay'); const delay = Number(String(rawD ?? '0').replace(/"/g, '')) || 0;
                void syncAdhOverlay(on, pt.fajr + delay * 60000, pt.asr + delay * 60000);
            } catch { /* ignore */ }
        };
        const a0 = window.setTimeout(goAdh, 7000); const a1 = window.setInterval(goAdh, 6 * 3600000);
        // الصلاة على النبي كل ١٠ دقايق: المنبه في الموبايل، وبنأكده مع كل فتحة.
        const goSal = () => {
            try {
                const raw = localStorage.getItem('er4.sal.on');
                const on = raw === null ? true : String(raw).replace(/"/g, '') !== 'false';
                void syncSalawat(on);
            } catch { /* ignore */ }
        };
        const s0 = window.setTimeout(goSal, 8000); const s1 = window.setInterval(goSal, 6 * 3600000);
        const cleanupAdh = () => { window.clearTimeout(a0); window.clearInterval(a1); window.clearTimeout(s0); window.clearInterval(s1); };
        return () => { window.clearTimeout(t0); window.clearInterval(t); cleanupAdh(); };
    }, []);
    const [on] = useLocalState<boolean>('er4.adhan.on', false);
    useEffect(() => { if (!on) return; const t0 = window.setTimeout(() => void syncAdhan(true), 4000); const t = window.setInterval(() => void syncAdhan(true), 6 * 3600000); return () => { window.clearTimeout(t0); window.clearInterval(t); }; }, [on]);
    return null;
}

// ---------- القبلة ----------
// اتجاه الكعبة من القاهرة (نفس نقطة مواقيت الصلاة). البوصلة بتشتغل من حساس الجهاز لو موجود.
const KAABA = { lat: 21.4225, lng: 39.8262 };
const qiblaFrom = (lat: number, lng: number): number => {
    const r = Math.PI / 180, dl = (KAABA.lng - lng) * r;
    const y = Math.sin(dl), x = Math.cos(lat * r) * Math.tan(KAABA.lat * r) - Math.sin(lat * r) * Math.cos(dl);
    return (Math.atan2(y, x) / r + 360) % 360;
};
function QiblaSection() {
    const q = qiblaFrom(LAT, LNG);
    const [heading, setHeading] = useState<number | null>(null);
    useEffect(() => {
        let got = false;
        const on = (e: Event) => {
            const ev = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
            let h: number | null = null;
            if (typeof ev.webkitCompassHeading === 'number') h = ev.webkitCompassHeading;
            else if (e.type === 'deviceorientationabsolute' && ev.alpha !== null) h = (360 - ev.alpha) % 360;
            if (h !== null) { got = true; setHeading(h); }
        };
        window.addEventListener('deviceorientationabsolute', on, true);
        window.addEventListener('deviceorientation', on, true);
        const t = window.setTimeout(() => { if (!got) setHeading(null); }, 1500);
        return () => { window.removeEventListener('deviceorientationabsolute', on, true); window.removeEventListener('deviceorientation', on, true); window.clearTimeout(t); };
    }, []);
    const rot = heading === null ? 0 : (q - heading + 360) % 360;
    const diff = heading === null ? 180 : Math.min(rot, 360 - rot);
    const aligned = diff <= 5;
    return <Group label={L('القبلة', 'Qibla', 'Qibla')} icon="1f54b" heading>
        <div className="ib-qibla" data-aligned={aligned ? '1' : '0'}>
            <svg viewBox="-110 -110 220 220" width="240" height="240" role="img" aria-label={L('القبلة', 'Qibla', 'Qibla')}>
                <g transform={`rotate(${heading === null ? 0 : -heading})`}>
                    <circle r="100" className="ib-q-ring" />
                    {[0, 90, 180, 270].map((a) => <line key={a} x1="0" y1="-100" x2="0" y2="-88" className="ib-q-tick" transform={`rotate(${a})`} />)}
                    <text y="-70" textAnchor="middle" className="ib-q-n">N</text>
                    <g transform={`rotate(${q})`}>
                        <line x1="0" y1="0" x2="0" y2="-74" className="ib-q-needle" />
                        <polygon points="0,-90 -9,-70 9,-70" className="ib-q-head" />
                    </g>
                </g>
                <circle r="6" className="ib-q-dot" />
            </svg>
            <img className="ib-q-kaaba" src="icons/1f54b.png" alt="" />
        </div>
        <div className="ib-q-deg" dir="ltr">{num(Math.round(q))}°</div>
        {heading === null ? <Caption>{L('مفيش بوصلة في الجهاز', 'Kein Kompass im Gerät', 'No compass sensor')}</Caption> : <Caption>{aligned ? L('ده اتجاه القبلة', 'Das ist die Qibla-Richtung', 'This is the Qibla') : <span dir="ltr">{`${num(Math.round(diff))}°`}</span>}</Caption>}
    </Group>;
}

type Sec = 'track' | 'race' | 'pray' | 'adhkar' | 'quran' | 'tasbih' | 'dua' | 'qibla' | 'set';

// ---------- المتابعة اليومية (صلاة، صيام، أذكار، قرآن، تسبيح) ----------
type TrackDay = { p?: number[]; s?: number; f?: number; a?: number; q?: number; t?: number; k?: number; ay?: number };
type TrackStore = Record<string, TrackDay>;
const TRACK_KEY = 'er4.ibada.track.v1';
const fastKinds = (): string[] => [L('فرض', 'Pflicht', 'Fard'), L('تطوع', 'Freiwillig', 'Voluntary'), L('قضاء', 'Nachholen', 'Qada'), L('كفارة', 'Kaffara', 'Kaffara'), L('نذر', 'Nadhr', 'Nadhr')];
const PRAY5: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const dayScore = (d: TrackDay | undefined): number => {
    if (!d) return 0;
    return (d.p ?? []).filter((x) => x > 0).length + ((d.a ?? 0) & 1 ? 1 : 0) + ((d.a ?? 0) & 2 ? 1 : 0) + (d.q ? 1 : 0) + (d.t ? 1 : 0) + (d.k ? 1 : 0);
};
const isFri = (key: string): boolean => new Date(key + 'T12:00:00Z').getUTCDay() === 5;
const TRACK_MAX = 9;
function TrackSection({ go }: { go: (s: Sec) => void }) {
    const [tr, setTr] = useLocalState<TrackStore>(TRACK_KEY, {});
    const [ad, setAd] = useLocalState<AdhkarState>('er4.adhkar.v1', { date: '', m: {}, e: {} });
    const [qs, setQs] = useLocalState<QState>('er4.quran.v1', Q0);
    const [ay, setAy] = useState({ day: 0, total: 0 });
    const [ts, setTs] = useLocalState<TasbihState>('er4.tasbih.v1', { z: 0, c: 0, target: 33, day: '', today: 0, rounds: 0 });
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);
    // صفحات خلصت من كارت الآية بتتحسب في الورد، وعدد الآيات بيتحدّث.
    useEffect(() => {
        let live = true;
        void mergeAyahPages().then((r) => {
            if (!live) return;
            setAy(r);
            try { const raw = localStorage.getItem('er4.quran.v1'); if (raw) setQs(JSON.parse(raw) as QState); } catch { /* ignore */ }
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const { y, m, d } = cairoYMD(now);
    const key = cairoDateKey(now);
    // يوم مختار: 0 = النهاردة، وسالب = يوم فات (لحد ١٤ يوم) عشان يتسجل فيه اللي فات
    const [dayOff, setDayOff] = useState(0);
    const selMs = now + dayOff * 86400000;
    const selKey = cairoDateKey(selMs);
    const selYMD = cairoYMD(selMs);
    const times = useMemo(() => prayerTimes(selYMD.y, selYMD.m, selYMD.d), [selYMD.y, selYMD.m, selYMD.d]);
    const q: QState = { ...Q0, ...qs };
    const pagesToday = q.log[key] ?? 0;
    const mDone = ad.date === key && MORNING.every((x, i) => (ad.m[i] ?? 0) >= x.n), eDone = ad.date === key && EVENING.every((x, i) => (ad.e[i] ?? 0) >= x.n);
    const tasToday = ts.day === key ? ts.today : 0, tasDone = ts.day === key && ts.rounds >= 1;
    const cur = tr[key] ?? {};
    const derived = { a: (mDone ? 1 : 0) | (eDone ? 2 : 0), q: pagesToday >= Math.max(1, q.target) ? 1 : 0, t: tasDone ? 1 : 0 };
    // keep today's auto-tracked parts in the store so the month chart has them
    useEffect(() => {
        if ((cur.a ?? 0) === derived.a && (cur.q ?? 0) === derived.q && (cur.t ?? 0) === derived.t) return;
        setTr((p) => ({ ...p, [key]: { ...(p[key] ?? {}), ...derived } }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, derived.a, derived.q, derived.t]);
    const today: TrackDay = { ...cur, ...derived };
    const sel: TrackDay = dayOff === 0 ? today : (tr[selKey] ?? {});
    const aBits = dayOff === 0 ? derived.a : (sel.a ?? 0);
    const qBit = dayOff === 0 ? derived.q : (sel.q ?? 0);
    const tBit = dayOff === 0 ? derived.t : (sel.t ?? 0);
    const pr = sel.p ?? [0, 0, 0, 0, 0];
    const patch = (fn: (d: TrackDay) => TrackDay) => setTr((p) => {
        const out: TrackStore = { ...p, [selKey]: fn({ ...(p[selKey] ?? {}) }) };
        const keep = Object.keys(out).sort().slice(-120); const trimmed: TrackStore = {}; keep.forEach((k) => { trimmed[k] = out[k]; }); return trimmed;
    });
    const cyc = (i: number) => patch((dd) => { const a = [...(dd.p ?? [0, 0, 0, 0, 0])]; a[i] = ((a[i] ?? 0) + 1) % 3; return { ...dd, p: a }; });
    const sun = (i: number) => patch((dd) => ({ ...dd, s: (dd.s ?? 0) ^ (1 << i) }));
    const fast = (k: number) => patch((dd) => ({ ...dd, f: dd.f === k ? 0 : k }));
    // الدايرة: بتكتب في نفس العدّاد اللي البند بيتحسب بيه (الأذكار ٢٧/٢٧، صفحات القرآن، التسبيح) فالإحصائيات والنقاط بتتحدّث معاها.
    const markAdh = (which: 'm' | 'e', on: boolean) => setAd((p) => {
        const b: AdhkarState = p.date === key ? p : { date: key, m: {}, e: {} };
        const full: Record<number, number> = {};
        if (on) (which === 'm' ? MORNING : EVENING).forEach((it, i) => { full[i] = it.n; });
        return which === 'm' ? { ...b, m: full } : { ...b, e: full };
    });
    const markQuran = (on: boolean) => setQs((p) => {
        const qq: QState = { ...Q0, ...p };
        return { ...qq, log: { ...qq.log, [key]: on ? Math.max(qq.log[key] ?? 0, Math.max(1, qq.target)) : 0 } };
    });
    const markTasbih = (on: boolean) => setTs((p) => {
        const b: TasbihState = p.day === key ? p : { ...p, day: key, today: 0, rounds: 0 };
        return on ? { ...b, c: 0, today: Math.max(b.today, Math.max(1, b.target)), rounds: Math.max(b.rounds, 1) } : { ...b, c: 0, today: 0, rounds: 0 };
    });
    const markAyat = () => patch((dd) => ({ ...dd, ay: dd.ay ? 0 : 1 }));
    const ayDone = ay.day > 0 || (cur.ay ?? 0) === 1;
    const score = dayScore(sel);
    const counted = useCountUp(score);
    const fri = isFri(selKey), dayMax = TRACK_MAX + (fri ? 1 : 0);
    const missing: string[] = [];
    PRAY5.forEach((k, i) => { if (!(pr[i] > 0)) missing.push(prayerName(k)); });
    if (!(aBits & 1)) missing.push(L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar'));
    if (!(aBits & 2)) missing.push(L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar'));
    if (!qBit) missing.push(L('القرآن', 'Koran', 'Quran'));
    if (!tBit) missing.push(L('التسبيح', 'Tasbih', 'Tasbih'));
    if (fri && !sel.k) missing.push(L('سورة الكهف', 'Sure Al-Kahf', 'Al-Kahf'));
    const R = 26, C = 2 * Math.PI * R;
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days = Array.from({ length: dim }, (_, i) => { const k = `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`; return { k, n: i + 1, sc: k === key ? dayScore(today) : dayScore(tr[k]), f: (tr[k]?.f ?? 0) > 0 && k !== key ? 1 : k === key && (today.f ?? 0) > 0 ? 1 : 0 }; });
    const monthTotal = days.reduce((a, x) => a + x.sc, 0), monthFast = days.filter((x) => x.f).length;
    const shareText = (() => {
        const mark = (v: number) => (v === 1 ? '✅' : v === 2 ? '⏰' : '▫️');
        const ymdTxt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(now));
        const lines = [`🌙 ${L('متابعتي', 'Mein Tag', 'My day')} — ${ymdTxt}`, ''];
        PRAY5.forEach((k, i) => lines.push(`${mark(pr[i] ?? 0)} ${prayerName(k)}${(today.s ?? 0) & (1 << i) ? ` (${L('سنة', 'Sunna', 'Sunnah')} ✓)` : ''}`));
        lines.push('');
        lines.push(`${mDone ? '✅' : '▫️'} ${L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar')}`);
        lines.push(`${eDone ? '✅' : '▫️'} ${L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar')}`);
        lines.push(`${derived.q ? '✅' : '▫️'} ${L('القرآن', 'Koran', 'Quran')}: ${pagesToday} / ${q.target}`);
        if (ay.day > 0) lines.push(`📖 ${L('آيات النهاردة', 'Verse heute', 'Ayahs today')}: ${ay.day} · ${L('الكل', 'gesamt', 'all')} ${ay.total}`);
        lines.push(`${derived.t ? '✅' : '▫️'} ${L('التسبيح', 'Tasbih', 'Tasbih')}: ${tasToday}`);
        if (today.f) lines.push(`🌿 ${L('صيام', 'Fasten', 'Fasting')}: ${fastKinds()[today.f - 1] ?? ''}`);
        lines.push('', `${score} / ${TRACK_MAX}`);
        return lines.join('\n');
    })();
    const tgl = (ok: boolean, label: string, onTap: () => void) => (
        <button type="button" className={'ib-tr-row' + (ok ? ' is-done' : '')} onClick={onTap}>
            <span className="ib-tr-chk">{ok ? '✓' : ''}</span><span className="ib-tr-l">{label}</span><bdi className="ib-tr-v">{ok ? '✓' : ''}</bdi>
        </button>);
    // الدايرة جنب كل بند بتعلّم البند كله خلص (أو بتشيل العلامة) من غير ما تفتحه، وباقي السطر بيفتح البند.
    const row = (ok: boolean, label: string, val: string, to: Sec, onChk: () => void) => (
        <div key={to + label} className={'ib-tr-row' + (ok ? ' is-done' : '')}>
            <button type="button" className="ib-tr-chk" role="checkbox" aria-checked={ok} aria-label={label} onClick={onChk}>{ok ? '✓' : ''}</button>
            <button type="button" className="ib-tr-go" onClick={() => go(to)}>
                <span className="ib-tr-l">{label}</span><bdi className="ib-tr-v">{val}</bdi>
            </button>
        </div>);
    return <>
        <Group label={dayOff === 0 ? L('متابعتي النهاردة', 'Heute', 'Today') : L('متابعتي', 'Verlauf', 'Tracker')} heading>
            <div className="ib-tr-days" role="tablist">
                {Array.from({ length: 15 }, (_, i) => -i).map((off) => {
                    const ms = now + off * 86400000;
                    const lbl = off === 0 ? L('النهاردة', 'Heute', 'Today') : off === -1 ? L('امبارح', 'Gestern', 'Yesterday')
                        : new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : getLang() === 'de' ? 'de-DE' : 'en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(ms));
                    return <button key={off} type="button" role="tab" aria-selected={dayOff === off} className={'ib-chip' + (dayOff === off ? ' is-on' : '')} onClick={() => setDayOff(off)}>{lbl}</button>;
                })}
            </div>
            <div className="ib-tr-top">
                <svg viewBox="0 0 64 64" width="84" height="84" aria-hidden="true">
                    <circle cx="32" cy="32" r={R} className="ib-tr-bg" /><circle cx="32" cy="32" r={R} className="ib-tr-fg" strokeDasharray={`${(C * score) / dayMax} ${C}`} transform="rotate(-90 32 32)" />
                    <text x="32" y="38" textAnchor="middle" className="ib-tr-num">{num(counted)}</text>
                </svg>
                <div className="ib-tr-miss">{missing.length ? missing.map((x) => <span key={x} className="ib-tr-pill">{x}</span>) : <span className="ib-tr-pill is-ok">✓</span>}</div>
            </div>
            <a className="em-ghost em-wa" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">{L('ابعت متابعتي واتساب', 'Per WhatsApp senden', 'Send to WhatsApp')}</a>
        </Group>
        <Group label={L('الصلاة', 'Gebet', 'Prayer')}>
            {PRAY5.map((k, i) => {
                const st = pr[i] ?? 0;
                return <div key={k} className="ib-tr-prow">
                    <button type="button" className={'ib-tr-sun' + ((sel.s ?? 0) & (1 << i) ? ' is-on' : '')} aria-label={L('سنة', 'Sunna', 'Sunnah')} onClick={() => sun(i)}>{L('سنة', 'Sunna', 'Sunnah')}</button>
                    <bdi className="ib-tr-t">{fmtClock(times[k])}</bdi>
                    <span className="ib-tr-pn">{prayerName(k)}</span>
                    <button type="button" className={'ib-tr-p st' + st} aria-label={prayerName(k)} onClick={() => cyc(i)}>{st === 1 ? '✓' : st === 2 ? L('متأخر', 'spät', 'late') : ''}</button>
                </div>;
            })}
        </Group>
        {fri ? <Group label={L('يوم الجمعة', 'Freitag', 'Friday')}>
            {tgl(!!sel.k, L('سورة الكهف', 'Sure Al-Kahf', 'Al-Kahf'), () => patch((dd) => ({ ...dd, k: dd.k ? 0 : 1 })))}
        </Group> : null}
        <Group label={L('الصيام', 'Fasten', 'Fasting')}>
            <div className="ib-tr-fast">{fastKinds().map((x, i) => <button key={x} type="button" className={'ib-chip' + (today.f === i + 1 ? ' is-on' : '')} onClick={() => fast(i + 1)}>{x}</button>)}</div>
        </Group>
        <Group label={L('الأذكار والقرآن والتسبيح', 'Adhkar, Koran, Tasbih', 'Adhkar, Quran, Tasbih')}>
            {dayOff === 0 ? null : <>
                {tgl(!!(aBits & 1), L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar'), () => patch((dd) => ({ ...dd, a: (dd.a ?? 0) ^ 1 })))}
                {tgl(!!(aBits & 2), L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar'), () => patch((dd) => ({ ...dd, a: (dd.a ?? 0) ^ 2 })))}
                {tgl(!!qBit, L('القرآن', 'Koran', 'Quran'), () => patch((dd) => ({ ...dd, q: dd.q ? 0 : 1 })))}
                {tgl(!!tBit, L('التسبيح', 'Tasbih', 'Tasbih'), () => patch((dd) => ({ ...dd, t: dd.t ? 0 : 1 })))}
            </>}
            {dayOff === 0 ? <>
                {row(mDone, L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar'), `${num(MORNING.filter((x, i) => (ad.date === key ? ad.m[i] ?? 0 : 0) >= x.n).length)} / ${num(MORNING.length)}`, 'adhkar', () => markAdh('m', !mDone))}
            {row(eDone, L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar'), `${num(EVENING.filter((x, i) => (ad.date === key ? ad.e[i] ?? 0 : 0) >= x.n).length)} / ${num(EVENING.length)}`, 'adhkar', () => markAdh('e', !eDone))}
            {row(!!derived.q, L('القرآن', 'Koran', 'Quran'), `${num(pagesToday)} / ${num(q.target)}`, 'quran', () => markQuran(!derived.q))}
            {row(ayDone, L('آيات النهاردة / الكل', 'Verse heute / gesamt', 'Ayahs today / all'), ayDone && ay.day === 0 ? '✓' : `${num(ay.day)} / ${num(ay.total)}`, 'quran', markAyat)}
            {row(!!derived.t, L('التسبيح', 'Tasbih', 'Tasbih'), `${num(tasToday)}`, 'tasbih', () => markTasbih(!derived.t))}</> : null}
        </Group>
        <Group label={L('الشهر', 'Monat', 'Month')}>
            <div className="ib-tr-chart" dir="ltr">
                {days.map((x) => <div key={x.k} className={'ib-tr-col' + (x.k === key ? ' is-today' : '')}>
                    <div className="ib-tr-bar"><i style={{ height: `${Math.min(100, (x.sc / TRACK_MAX) * 100)}%` }} className={x.sc >= TRACK_MAX - 1 ? 'full' : ''} /></div>
                    <b className={x.f ? 'fast' : ''} />
                </div>)}
            </div>
            <div className="ib-tr-sum"><span>{L('صيام', 'Fasten', 'Fasting')} <bdi>{num(monthFast)}</bdi></span><span><bdi>{num(monthTotal)}</bdi> / <bdi>{num(dim * TRACK_MAX)}</bdi></span></div>
        </Group>
    </>;
}

// ---------- سباق العبادة (عماد وبودا): نقاط اليوم بس بتتبعت، وبتتحدّث لوحدها ----------
const RACE_URL = 'https://er4-portal.er4-mgr.workers.dev/api/race/';
const RACE_KEY = 'fb8637f141cd10676f38c1e7276b6786';
const RACE_WHO = GUEST ? 'b' : 'e';
const readJ = <T,>(k: string, d: T): T => { try { const raw = localStorage.getItem(k); return raw ? (JSON.parse(raw) as T) : d; } catch { return d; } };
const dayBefore = (key: string, n: number): string => new Date(new Date(key + 'T12:00:00Z').getTime() - n * 86400000).toISOString().slice(0, 10);
type RaceBase = { ts: number; day: string; score: number };
const BASE_KEY = 'er4.race.base';
/** نقاط آخر ٣٠ يوم من نفس بيانات المتابعة. بعد التصفير: الأيام اللي قبل يوم التصفير بصفر، ونقط يوم التصفير بتتحسب من اللحظة دي. */
export function raceScores(raw = false): Record<string, number> {
    const store = readJ<TrackStore>(TRACK_KEY, {});
    const ad = readJ<AdhkarState>('er4.adhkar.v1', { date: '', m: {}, e: {} });
    const q: QState = { ...Q0, ...readJ<Partial<QState>>('er4.quran.v1', {}) };
    const ts = readJ<TasbihState>('er4.tasbih.v1', { z: 0, c: 0, target: 33, day: '', today: 0, rounds: 0 });
    const base = raw ? null : readJ<RaceBase | null>(BASE_KEY, null);
    const key = cairoDateKey(Date.now());
    const mDone = ad.date === key && MORNING.every((x, i) => (ad.m[i] ?? 0) >= x.n), eDone = ad.date === key && EVENING.every((x, i) => (ad.e[i] ?? 0) >= x.n);
    const derived = { a: (mDone ? 1 : 0) | (eDone ? 2 : 0), q: (q.log[key] ?? 0) >= Math.max(1, q.target) ? 1 : 0, t: ts.day === key && ts.rounds >= 1 ? 1 : 0 };
    const out: Record<string, number> = {};
    for (let i = 0; i < 30; i++) {
        const d = dayBefore(key, i);
        const t: TrackDay | undefined = d === key ? { ...(store[d] ?? {}), ...derived } : store[d];
        let v = Math.min(12, dayScore(t) - (t?.k && !isFri(d) ? 1 : 0));
        if (base) { if (d < base.day) v = 0; else if (d === base.day) v = Math.max(0, v - base.score); }
        out[d] = v;
    }
    return out;
}
// اسم السباق = الاسم اللي كتبه في الإعدادات («اسمك في البرنامج») زي ما هو بالحرف، مش اسم ثابت ومش مختصر.
const raceName = (): string => {
    const n = brandProfile().name.replace(/\s+/g, ' ').trim();
    if (n) return n.slice(0, 24);
    return GUEST ? (PUBLIC_SHARE ? '' : 'بودا') : 'عماد';
};
let racePushed = '';
async function racePush(): Promise<void> {
    if (PUBLIC_SHARE) return;
    const days = raceScores();
    const sig = JSON.stringify(days) + raceName();
    if (sig === racePushed) return;
    const r = await fetch(RACE_URL + 'put', { method: 'POST', headers: { authorization: 'Bearer ' + RACE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ who: RACE_WHO, name: raceName(), days }) });
    if (r.ok) racePushed = sig;
}
/** تصفير السباق للاتنين: بيبدأ من النهاردة، وكل طرف بيصفّر نقطه لما يشوف التصفير. */
async function raceReset(): Promise<void> {
    const key = cairoDateKey(Date.now());
    const r = await fetch(RACE_URL + 'put', { method: 'POST', headers: { authorization: 'Bearer ' + RACE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ who: RACE_WHO, reset: true, day: key }) });
    if (!r.ok) throw new Error('race');
    try { localStorage.setItem(BASE_KEY, JSON.stringify({ ts: Date.now(), day: key, score: raceScores(true)[key] ?? 0 })); } catch { /* ignore */ }
    racePushed = '';
    await racePush();
}
/** لو الطرف التاني صفّر، نصفّر عندنا من يوم التصفير. */
function raceFollowReset(rows: RaceRow[]): void {
    const rr = rows.find((x) => x.who === 'r');
    if (!rr) return;
    const cur = readJ<RaceBase | null>(BASE_KEY, null);
    if (cur && cur.ts >= rr.updated) return;
    try { localStorage.setItem(BASE_KEY, JSON.stringify({ ts: rr.updated, day: rr.day, score: raceScores(true)[rr.day] ?? 0 })); } catch { /* ignore */ }
    racePushed = '';
}
type RaceRow = { who: string; day: string; score: number; name: string | null; updated: number };
async function raceGet(): Promise<RaceRow[]> {
    const r = await fetch(RACE_URL + 'get?since=' + dayBefore(cairoDateKey(Date.now()), 30), { headers: { authorization: 'Bearer ' + RACE_KEY }, cache: 'no-store' });
    if (!r.ok) throw new Error('race');
    return ((await r.json()) as { rows: RaceRow[] }).rows;
}
/** بيشتغل في الخلفية طول ما التطبيق مفتوح: يبعت نقطك لما تتغير. */
export function useRaceSync(): void {
    useEffect(() => {
        const go = () => { if (raceOff()) return; void racePush().catch(() => { /* retry next tick */ }); void boardPush().catch(() => { /* retry next tick */ }); };
        const t0 = window.setTimeout(go, 3000), t = window.setInterval(go, 30000);
        const vis = () => { if (document.visibilityState === 'visible') go(); };
        document.addEventListener('visibilitychange', vis);
        return () => { window.clearTimeout(t0); window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
    }, []);
}
// ---------- لوحة السباق المشتركة: أي حد بينزّل البرنامج وبيكتب اسمه ----------
const BOARD_URL = 'https://er4-race.er4-mgr.workers.dev/';
// إخفاء «سباق العبادة» بالكامل: جاهز في الكود، مقفول لحد ما عماد يقول (زي SURAH_DL).
// RACE_UI = false → القسم مش بيظهر خالص ومفيش أي نقط بتتبعت. كمان المفتاح ده بيخفيه من غير تحديث.
const RACE_UI = true;
const raceOff = (): boolean => {
    if (!RACE_UI) return true;
    try { return localStorage.getItem('er4.race.hide') === '1'; } catch { return false; }
};
const NAME_KEY = 'er4.race2.name', PID_KEY = 'er4.race2.pid', NAMEFIX_KEY = 'er4.race2.namefix';
/** الاسم في السباق بقى نفس اسم البروفايل اللي بيظهر في كارت السباق، مش اسم تاني بيتكتب هنا. */
let boardPrevName = '';
const boardName = (): string => {
    try {
        // على برنامج عماد: الاسم بيتبع البروفايل كل مرة، فلو غيّره في الإعدادات اللوحة بتتغيّر معاه.
        // نسخ الضيوف زي ما هي (بتسأل مرة واحدة وبعدها بتفضل زي ما كتبها).
        const own = !GUEST && !PUBLIC_SHARE;
        const have = localStorage.getItem(NAME_KEY) || '';
        if (!own) return have;
        const want = raceName();
        if (want && have !== want) {
            if (have) boardPrevName = have;
            localStorage.setItem(NAME_KEY, want);
            localStorage.setItem(NAMEFIX_KEY, '1');
            boardSent = '';
        }
        return want || have;
    } catch { return ''; }
};
let pidFallback = '';
/** مفتاح ثابت مربوط بالحساب: لو مسجّل بجوجل، نفس المفتاح بعد أي إعادة تثبيت أو مسح بيانات. */
const accountPid = (): string => {
    try {
        const mail = (getDriveCfg()?.email ?? '').trim().toLowerCase();
        if (!mail) return '';
        let h = 0x811c9dc5;
        for (let i = 0; i < mail.length; i++) { h ^= mail.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
        return 'g-' + h.toString(16).padStart(8, '0');
    } catch { return ''; }
};
const boardPid = (): string => {
    try {
        const fixed = accountPid();
        if (fixed) {
            if (localStorage.getItem(PID_KEY) !== fixed) localStorage.setItem(PID_KEY, fixed);
            return fixed;
        }
        let v = localStorage.getItem(PID_KEY);
        if (!v) { v = (globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + Math.random().toString(36).slice(2, 12))).replace(/[^a-z0-9-]/gi, ''); localStorage.setItem(PID_KEY, v); }
        return v;
    } catch {
        // لو المخزن مش متاح: مفتاح واحد ثابت للجلسة، مش مفتاح جديد مع كل إرسال.
        if (!pidFallback) pidFallback = 'anon-' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 6);
        return pidFallback;
    }
};
/** اللوحة الحقيقية بتتكتب من التطبيق المتسطّب بس (أو من عنوان التطبيق الرسمي)، مش من نسخة معاينة. */
const boardWritable = (): boolean => {
    try {
        if (isNative) return true;
        // من المتصفح: بنكتب بس لو فيه حساب مربوط (المفتاح ثابت وقتها)، عشان كل فتحة متعملش مدخل جديد.
        return location.hostname === 'er4-ota.pages.dev' && !!accountPid();
    } catch { return false; }
};
const ITEM_BITS = 9;
const itemNames = (): string[] => [...PRAY5.map((k) => prayerName(k)), L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar'), L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar'), L('ورد القرآن', 'Koran', 'Quran'), L('التسبيح', 'Tasbih', 'Tasbih')];
/** أنهي بنود اليوم اتعملت (بت لكل بند) من نفس مخزن متابعتي. */
function doneMaskToday(): number {
    const key = cairoDateKey(Date.now());
    const tr = readJ<TrackStore>(TRACK_KEY, {});
    const ad = readJ<AdhkarState>('er4.adhkar.v1', { date: '', m: {}, e: {} });
    const q: QState = { ...Q0, ...readJ<Partial<QState>>('er4.quran.v1', {}) };
    const ts = readJ<TasbihState>('er4.tasbih.v1', { z: 0, c: 0, target: 33, day: '', today: 0, rounds: 0 });
    const pr = (tr[key] ?? {}).p ?? [0, 0, 0, 0, 0];
    let m = 0;
    pr.slice(0, 5).forEach((v, i) => { if (v > 0) m |= 1 << i; });
    if (ad.date === key && MORNING.every((x, i) => (ad.m[i] ?? 0) >= x.n)) m |= 1 << 5;
    if (ad.date === key && EVENING.every((x, i) => (ad.e[i] ?? 0) >= x.n)) m |= 1 << 6;
    if ((q.log[key] ?? 0) >= Math.max(1, q.target)) m |= 1 << 7;
    if (ts.day === key && ts.rounds >= 1) m |= 1 << 8;
    return m;
}
let boardSent = '';
async function boardPush(): Promise<void> {
    if (raceOff()) return;
    const name = boardName();
    if (!name || !boardWritable()) return;
    const all = raceScores(true), key = cairoDateKey(Date.now());
    const days: Record<string, number> = {};
    for (let i = 0; i < 8; i++) { const d = dayBefore(key, i); days[d] = all[d] ?? 0; }
    const mask = doneMaskToday();
    // لو الاسم اتغيّر، بنبعت الاسم القديم معانا عشان اللوحة تنقل صفّه ونقطه بدل ما تفتح صف تاني.
    const body = JSON.stringify({ pid: boardPid(), name, days, mask, ...(boardPrevName ? { prev: boardPrevName } : {}), ...(GUEST ? {} : { owner: true }) });
    if (body === boardSent) return;
    const r = await fetch(BOARD_URL + 'put', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    if (r.ok) { boardSent = body; boardPrevName = ''; } // لو فشل، الحالة بتتحسب تاني من الجهاز وبتتبعت في الدورة الجاية
}
type BoardPlayer = { pid: string; name: string; today: number; week: number; total: number; seen: number; mask?: number };
type BoardResp = { players: BoardPlayer[]; show: boolean; me?: string; isOwner?: boolean };
async function boardGet(): Promise<BoardResp> {
    const r = await fetch(BOARD_URL + 'board?pid=' + encodeURIComponent(boardPid()) + '&name=' + encodeURIComponent(boardName()), { cache: 'no-store' });
    if (!r.ok) throw new Error('board');
    return (await r.json()) as BoardResp;
}
function RaceSection() {
    const [name] = useState(boardName());
    const [draft, setDraft] = useState('');
    const [data, setData] = useState<BoardResp | null>(null);
    const [bad, setBad] = useState(false);
    const [tab, setTab] = useState<'today' | 'week' | 'total'>('week');
    const [busy, setBusy] = useState(false);
    const [confirmPid, setConfirmPid] = useState('');
    const pid = boardPid();
    /** مسح صف من اللوحة (للمالك بس). السيرفر بيرفض أي حد تاني، وبيحفظ المفتاح عشان الصف مايرجعش. */
    const delRow = (target: string) => {
        if (busy) return;
        setBusy(true);
        void fetch(BOARD_URL + 'del', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: boardPid(), target }) })
            .then((r) => { if (!r.ok) throw new Error('del'); setConfirmPid(''); return boardGet(); })
            .then((r) => { setData(r); setBad(false); })
            .catch(() => setBad(true))
            .finally(() => setBusy(false));
    };
    const pull = (live: { v: boolean } = { v: true }) => {
        setBusy(true);
        void boardPush().catch(() => undefined).then(() => boardGet()).then((r) => { if (live.v) { setData(r); setBad(false); } }).catch(() => { if (live.v) setBad(true); }).finally(() => { if (live.v) setBusy(false); });
    };
    useEffect(() => {
        if (!name) return;
        const live = { v: true };
        pull(live);
        const t = window.setInterval(() => pull(live), 30000);
        return () => { live.v = false; window.clearInterval(t); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [name]);
    if (!name) {
        const save = () => {
            const n = draft.replace(/\s+/g, ' ').trim().slice(0, 20);
            if (!n) return;
            try { localStorage.setItem(NAME_KEY, n); } catch { /* ignore */ }
            boardSent = '';
            window.location.reload();
        };
        return <Group label={L('سباق العبادة', 'Gebets-Rennen', 'Worship race')} heading>
            <input className="em-input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={20} placeholder={L('اكتب اسمك', 'Dein Name', 'Your name')} />
            <button type="button" className="em-ghost" disabled={!draft.trim()} onClick={save}>{L('ادخل السباق', 'Mitmachen', 'Join')}</button>
        </Group>;
    }
    const names = itemNames();
    // صفّك بتتحسب من الجهاز مباشرة عشان تبان فورًا حتى قبل رد السيرفر.
    // السيرفر بيرجّع مفتاح الشخص (الاسم) في me، فبنعرف صفّنا بيه مش بمفتاح الجهاز.
    // صفّي: السيرفر بيرجّع مفتاح الشخص في me، ولو الجهاز لسه مش متسجل بنطابق بالاسم،
    // عشان مايطلعش صفّين لنفس الشخص (واحد بالاسم الكامل وواحد بالاسم المختصر).
    const players = data?.players ?? [];
    // صفّي بيتعرف بمفتاحه الثابت من السيرفر، مش بالاسم (الاسم بيتغيّر، والمفتاح لأ).
    const meKey = data?.me || pid;
    const mineLocal: BoardPlayer = { pid: meKey, name, today: raceScores(true)[cairoDateKey(Date.now())] ?? 0, week: 0, total: 0, seen: Date.now(), mask: doneMaskToday() };
    const list = players.map((p) => p.pid === meKey ? { ...p, today: mineLocal.today, mask: mineLocal.mask, name } : p);
    if (!list.some((p) => p.pid === meKey)) list.push({ ...mineLocal, week: mineLocal.today, total: mineLocal.today });
    const ranked = [...list].sort((a, b) => (b[tab] - a[tab]) || (b.today - a.today) || a.name.localeCompare(b.name));
    const tabBtn = (id: 'today' | 'week' | 'total', label: string) => <button key={id} type="button" className={'ib-bd-tab' + (tab === id ? ' is-on' : '')} onClick={() => setTab(id)}>{label}</button>;
    const dim = (p: BoardPlayer): React.ReactNode => {
        if (!data?.show || typeof p.mask !== 'number') return null;
        const done = names.filter((_, i) => ((p.mask as number) >> i) & 1), left = names.filter((_, i) => !(((p.mask as number) >> i) & 1));
        return <div className="ib-bd-det">
            {done.length ? <div><b>{L('عمل', 'Erledigt', 'Done')}:</b> {done.join(' · ')}</div> : null}
            {left.length ? <div className="ib-bd-left"><b>{L('ناقص', 'Fehlt', 'Missing')}:</b> {left.join(' · ')}</div> : <div className="ib-bd-all">{L('كمّل كل حاجة النهاردة', 'Alles erledigt', 'All done today')}</div>}
        </div>;
    };
    return <Group label={L('سباق العبادة', 'Gebets-Rennen', 'Worship race')} heading>
        <div className="ib-bd-tabs">{tabBtn('today', L('النهاردة', 'Heute', 'Today'))}{tabBtn('week', L('الأسبوع', 'Woche', 'Week'))}{tabBtn('total', L('الكل', 'Gesamt', 'All time'))}</div>
        <div className="ib-bd">
            {ranked.map((p, i) => <div key={p.pid} className={'ib-bd-row' + (p.pid === meKey ? ' is-me' : '')}>
                <div className="ib-bd-top">
                    <span className="ib-bd-rank">{num(i + 1)}</span>
                    <span className="ib-bd-name">{p.name}</span>
                    <span className="ib-bd-pts"><bdi>{num(p[tab])}</bdi>{tab === 'today' ? <small> / {num(ITEM_BITS)}</small> : null}</span>
                    {data?.isOwner ? (confirmPid === p.pid
                        ? <span className="ib-bd-conf">
                            <button type="button" className="ib-bd-del" disabled={busy} onClick={() => delRow(p.pid)}>{L('مسح', 'Löschen', 'Delete')}</button>
                            <button type="button" className="ib-bd-cancel" onClick={() => setConfirmPid('')}>{L('إلغاء', 'Abbrechen', 'Cancel')}</button>
                        </span>
                        : <button type="button" className="ib-bd-x" aria-label={L('مسح الصف', 'Zeile löschen', 'Delete row')} onClick={() => setConfirmPid(p.pid)}><Ic n="trash" s={16} /></button>) : null}
                </div>
                {dim(p)}
            </div>)}
        </div>
        <div className="ib-bd-foot">
            <button type="button" className="em-ghost" disabled={busy} onClick={() => pull()}>{busy ? '...' : L('تحديث', 'Aktualisieren', 'Refresh')}</button>
            {bad ? <span className="ib-rc-off">{L('مفيش نت، هيتبعت بعدين', 'Offline, wird später gesendet', 'Offline, will send later')}</span> : null}
        </div>
    </Group>;
}
/** كارت الرئيسية: نتيجة سباق النهاردة. */
export function HomeRaceCard() {
    if (PUBLIC_SHARE) return null;
    const [rows, setRows] = useState<RaceRow[] | null>(null);
    useEffect(() => {
        let live = true;
        const pull = () => { void racePush().catch(() => { /* ignore */ }).then(() => raceGet()).then((r) => { if (!live) return; raceFollowReset(r); setRows(r); }).catch(() => { /* ignore */ }); };
        pull();
        const t = window.setInterval(pull, 60000);
        return () => { live = false; window.clearInterval(t); };
    }, []);
    if (!rows) return null;
    const key = cairoDateKey(Date.now());
    const other = RACE_WHO === 'e' ? 'b' : 'e';
    const rr = rows.find((x) => x.who === 'r');
    const from = rr?.day ?? '0000-00-00';
    const o = rows.find((x) => x.who === other && x.day === key && x.day >= from);
    const me = raceScores()[key] ?? 0, them = o?.score ?? 0;
    const lead = me === them ? 0 : me > them ? 1 : 2;
    const myName = raceName(), theirName = o?.name || (PUBLIC_SHARE ? '' : GUEST ? 'عماد' : 'بودا');
    const col = (name: string, v: number, win: boolean) => <div className={'ib-rc-col' + (win ? ' is-lead' : '')}><div className="ib-rc-n">{win ? '🏆 ' : ''}{name}</div><div className="ib-rc-big"><bdi>{num(v)}</bdi></div></div>;
    return <a className="ib-rc ib-rc-home" href="#/ibada">{col(myName, me, lead === 1)}{col(theirName, them, lead === 2)}</a>;
}

/** وضع الهدوء: زرار واحد في العبادة، بيقفل كل الكروت وصوتها ويرجع لوحده بعد ٣٠ دقيقة. */
function QuietRow() {
    const [st, setSt] = useState<{ on: boolean; left: number }>({ on: false, left: 0 });
    useEffect(() => {
        const refresh = () => { void quietStatus().then(setSt).catch(() => undefined); };
        refresh();
        const t = window.setInterval(refresh, 30000);
        const f = () => refresh();
        document.addEventListener('visibilitychange', f);
        return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', f); };
    }, []);
    const tap = () => { void setQuiet(!st.on).then(setSt).catch(() => undefined); };
    return <div className="em-setrow ib-quiet">
        <span className="em-setrow-label">{L('وضع الهدوء', 'Ruhe-Modus', 'Quiet mode')}</span>
        <span className="em-setrow-side">
            <button type="button" className={'em-statebtn' + (st.on ? ' is-on' : '')} role="switch" aria-checked={st.on} onClick={tap}>
                <span className="em-statebtn-dot" aria-hidden="true" />
                <span>{st.on ? L(`مقفول · ${st.left} د`, `An · ${st.left} min`, `On · ${st.left} min`) : L('مفتوح', 'Aus', 'Off')}</span>
            </button>
        </span>
    </div>;
}

/** «حصن المسلم»: بحث فوق، وقايمة أبواب. الدوسة على باب بتفتح الأذكار أو الأدعية بتاعته. */
function HisnSection() {
    const [open, setOpen] = useState<{ id: string; at: number } | null>(null);
    const [q, setQ] = useState('');
    const topRef = useRef<HTMLDivElement | null>(null);
    // اختصار «أذكار الصباح/المساء» على أيقونة البرنامج بيفتح الباب نفسه مش القايمة.
    useEffect(() => {
        const h = (e: Event) => { const d = (e as CustomEvent).detail; if (typeof d === 'string' && HISN_CHAPTERS.some((c) => c.id === d)) setOpen({ id: d, at: 0 }); };
        window.addEventListener('er4-hisn-open', h);
        try { const p = localStorage.getItem('er4.pendingChapter'); if (p && HISN_CHAPTERS.some((c) => c.id === p)) { localStorage.removeItem('er4.pendingChapter'); setOpen({ id: p, at: 0 }); } } catch { /* ignore */ }
        return () => window.removeEventListener('er4-hisn-open', h);
    }, []);
    // فتح باب أو رجوع: الشاشة تروح على أول القسم بدل ما المستخدم يدوّر عليه تحت البلاطات.
    useEffect(() => { const el = topRef.current; if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [open?.id, open?.at]);
    const today = cairoDateKey(Date.now());
    const [st] = useLocalState<AdhkarState>('er4.adhkar.v1', { date: today, m: {}, e: {} });
    const [hs] = useLocalState<{ date: string; c: Record<string, number> }>('er4.hisn.v1', { date: today, c: {} });
    const doneOf = (c: HisnChapter): number => {
        const which = c.id === 'morning' ? 'm' : c.id === 'evening' ? 'e' : 'x';
        const legacy = hisnLegacy(c.id);
        let d = 0;
        c.items.forEach((it, k) => {
            const v = legacy ? (st.date === today ? ((st[which] ?? {})[k] ?? 0) : 0) : (hs.date === today ? hs.c[c.id + ':' + it.id] ?? 0 : 0);
            if (v >= it.n) d++;
        });
        return d;
    };
    const chapter = open ? HISN_CHAPTERS.find((c) => c.id === open.id) : undefined;
    if (chapter) {
        return <div className="ib-hisn" ref={topRef}>{chapter.kind === 'dua'
            ? <DuaSection onBack={() => setOpen(null)} />
            : <AdhkarSection chapter={chapter} start={open?.at ?? 0} onBack={() => setOpen(null)} />}</div>;
    }
    // البحث بيتشال منه التشكيل، فلو كتب «الحمد» بيلاقي «الْحَمْدُ».
    const norm = (t: string) => t.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '');
    const term = q.trim();
    const nterm = norm(term);
    const rows = HISN_CHAPTERS.filter((c) => !nterm || norm(c.title).includes(nterm) || norm(L(c.title, c.titleDe, c.titleEn)).includes(nterm));
    const hits = nterm
        ? HISN_CHAPTERS.flatMap((c) => c.items.map((it, k) => ({ c, it, k })).filter((x) => norm(x.it.t).includes(nterm))).slice(0, 30)
        : [];
    return <div className="ib-hisn" ref={topRef}>
        <input className="em-input ib-hisn-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('دوّر على ذكر أو دعاء', 'Adhkar oder Dua suchen', 'Search adhkar or duas')} />
        {rows.map((c, i) => <React.Fragment key={c.id}>
            <button type="button" className="ib-hisn-row" onClick={() => setOpen({ id: c.id, at: 0 })}>
                <span className="ib-hisn-n">{L(c.title, c.titleDe, c.titleEn)}</span>
                <bdi className="ib-hisn-c" dir="ltr">{num(doneOf(c)) + ' / ' + num(c.items.length)}</bdi>
            </button>
            {!nterm && HISN_PINNED.includes(c.id) && !HISN_PINNED.includes(rows[i + 1]?.id ?? '')
                ? <Caption>{L('باقي الأبواب', 'Weitere Kapitel', 'More chapters')}</Caption> : null}
        </React.Fragment>)}
        {hits.length ? <>
            <Caption>{L('نتايج جوه الأبواب', 'Treffer in den Kapiteln', 'Matches inside chapters')}</Caption>
            {hits.map((x) => <button key={x.c.id + x.it.id} type="button" className="ib-hisn-row ib-hisn-hit" onClick={() => setOpen({ id: x.c.id, at: x.k })}>
                <span className="ib-hisn-n">{x.it.t.length > 80 ? x.it.t.slice(0, 80) + '…' : x.it.t}</span>
                <span className="ib-hisn-sub">{L(x.c.title, x.c.titleDe, x.c.titleEn)}</span>
            </button>)}
        </> : null}
        {!rows.length && !hits.length ? <Caption>{L('مفيش نتيجة', 'Nichts gefunden', 'Nothing found')}</Caption> : null}
    </div>;
}

/** إشعار تجريبي: بيبعت إشعار ويقول نتيجته. كان في الإعدادات واتنقل هنا مع باقي إعدادات العبادة. */
function NotifTest() {
    const [msg, setMsg] = useState('');
    if (!isNative) return null;
    return <>
        <button type="button" className="em-ghost" onClick={() => { setMsg('...'); void testNotification().then(setMsg).catch(() => setMsg(L('الاختبار مشتغلش.', 'Test fehlgeschlagen.', 'Test failed.'))); }}>{L('اختبر الإشعارات', 'Benachrichtigungen testen', 'Test notifications')}</button>
        {msg ? <Caption>{msg}</Caption> : null}
    </>;
}

/** إعدادات العبادة: مفاتيح الإشعارات (الدعاء، الأذكار، الآية، الصلاة على النبي) في مكان واحد، بعيد عن الأدعية. */
/** إعدادات الأذان: كل حاجة عن صوت الأذان في مكان واحد جوه إعدادات العبادة. */
function AdhanSettings() {
    const [adhanOn, setAdhanOn] = useLocalState<boolean>('er4.adhan.on', false);
    useEffect(() => { void syncAdhan(adhanOn); }, [adhanOn]);
    useEffect(() => { if (!adhanOn) return; const t = window.setInterval(() => void syncAdhan(true), 6 * 3600000); return () => window.clearInterval(t); }, [adhanOn]);
    return <>
        <Group label={L('الأذان', 'Adhan', 'Adhan')} icon="1f54c" heading>
            <div className="ib-row">
                <span className="ib-lbl">{L('تنبيه الأذان', 'Adhan-Erinnerung', 'Adhan alert')}</span>
                <div className="ib-seg" role="group">
                    <button type="button" className={adhanOn ? 'is-on' : ''} onClick={() => setAdhanOn(true)}>{L('شغال', 'An', 'On')}</button>
                    <button type="button" className={!adhanOn ? 'is-on' : ''} onClick={() => setAdhanOn(false)}>{L('مش شغال', 'Aus', 'Off')}</button>
                </div>
            </div>
            {/* الأصوات ظاهرة دايمًا: التنبيه شغال/مش شغال حاجة، واختيار الصوت حاجة تانية */}
            <AdhanVoicePicker />
        </Group>
    </>;
}

function IbadaSettings({ slot, more, onBack }: { slot?: React.ReactNode; more?: React.ReactNode; onBack: () => void }) {
    return <>
        <button type="button" className="em-ghost ib-hisn-back" onClick={onBack}>‹ {L('العبادة', 'Gebet & Dhikr', 'Worship')}</button>
        <AdhanSettings />
        <Group label={L('الإشعارات', 'Benachrichtigungen', 'Notifications')} icon="1f514" heading>
            {slot}
            <SalawatRow />
            <NotifTest />
        </Group>
        {more}
    </>;
}

export function IbadaPage({ duaSlot, duaMore }: { duaSlot?: React.ReactNode; duaMore?: React.ReactNode }) {
    const [sec, setSec] = useLocalState<Sec>('er4.ibada.sec', 'track');
    // كارت الصلاة في الرئيسية بيفتح المواقيت بالظبط، حتى لو آخر حاجة فتحتها كانت الإعدادات.
    useEffect(() => {
        try {
            if (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('p') === '1') setSec('pray');
        } catch { /* ignore */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // لما يفتح الإعدادات، الشاشة تنزل عليها على طول بدل ما يدوّر عليها تحت البلاطات.
    const setRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => { if (sec !== 'set') return; const el = setRef.current; if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [sec]);
    // الجولة التعريفية بتغيّر القسم من بره الشاشة.
    useEffect(() => {
        const h = (e: Event) => { const d = (e as CustomEvent).detail as Sec; if (d) setSec(d); };
        window.addEventListener('er4-tour-sec', h);
        return () => window.removeEventListener('er4-tour-sec', h);
    }, [setSec]);
    const items: { id: Sec; label: string }[] = [
        { id: 'track', label: L('متابعتي', 'Verlauf', 'Tracker') }, ...(raceOff() ? [] : [{ id: 'race' as Sec, label: L('السباق', 'Rennen', 'Race') }]), { id: 'pray', label: L('الصلاة', 'Gebet', 'Prayer') }, { id: 'adhkar', label: L('حصن المسلم', 'Hisn al-Muslim', 'Hisn al-Muslim') },
        { id: 'quran', label: L('القرآن', 'Koran', 'Quran') }, { id: 'tasbih', label: L('التسبيح', 'Tasbih', 'Tasbih') }, { id: 'qibla', label: L('القبلة', 'Qibla', 'Qibla') },
    ];
    const tileIcon: Record<string, string> = { track: 'check', race: 'chart', pray: 'clock', adhkar: 'vol', quran: 'book', tasbih: 'moon', dua: 'chat', qibla: 'globe' };
    const tileSub: Record<string, string> = {
        track: L('صلاة · أذكار · قرآن', 'Gebet · Adhkar · Koran', 'Prayer · Adhkar · Quran'),
        race: L('نقاط اليوم', 'Punkte heute', 'Points today'),
        pray: L('المواقيت', 'Gebetszeiten', 'Prayer times'),
        adhkar: L('أذكار · أدعية', 'Adhkar · Bittgebete', 'Adhkar · Duas'),
        quran: L('ورد اليوم', 'Tagesportion', 'Daily portion'),
        tasbih: L('عدّاد', 'Zähler', 'Counter'),
        dua: L('أدعية', 'Bittgebete', 'Duas'),
        qibla: L('اتجاه القبلة', 'Qibla', 'Qibla'),
    };
    return <>
        <Header title={L('العبادة', 'Gebet & Dhikr', 'Worship')} />
        <QuietRow />
        <button type="button" className="em-setrow ib-setrow" onClick={() => setSec('set')}>
            <span className="em-setrow-label">{L('إعدادات العبادة', 'Gebet-Einstellungen', 'Worship settings')}</span>
            <span className="em-setrow-side"><span className="ib-setrow-hint">{L('الإشعارات', 'Benachrichtigungen', 'Notifications')}</span><Ic n="gear" s={16} /></span>
        </button>
        <div className="x-tiles ib-tiles" role="tablist">{items.map((x) => <button key={x.id} type="button" role="tab" aria-label={x.label} aria-selected={sec === x.id} className={'x-tile' + (x.id === 'adhkar' ? ' x-tile-hisn' : '') + (sec === x.id ? ' is-on' : '')} onClick={() => setSec(x.id)}><span className="x-tile-ic"><Ic n={tileIcon[x.id] ?? 'check'} s={26} /></span><span className="x-tile-l">{x.label}</span><span className="x-tile-s">{tileSub[x.id] ?? ''}</span></button>)}</div>
        {sec === 'set' ? <div ref={setRef}><IbadaSettings slot={duaSlot} more={duaMore} onBack={() => setSec('track')} /></div> : sec === 'track' ? <TrackSection go={setSec} /> : sec === 'race' ? (raceOff() ? <TrackSection go={setSec} /> : <RaceSection />) : sec === 'pray' ? <PrayerSection /> : sec === 'adhkar' || sec === 'dua' ? <HisnSection /> : sec === 'quran' ? <QuranSection /> : sec === 'tasbih' ? <TasbihSection /> : <QiblaSection />}
    </>;
}

/** The tab shows when switched on in Settings. Default: on only where the dua switch is already on (Emad's phone), so shared-feed installs do not change. */
export const ibadaEnabled = (): boolean => { try { const v = localStorage.getItem('er4.ibada.on'); return v === null ? localStorage.getItem('er4.dua.on') === 'true' : v === 'true'; } catch { return false; } };
export const setIbadaEnabled = (on: boolean) => { try { localStorage.setItem('er4.ibada.on', String(on)); window.dispatchEvent(new Event('er4-ibada')); } catch { /* non-fatal */ } };
export { Ic };

/** اللي لسه ناقص النهارده في «متابعتي» (للودجت). بيقرا نفس المخزن اللي بتقراه الشاشة. */
export function ibadaMissingToday(): string[] {
    try {
        const key = cairoDateKey(Date.now());
        const rd = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } as T : d; } catch { return d; } };
        const tr = JSON.parse(localStorage.getItem(TRACK_KEY) ?? '{}') as TrackStore;
        const ad = rd<AdhkarState>('er4.adhkar.v1', { date: '', m: {}, e: {} });
        const q = rd<QState>('er4.quran.v1', Q0);
        const ts = rd<TasbihState>('er4.tasbih.v1', { z: 0, c: 0, target: 33, day: '', today: 0, rounds: 0 });
        const cur = tr[key] ?? {};
        const pr = cur.p ?? [0, 0, 0, 0, 0];
        const mDone = ad.date === key && MORNING.every((x, i) => (ad.m[i] ?? 0) >= x.n);
        const eDone = ad.date === key && EVENING.every((x, i) => (ad.e[i] ?? 0) >= x.n);
        const qDone = (q.log[key] ?? 0) >= Math.max(1, q.target);
        const tDone = ts.day === key && ts.rounds >= 1;
        const out: string[] = [];
        PRAY5.forEach((k, i) => { if (!(pr[i] > 0)) out.push(prayerName(k)); });
        if (!mDone) out.push(L('أذكار الصباح', 'Morgen-Adhkar', 'Morning adhkar'));
        if (!eDone) out.push(L('أذكار المساء', 'Abend-Adhkar', 'Evening adhkar'));
        if (!qDone) out.push(L('ورد القرآن', 'Koran', 'Quran'));
        if (!tDone) out.push(L('التسبيح', 'Tasbih', 'Tasbih'));
        return out;
    } catch { return []; }
}
