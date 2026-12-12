// تحديث التطبيق نفسه من جوه التطبيق: بينزّل الـAPK بنفسه ويقوم فاتح شاشة التثبيت بتاعة أندرويد.
// (تحديث الويب أوتوماتيك في updater.ts — ده للحاجات اللي محتاجة APK جديد: صلاحيات، إشعارات، كود نيتف.)
import { Capacitor, registerPlugin } from '@capacitor/core';
import { updStep } from './updlog';

type UpdateNative = {
    canInstall(): Promise<{ ok: boolean }>;
    openInstallSettings(): Promise<void>;
    download(o: { url: string; name: string; old?: number }): Promise<{ id: number }>;
    status(o: { id: number }): Promise<{ state: 'running' | 'paused' | 'done' | 'failed'; pct?: number; reason?: string }>;
    install(o: { name: string }): Promise<{ ok: boolean; length?: number }>;
    verify(o: { name: string }): Promise<{ ok: boolean; msg?: string; length?: number; version?: string; code?: number; installed?: number }>;
    hasApk(o: { name: string }): Promise<{ ok: boolean }>;
    installed(): Promise<{ version: string; code: number }>;
    install2(o: { url: string; version: string; sha256?: string }): Promise<{ ok: boolean; started?: boolean; fallback?: boolean; length?: number; code?: number }>;
    addListener(ev: string, cb: (d: { pct?: number; ok?: boolean; message?: string; reason?: string }) => void): Promise<unknown>;
};

const UpdN = registerPlugin<UpdateNative>('Er4Update');
const DL_KEY = 'er4.apk.dl';

export type ApkResult = { ok: boolean; msg: string; url?: string; perm?: boolean };
const FAIL_KEY = 'er4.apk.fails';
// سبب الفشل من DownloadManager بجملة عربي واضحة.
function why(reason: string | undefined): string {
    const n = Number(reason);
    if (reason === 'gone') return 'أندرويد مسح التنزيل قبل ما يخلص.';
    if (reason === 'ex') return 'مقدرتش أبدأ التنزيل.';
    if (reason === 'noid') return 'مقدرتش أتابع التنزيل.';
    if (n === 1006) return 'مفيش مساحة كفاية على الموبايل.';
    if (n === 1007) return 'مفيش مكان تخزين متاح.';
    if (n === 1008) return 'التنزيل مكمّلش وملزمش يتعاد.';
    if (n === 1009) return 'الملف موجود قبل كده.';
    if (n === 1002 || n === 1004 || n === 1005) return 'الرابط رجّع رد غلط أو تحويلات كتير.';
    if (n === 1001 || n === 1003) return 'حصلت مشكلة في حفظ الملف.';
    if (n >= 400 && n < 600) return 'السيرفر رد بخطأ ' + n + '.';
    if (n === 1000 || n === 0) return 'النت وقف أثناء التنزيل.';
    return 'التنزيل وقف (كود ' + (reason ?? '؟') + ').';
}
const failed = (url: string, reason?: string): ApkResult => {
    let n = 0;
    try { n = Number(localStorage.getItem(FAIL_KEY) || 0) + 1; localStorage.setItem(FAIL_KEY, String(n)); } catch { /* ignore */ }
    return { ok: false, msg: why(reason) + ' جرّب تاني.', url: n >= 2 ? url : undefined };
};

// شاشة «تثبيت تطبيقات مجهولة المصدر» بتاعة البرنامج نفسه.
export const openInstallSettings = (): Promise<void> => UpdN.openInstallSettings().catch(() => undefined);

/** النسخة المتثبتة على الموبايل (مش نسخة الويب). بتتقرأ مرة واحدة وبتتخزن. */
let installedCache: string | null = null;
export async function installedVersion(): Promise<string> {
    if (installedCache !== null) return installedCache;
    if (!apkUpdateReady()) { installedCache = ''; return ''; }
    try {
        const r = await UpdN.installed();
        installedCache = String(r?.version || '');
    } catch { installedCache = ''; }
    return installedCache;
}

