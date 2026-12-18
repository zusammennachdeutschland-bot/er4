// Online web-layer updates for the installed app (Capgo capacitor-updater, manual mode, self-hosted).
// Only HTML/JS/CSS update this way. Native changes (plugins, permissions, notification code) still need an APK:
// a bundle can declare nativeLevel > NATIVE_LEVEL and the app then says an APK is needed instead of installing it.
import { Capacitor } from '@capacitor/core';
import { installedVersion } from './apkupdate';
import { updStep } from './updlog';

declare const __ER4_VERSION__: string;
// VITE_BUILD_ID لو اتبعت، وإلا رقم الـAPK اللي البناء اتاخد منه (مش «dev»).
export const BUILD_ID: string = ((import.meta.env.VITE_BUILD_ID as string | undefined) ?? (typeof __ER4_VERSION__ === 'string' ? __ER4_VERSION__ : 'dev'));
export const OTA_BASE: string = ((import.meta.env.VITE_OTA_BASE as string | undefined) ?? '').replace(/\/+$/, '');
export const NATIVE_LEVEL = 24;
const PENDING_KEY = 'er4.ota.pending';
const LAST_KEY = 'er4.ota.lastCheck';

export type Remote = { version?: unknown; url?: unknown; checksum?: unknown; nativeLevel?: unknown; apkUrl?: unknown; apkSha256?: unknown; apk?: unknown };

/** الـAPK اللي الفيد بيطلبه: رابط + بصمة + أقل نسخة APK لازم تكون متثبتة. */
type RemoteApk = { url: string; sha256?: string; minVersion: string };
// النسخ القديمة من التطبيق بتتجاهل الحقل ده، فبتاخد تحديث الويب بس وما بتتطلبش تثبيت.
function remoteApk(remote: Remote): RemoteApk | null {
    const a = remote.apk;
    if (!a || typeof a !== 'object') return null;
    const o = a as { url?: unknown; sha256?: unknown; minVersion?: unknown };
    const url = typeof o.url === 'string' && OTA_BASE && o.url.startsWith(OTA_BASE + '/') ? o.url : '';
    const minVersion = typeof o.minVersion === 'string' ? o.minVersion : '';
    if (!url || !minVersion) return null;
    const sha256 = typeof o.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(o.sha256) ? o.sha256.toLowerCase() : undefined;
    return { url, sha256, minVersion };
}
export type Plan =
    | { act: 'none'; why: 'current' | 'staged' }
    | { act: 'needs-apk' }
    | { act: 'bad' }
    | { act: 'download'; version: string; url: string; checksum?: string };

// مقارنة أرقام النسخ (1.14.121). لو المثبت أحدث من الملف، مفيش تحديث.
function parts(v: string): number[] { return v.split(/[^0-9]+/).filter(Boolean).map(Number); }
function newer(a: string, b: string): boolean {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const p = x[i] ?? 0, q = y[i] ?? 0;
        if (p !== q) return p > q;
    }
    return false;
}

// النسخة اللي بنقارن بيها: الويب الشغال أو الـAPK المتثبت، أيهما أعلى.
// كده لو الملف بيرجع لنسخة أقدم من المتثبتة، التطبيق يعتبرها «أنت على آخر نسخة» بدل ما يعرض تحديث للتحت.
export async function compareBuild(): Promise<string> {
    let inst = '';
    try { inst = await installedVersion(); } catch { /* ignore */ }
    return inst && newer(inst, BUILD_ID) ? inst : BUILD_ID;
}

