// Online web-layer updates for the installed app (Capgo capacitor-updater, manual mode, self-hosted).
// Only HTML/JS/CSS update this way. Native changes (plugins, permissions, notification code) still need an APK:
// a bundle can declare nativeLevel > NATIVE_LEVEL and the app then says an APK is needed instead of installing it.
import { Capacitor } from '@capacitor/core';

export const BUILD_ID: string = (import.meta.env.VITE_BUILD_ID as string | undefined) ?? 'dev';
export const OTA_BASE: string = ((import.meta.env.VITE_OTA_BASE as string | undefined) ?? '').replace(/\/+$/, '');
export const NATIVE_LEVEL = 1;
const PENDING_KEY = 'er4.ota.pending';
const LAST_KEY = 'er4.ota.lastCheck';

export type Remote = { version?: unknown; url?: unknown; checksum?: unknown; nativeLevel?: unknown };
export type Plan =
    | { act: 'none'; why: 'current' | 'staged' }
    | { act: 'needs-apk' }
    | { act: 'bad' }
    | { act: 'download'; version: string; url: string; checksum?: string };

// Pure decision function (unit-tested without a device).
export function planUpdate(remote: Remote, ctx: { build: string; base: string; pending: string | null; nativeLevel: number }): Plan {
    const v = typeof remote.version === 'string' ? remote.version : '';
    const u = typeof remote.url === 'string' ? remote.url : '';
    if (!v || !u) return { act: 'bad' };
    // The bundle must come from our own update host, never from an arbitrary URL in the file.
    if (!ctx.base || !u.startsWith(ctx.base + '/')) return { act: 'bad' };
    if (typeof remote.nativeLevel === 'number' && remote.nativeLevel > ctx.nativeLevel) return { act: 'needs-apk' };
    if (v === ctx.build) return { act: 'none', why: 'current' };
    if (ctx.pending === v) return { act: 'none', why: 'staged' };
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
        if (!res.ok) return { state: 'error', msg: 'مقدرتش أوصل لملف التحديث دلوقتي. جرّب تاني لما النت يبقى كويس.' };
        const remote = (await res.json()) as Remote;
        const { CapacitorUpdater: CU } = await import('@capgo/capacitor-updater');
        // علامة «اتنزّل» اللي متخزنة ممكن تبقى قديمة (التحديث اتلغى أو رجع تلقائي) — بنأكد من البلجن نفسه إن فيه تحديث مستني فعلًا.
        let pending = localStorage.getItem(PENDING_KEY);
        if (pending) {
            const nb = await CU.getNextBundle().catch(() => null);
            if (!nb || nb.version !== pending) { pending = null; try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } }
        }
        const plan = planUpdate(remote, { build: BUILD_ID, base: OTA_BASE, pending, nativeLevel: NATIVE_LEVEL });
        try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch { /* ignore */ }
        if (plan.act === 'none') return plan.why === 'current' ? { state: 'current', msg: 'أنت على آخر نسخة.' } : { state: 'staged', msg: 'التحديث اتنزّل وهيشتغل أول ما تقفل البرنامج وتفتحه تاني.' };
        if (plan.act === 'needs-apk') return { state: 'needs-apk', msg: 'التحديث ده محتاج تثبيت نسخة جديدة من التطبيق (فيه تغيير مش بيتحدث أونلاين).' };
        if (plan.act === 'bad') return { state: 'error', msg: 'ملف التحديث مش مظبوط، مفيش حاجة اتغيرت.' };
        const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
        const b = await CapacitorUpdater.download({ url: plan.url, version: plan.version, ...(plan.checksum ? { checksum: plan.checksum } : {}) });
        await CapacitorUpdater.next({ id: b.id });
        try { localStorage.setItem(PENDING_KEY, plan.version); } catch { /* ignore */ }
        return { state: 'staged', msg: 'اتنزّل تحديث جديد. هيشتغل أول ما تقفل البرنامج وتفتحه تاني، وبياناتك زي ما هي.' };
    } catch {
        return { state: 'error', msg: 'التحديث ماكملش (النت أو الملف). النسخة الحالية شغالة زي ما هي.' };
    }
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
        const where = cur.bundle.id === 'builtin' ? 'النسخة المدمجة في التطبيق' : `تحديث منزّل (${cur.bundle.version})`;
        const parts = [`شغال دلوقتي من: ${where}.`];
        if (nb && nb.id !== cur.bundle.id) parts.push(`فيه تحديث مستني (${nb.version}) لسه ما اشتغلش.`);
        if (failed?.bundle?.version) parts.push(`آخر تحديث اترجع تلقائي: ${failed.bundle.version}.`);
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