export const apkUpdateReady = (): boolean => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

// بينزّل الـAPK من رابط الـfeed وبعدين يفتح شاشة التثبيت. onPct بيتنادى بالنسبة المئوية.
export async function installApkUpdate(url: string, version: string, onPct?: (pct: number) => void): Promise<ApkResult> {
    if (!apkUpdateReady()) return { ok: false, msg: 'التحديث بيتثبت من التطبيق على الموبايل.' };
    if (!/^https:\/\//.test(url)) return { ok: false, msg: 'رابط التحديث مش مظبوط.' };
    const name = `er4-${version || 'update'}.apk`;
    try {
        const can = await UpdN.canInstall().catch(() => ({ ok: true }));
        if (!can.ok) {
            await UpdN.openInstallSettings().catch(() => undefined);
            return { ok: false, msg: 'فعّل «تثبيت تطبيقات مجهولة المصدر» للبرنامج وبعدين دوس تحديث تاني.' };
        }
        // لو الملف نزّل قبل كده وخلص، منزّلوش تاني.
        const have = await UpdN.hasApk({ name }).catch(() => ({ ok: false }));
        if (!have.ok) {
            let old: number | undefined;
            try { const o = localStorage.getItem(DL_KEY); if (o) old = Number(o); } catch { /* ignore */ }
            const { id } = await UpdN.download({ url, name, ...(old !== undefined ? { old } : {}) });
            try { localStorage.setItem(DL_KEY, String(id)); } catch { /* ignore */ }
            let last = -1;
            for (let i = 0; i < 1200; i++) {
                await new Promise((r) => setTimeout(r, 700));
                const st = await UpdN.status({ id }).catch(() => ({ state: 'failed' as const, reason: 'noid' }));
                if (st.state === 'done') break;
                if (st.state === 'failed') {
                    try { localStorage.removeItem(DL_KEY); } catch { /* ignore */ }
                    return failed(url, (st as { reason?: string }).reason);
                }
                if (typeof st.pct === 'number' && st.pct !== last) { last = st.pct; onPct?.(st.pct); }
            }
            try { localStorage.removeItem(DL_KEY); } catch { /* ignore */ }
        }
        onPct?.(100);
        // قبل شاشة التثبيت: نتأكد إن الملف اللي نزّل فعلاً نسخة أحدث من اللي متثبتة.
        const v = await UpdN.verify({ name }).catch(() => null);
        if (!v || !v.ok) {
            try { localStorage.removeItem(DL_KEY); } catch { /* ignore */ }
            const whyMsg = v?.msg || 'الملف اللي نزّل مش سليم.';
            return { ok: false, msg: whyMsg + ' نزّله من اللينك تحت.', url };
        }
        const mb = v.length ? (v.length / 1048576).toFixed(1) : '';
        try { localStorage.removeItem(FAIL_KEY); } catch { /* ignore */ }
        try {
            const r = await UpdN.install({ name });
            if (!r.ok) return { ok: false, msg: 'التنزيل خلص بس شاشة التثبيت مفتحتش.', url };
            return { ok: true, msg: 'نزّل التحديث' + (mb ? ' (' + mb + ' ميجا)' : '') + '. أكّد التثبيت من الشاشة اللي هتفتح.' };
        } catch (e) {
            const m = String((e as Error)?.message ?? e);
            if (m.includes('noinstall')) {
                await UpdN.openInstallSettings().catch(() => undefined);
                return { ok: false, perm: true, url, msg: 'محتاج إذن «تثبيت تطبيقات مجهولة المصدر» للبرنامج. فتحتلك الشاشة: اسمح وبعدين دوس تحديث تاني.' };
            }
            if (m.includes('unreadable')) return { ok: false, url, msg: 'أندرويد مش قادر يقرا الملف اللي نزّل. نزّله من اللينك تحت.' };
            if (m.includes('noinstaller')) return { ok: false, perm: true, url, msg: 'مفيش شاشة تثبيت فتحت الملف على الموبايل. ' + INSTALL_STEPS };
            if (m.includes('denied')) return { ok: false, perm: true, url, msg: 'أندرويد رفض يفتح شاشة التثبيت. ' + INSTALL_STEPS };
            return { ok: false, url, msg: 'شاشة التثبيت مقفلتش: ' + m };
        }
    } catch {
        return failed(url, 'ex');
    }
}

// ---- المسار الجديد: تنزيل وتثبيت جوه التطبيق نفسه (بدون DownloadManager وبدون لينكات برّا) ----
let pctCb: ((p: number) => void) | null = null;
let resCb: ((ok: boolean, message: string, reason: string) => void) | null = null;
let wired = false;
function wire(): void {
    if (wired) return;
    wired = true;
    void UpdN.addListener('progress', (d) => { if (typeof d?.pct === 'number') pctCb?.(d.pct); });
    void UpdN.addListener('install', (d) => { resCb?.(!!d?.ok, String(d?.message || ''), String(d?.reason || '')); });
}

/** نتيجة شاشة التثبيت بتاعة أندرويد لما ترجع. */
export function onInstallResult(cb: (ok: boolean, message: string, reason: string) => void): void {
    wire();
    resCb = cb;
}

/** خطوات السماح بالتثبيت، بنفس كلام التطبيق. */
export const INSTALL_STEPS = 'خطوات السماح: الإعدادات ← التطبيقات ← ER4 ← تثبيت تطبيقات غير معروفة ← اسمح. ولو الموبايل Honor وفيه «الوضع النقي»، اقفله من الإعدادات ← الأمان.';

/** سبب ما شاشة التثبيت مفتحتش، بكلام التطبيق نفسه ومعاه اللي يعمله. */
export function installFailText(reason: string, message?: string): { msg: string; perm: boolean } {
    if (reason === 'aborted') return { msg: 'انت قفلت شاشة التثبيت قبل ما تخلص. دوس تحديث تاني وقول «تثبيت».', perm: false };
    if (reason === 'invalid') return { msg: 'الملف اللي نزّل ناقص أو مش سليم. دوس تحديث تاني.', perm: false };
    if (reason === 'conflict') return { msg: 'في نسخة تانية من البرنامج متثبتة بتوقيع مختلف، فالتثبيت اترفض.', perm: false };
    if (reason === 'storage') return { msg: 'مفيش مساحة كفاية علي الموبايل للتثبيت.', perm: false };
    if (reason === 'incompatible') return { msg: 'الملف مش متوافق مع الموبايل ده.', perm: false };
    if (reason === 'timeout') return { msg: 'شاشة التثبيت ماردتش في الوقت. دوس تحديث تاني.', perm: false };
    if (reason === 'noinstaller') return { msg: 'مفيش شاشة تثبيت فتحت الملف علي الموبايل. ' + INSTALL_STEPS, perm: true };
    if (reason === 'denied' || reason === 'blocked') return { msg: 'أندرويد مش سامح للبرنامج إنه يثبت نفسه. ' + INSTALL_STEPS, perm: true };
    return { msg: 'التثبيت مكملش' + (message ? ' (' + message + ')' : '') + '. ' + INSTALL_STEPS, perm: true };
}

export async function installApkInApp(url: string, version: string, sha256?: string, onPct?: (pct: number) => void): Promise<ApkResult> {
    if (!apkUpdateReady()) return { ok: false, msg: 'التحديث بيتثبت من التطبيق على الموبايل.' };
    if (!/^https:\/\//.test(url)) return { ok: false, msg: 'رابط التحديث مش مظبوط.' };
    wire();
    pctCb = onPct ?? null;
    try {
        const r = await UpdN.install2({ url, version, ...(sha256 ? { sha256 } : {}) });
        if (!r?.ok) { updStep('تثبيت', false, 'install2 رجع فاضي'); return { ok: false, url, msg: 'التنزيل خلص بس التثبيت مبدأش. ' + INSTALL_STEPS, perm: true }; }
        const mb = r.length ? (r.length / 1048576).toFixed(1) + ' ميجا' : '';
        updStep('APK', true, mb);
        updStep('تثبيت', true);
        return { ok: true, msg: 'نزّل التحديث' + (mb ? ' (' + mb + ')' : '') + '. شاشة التثبيت مفتحة: دوس «تثبيت».' };
    } catch (e) {
        const m = String((e as Error)?.message ?? e);
        // نسخة APK قديمة مفيهاش install2: نرجع للطريقة القديمة (تحميل من المدير + شاشة التثبيت).
        if (/not implemented|not available|Unable to find/i.test(m)) {
            return installApkUpdate(url, version, onPct);
        }
        if (m.includes('badsum')) { updStep('APK', false, 'بصمة غلط'); return { ok: false, url, msg: 'الملف اللي نزّل مش مطابق للبصمة اللي المنشور، فمش هنثبته. جرّب تاني.' }; }
        if (m.includes('noinstall')) {
            updStep('تثبيت', false, 'إذن مصادر غير معروفة');
            await UpdN.openInstallSettings().catch(() => undefined);
            return { ok: false, perm: true, url, msg: 'محتاج إذن «تثبيت تطبيقات مجهولة المصدر» للبرنامج. فتحتلك الشاشة: اسمح وبعدين دوس تحديث تاني.' };
        }
        if (m.includes('older')) { updStep('APK', false, 'الملف مش أحدث'); return { ok: false, url, msg: 'الملف اللي نزّل مش أحدث من النسخة المتثبتة.' }; }
        if (m.includes('badapk')) { updStep('APK', false, 'ملف مش سليم'); return { ok: false, url, msg: 'الملف اللي نزّل مش نسخة تثبيت سليمة. نزّله من اللينك تحت.' }; }
        if (m.includes('wrongapp')) { updStep('APK', false, 'تطبيق تاني'); return { ok: false, url, msg: 'الملف اللي نزّل مش بتاع التطبيق.' }; }
        if (m.includes('http:')) { updStep('APK', false, 'سيرفر ' + m.replace('http:', '')); return { ok: false, url, msg: 'السيرفر رد بخطأ ' + m.replace('http:', '') + '.' }; }
        if (m.includes('denied')) { updStep('تثبيت', false, 'أندرويد رفض'); return { ok: false, perm: true, url, msg: 'أندرويد رفض التثبيت. اسمح بالتثبيت من إعدادات التطبيق.' }; }
        updStep('APK', false, m);
        return { ok: false, url, msg: 'التنزيل مكملش: ' + m };
    }
}

// ---- اختيار مسار التثبيت حسب نسخة الـAPK المتثبتة ----
// 1.14.271 أول APK فيه مسار التثبيت اللي بيفتح شاشة أندرويد صح (قبل كده شاشة التثبيت ما كانتش بتظهر
// والتطبيق كان بيقول «رفض»). فلو المتثبت أقدم من كده، بنفتح الشاشة عن طريق مدير التحميل.
const FIXED_INSTALL_APK = '1.14.271';
const cmpVer = (a: string, b: string): number => {
    const pa = a.split(/[^0-9]+/).filter(Boolean).map(Number);
    const pb = b.split(/[^0-9]+/).filter(Boolean).map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const x = pa[i] ?? 0, y = pb[i] ?? 0;
        if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
};

/** التثبيت بالمسار اللي يناسب الـAPK اللي على الموبايل. */
export async function installApkBest(url: string, version: string, sha256: string | undefined, installed: string, onPct?: (pct: number) => void): Promise<ApkResult> {
    if (installed && cmpVer(installed, FIXED_INSTALL_APK) < 0) return installApkUpdate(url, version, onPct);
    return installApkInApp(url, version, sha256, onPct);
}