// Pure decision function (unit-tested without a device).
export function planUpdate(remote: Remote, ctx: { build: string; base: string; pending: string | null; nativeLevel: number }): Plan {
    const v = typeof remote.version === 'string' ? remote.version : '';
    const u = typeof remote.url === 'string' ? remote.url : '';
    if (!v || !u) return { act: 'bad' };
    // The bundle must come from our own update host, never from an arbitrary URL in the file.
    if (!ctx.base || !u.startsWith(ctx.base + '/')) return { act: 'bad' };
    // نفس النسخة المثبتة الأول: مفيش تحديث، حتى لو الملف بيطلب مستوى أعلى. (ده اللي كان بيخلي كارت
    // «في تحديث جديد» يفضل ظاهر بعد ما يثبّت نفس النسخة.)
    if (v === ctx.build || newer(ctx.build, v)) return { act: 'none', why: 'current' };
    if (ctx.pending === v) return { act: 'none', why: 'staged' };
    if (typeof remote.nativeLevel === 'number' && remote.nativeLevel > ctx.nativeLevel) return { act: 'needs-apk' };
    const checksum = typeof remote.checksum === 'string' && /^[0-9a-f]{64}$/i.test(remote.checksum) ? remote.checksum.toLowerCase() : undefined;
    return { act: 'download', version: v, url: u, checksum };
}

export type OtaStatus = { state: 'off' | 'current' | 'staged' | 'needs-apk' | 'error'; msg: string };

export async function markReady(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try { const { CapacitorUpdater } = await import('@capgo/capacitor-updater'); await CapacitorUpdater.notifyAppReady(); } catch { /* not fatal */ }
}

export async function checkForUpdate(): Promise<OtaStatus> {
    if (!Capacitor.isNativePlatform()) return { state: 'off', msg: 'التحديث الأونلاين بيشتغل من التطبيق المثبت على الموبايل بس.' };
    if (!OTA_BASE) return { state: 'off', msg: 'التحديث الأونلاين لسه مش مفعّل في النسخة دي.' };
    try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 10000);
        const res = await fetch(`${OTA_BASE}/version.json?t=${Date.now()}`, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) { updStep('فحص', false, 'رد ' + res.status); return { state: 'error', msg: 'مقدرتش أوصل لملف التحديث دلوقتي. جرّب تاني لما النت يبقى كويس.' }; }
        updStep('فحص', true);
        const remote = (await res.json()) as Remote;
        const { CapacitorUpdater: CU } = await import('@capgo/capacitor-updater');
        // علامة «اتنزّل» اللي متخزنة ممكن تبقى قديمة (التحديث اتلغى أو رجع تلقائي) — بنأكد من البلجن نفسه إن فيه تحديث مستني فعلًا.
        let pending = localStorage.getItem(PENDING_KEY);
        if (pending) {
            const nb = await CU.getNextBundle().catch(() => null);
            if (!nb || nb.version !== pending) { pending = null; try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } }
        }
        const plan = planUpdate(remote, { build: await compareBuild(), base: OTA_BASE, pending, nativeLevel: NATIVE_LEVEL });
        try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch { /* ignore */ }
        if (plan.act === 'none') return plan.why === 'current' ? { state: 'current', msg: 'أنت على آخر نسخة.' } : { state: 'staged', msg: 'التحديث اتنزّل وهيشتغل أول ما تقفل البرنامج وتفتحه تاني.' };
        if (plan.act === 'needs-apk') return { state: 'needs-apk', msg: 'التحديث ده محتاج تثبيت نسخة جديدة من التطبيق (فيه تغيير مش بيتحدث أونلاين).' };
        if (plan.act === 'bad') return { state: 'error', msg: 'ملف التحديث مش مظبوط، مفيش حاجة اتغيرت.' };
        const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
        const b = await withStall(CapacitorUpdater.download({ url: plan.url, version: plan.version, ...(plan.checksum ? { checksum: plan.checksum } : {}) }));
        updStep('زيب', true, plan.version);
        await CapacitorUpdater.next({ id: b.id });
        try { localStorage.setItem(PENDING_KEY, plan.version); } catch { /* ignore */ }
        return { state: 'staged', msg: 'اتنزّل تحديث جديد. هيشتغل أول ما تقفل البرنامج وتفتحه تاني، وبياناتك زي ما هي.' };
    } catch (e) {
        const why = String((e as Error)?.message ?? e).slice(0, 200);
        updStep('زيب', false, why);
        try { localStorage.setItem(OTA_ERR_KEY, why); } catch { /* ignore */ }
        return { state: 'error', msg: 'التحديث ماكملش (النت أو الملف). النسخة الحالية شغالة زي ما هي.' };
    }
}

/** آخر سبب فشل للتحديث الأونلاين — بيتعرض في الإعدادات عشان نعرف السبب بدل التخمين. */
export const OTA_ERR_KEY = 'er4.ota.err';
export const otaError = (): string => { try { return localStorage.getItem(OTA_ERR_KEY) ?? ''; } catch { return ''; } };

/**
 * تنزيل بمراقبة. البلجن مابيديش أي إشارة تقدم، فالمراقبة القديمة كانت بتقيس «مفيش تقدم لمدة 45 ثانية»
 * من أول لحظة — أي تنزيل زيب بياخد أكتر من 45 ثانية (وهو ١٢ ميجا على نت موبايل) كان بيتلغي في النص
 * ويرجع «التحديث ماكملش». بقى فيه سقف زمني كلي بس، وأي فشل حقيقي من البلجن بيوصل بسببه.
 */
function withStall<T>(p: Promise<T>, ms = 420000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        let done = false;
        const hard = setTimeout(() => { if (!done) { done = true; reject(new Error('download-timeout')); } }, ms);
        p.then((v) => { if (done) return; done = true; clearTimeout(hard); resolve(v); },
            (e) => { if (done) return; done = true; clearTimeout(hard); reject(e); });
    });
}

/** رابط الـAPK المنشور في الفيد (لو موجود) — بنستخدمه لما التنزيل الأونلاين يفشل. */
export async function feedApk(): Promise<{ version: string; url: string; sha256?: string } | null> {
    if (!OTA_BASE) return null;
    try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 10000);
        const res = await fetch(`${OTA_BASE}/version.json?t=${Date.now()}`, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) { updStep('فيد', false, 'رد ' + res.status); return null; }
        const remote = (await res.json()) as Remote;
        const a = remoteApk(remote);
        if (!a) return null;
        return { version: typeof remote.version === 'string' ? remote.version : '', url: a.url, ...(a.sha256 ? { sha256: a.sha256 } : {}) };
    } catch { return null; }
}

export type OtaInfo = { line: string; stagedId: string | null };
// الحالة الفعلية من البلجن: شغال من المدمجة ولا من تحديث منزّل، وفيه تحديث مستني ولا لأ، وآخر تحديث فشل ولا لأ.
export async function describeOta(): Promise<OtaInfo> {
    if (!Capacitor.isNativePlatform()) return { line: '', stagedId: null };
    try {
        const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
        const cur = await CapacitorUpdater.current();
        const nb = await CapacitorUpdater.getNextBundle().catch(() => null);
        const failed = await CapacitorUpdater.getFailedUpdate().catch(() => null);
        // على النسخة المدمجة (الوضع العادي بعد التثبيت) مفيش حاجة تتقال، فمبنكتبش سطر.
        const parts: string[] = cur.bundle.id === 'builtin' ? [] : ['البرنامج شغال من تحديث نزّلته قبل كده.'];
        if (nb && nb.id !== cur.bundle.id) parts.push('فيه تحديث مستني لسه ما اشتغلش.');
        if (failed?.bundle?.version) parts.push('آخر تحديث رجع لوحده للنسخة اللي قبلها.');
        return { line: parts.join(' '), stagedId: nb && nb.id !== cur.bundle.id ? nb.id : null };
    } catch { return { line: '', stagedId: null }; }
}

// تشغيل التحديث المنزّل فورًا بإيدك (بيعيد فتح الشاشة، والبيانات زي ما هي) — من غير ما تعتمد على قفل البرنامج.
export async function applyStaged(id: string): Promise<OtaStatus> {
    try {
        const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
        await CapacitorUpdater.set({ id });
        return { state: 'staged', msg: 'بيشغّل التحديث…' };
    } catch {
        return { state: 'error', msg: 'معرفتش أشغّل التحديث. النسخة الحالية شغالة زي ما هي.' };
    }
}

export const lastCheck = (): number => Number(localStorage.getItem(LAST_KEY) || 0);

// فحص خفيف من غير تنزيل: بيقول بس «فيه تحديث أحدث» عشان البانر يظهر. التنزيل بيحصل لما المستخدم يدوس.
export type Available = { version: string; needsApk: boolean; apkUrl?: string; sha256?: string; installed?: string };
export async function probeUpdate(): Promise<Available | null> {
    // test hook for visual checks only; never set in real builds
    if (import.meta.env.VITE_BANNER_TEST === '1') return { version: '1.0.1-test', needsApk: false };
    if (!Capacitor.isNativePlatform() || !OTA_BASE) return null;
    try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 8000);
        const res = await fetch(`${OTA_BASE}/version.json?t=${Date.now()}`, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const remote = (await res.json()) as Remote;
        const rv = typeof remote.version === 'string' ? remote.version : '';
        const au = (remote as { apkUrl?: unknown }).apkUrl;
        const apkUrl = typeof au === 'string' && au.startsWith(OTA_BASE + '/') ? au : undefined;
        const rawSum = (remote as { apkSha256?: unknown }).apkSha256;
        const sha256 = typeof rawSum === 'string' && /^[0-9a-f]{64}$/i.test(rawSum) ? rawSum.toLowerCase() : undefined;
        // تحديث الـAPK بيتقاس على نسخة الـAPK المثبتة نفسها، مش على نسخة الويب.
        // (قبل كده كان بيقارن بأعلى الاتنين، فأول ما الويب بيتحدّث لرقم النسخة الجديد كان البرنامج
        // يفتكر إنه على آخر نسخة وميطلبش الـAPK خالص — وده اللي خلّى التحديث مش بيظهر.)
        const inst = await installedVersion().catch(() => '');
        // التحديث اللي محتاج APK: الفيد بيقول «إنت محتاج APK بحد أدنى كذا» في apk.minVersion، وبنقارنه
        // بالـAPK المتثبت فعلًا. كده تحديث الويب بيتنزّل لوحده من غير شاشة تثبيت، والـAPK بيتطلب بس
        // لما يكون فيه كود نيتف جديد فعلاً.
        const need = remoteApk(remote);
        if (need && inst && newer(need.minVersion, inst)) return { version: rv, needsApk: true, apkUrl: need.url, sha256: need.sha256, installed: inst };
        const plan = planUpdate(remote, { build: await compareBuild(), base: OTA_BASE, pending: null, nativeLevel: NATIVE_LEVEL });
        if (plan.act === 'download') return { version: plan.version, needsApk: false, installed: inst };
        if (plan.act === 'needs-apk' && apkUrl) return { version: rv, needsApk: true, apkUrl, sha256, installed: inst };
        return null;
    } catch (e) {
        // الفشل مش «مفيش تحديث»: بنرميه عشان الشاشة تقول «مش قادر أتحقق» بدل «محدّث».
        throw new Error(String((e as Error)?.message ?? e).slice(0, 120));
    }
}

/** أحدث نسخة علي السيرفر (من غير أي قرار) — عشان الشاشة تقول الرقم الصح بدل ما تبان علي آخر نسخة. */
export async function latestVersion(): Promise<string> {
    if (!Capacitor.isNativePlatform() || !OTA_BASE) return '';
    try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 8000);
        const res = await fetch(`${OTA_BASE}/version.json?t=${Date.now()}`, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) return '';
        const remote = (await res.json()) as Remote;
        return typeof remote.version === 'string' ? remote.version : '';
    } catch { return ''; }
}

// رجوع لنسخة الويب المدمجة جوه الـAPK (بيمسح التحديثات المنزّلة بس، مبيمسحش بيانات التطبيق المخزنة على الموبايل).
export async function resetToBuiltIn(): Promise<OtaStatus> {
    if (!Capacitor.isNativePlatform()) return { state: 'off', msg: 'الرجوع للنسخة المدمجة بيشتغل من التطبيق المثبت على الموبايل بس.' };
    try {
        try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
        const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
        await CapacitorUpdater.reset({ toLastSuccessful: false });
        return { state: 'current', msg: 'رجعت للنسخة المدمجة.' };
    } catch {
        return { state: 'error', msg: 'معرفتش أرجع للنسخة المدمجة. النسخة الحالية شغالة زي ما هي.' };
    }
}
