/**
 * Native (Capacitor) layer: offline local reminders.
 * Emad controls each reminder himself: per session he toggles the bell and
 * picks how many minutes before the session the reminder fires. Choices live
 * in localStorage ('er4.reminders.map', sessionKey -> minutes) and are
 * scheduled ON the device, so they fire with no network. Re-synced on every
 * app open and on every change while reminders exist.
 */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export const isNative = Capacitor.isNativePlatform();

type RealSession = { d: string; name: string; start: number; end: number; online?: boolean };
export type Schedulable = { lastDate: string; sessions: RealSession[] };
/** sessionKey -> minutes before the session. Absent key = no reminder. */
export type ReminderMap = Record<string, number>;

export const sessionKey = (s: Pick<RealSession, 'd' | 'name' | 'start'>): string => `${s.d}|${s.name}|${s.start}`;

/** Per-session close-out state: did it happen, was it paid. Keyed by sessionKey. */
export type SessionStateMap = Record<string, { st?: 'done' | 'cancelled' | 'running'; paid?: boolean }>;

const toAr = (n: number | string) => String(n).replace(/\d/g, (c) => '٠١٢٣٤٥٦٧٨٩'[Number(c)]);

function minWord(m: number): string {
    if (m === 2) return 'دقيقتين';
    if (m >= 3 && m <= 10) return 'دقائق';
    return 'دقيقة';
}

function fmtTime(mins: number): string {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = m ? `:${toAr(String(m).padStart(2, '0'))}` : '';
    const period = h24 < 12 ? 'صباحًا' : h24 === 12 ? 'ظهرًا' : h24 < 17 ? 'عصرًا' : 'مساءً';
    return `${toAr(h12)}${mm} ${period}`;
}

function notifId(s: RealSession): number {
    const key = sessionKey(s);
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) & 0x7fffffff;
    return h || 1;
}

// مساحة أرقام منفصلة لإشعارات «قفل الحصة» عشان مزامنة التنبيهات متمسحهاش بالغلط والعكس.
function notifIdCheck(s: RealSession): number {
    const key = 'chk|' + sessionKey(s);
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) & 0x7fffffff;
    return h || 2;
}

// ومساحة تالتة لإشعار تحصيل الحصة (بدأت ولسه ما اتحصلتش) — مرة واحدة بس، بيتلغي لو اتدفعت أو اتلغت.
function notifIdPay(s: RealSession): number {
    const key = 'pay|' + sessionKey(s);
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) & 0x7fffffff;
    return h || 3;
}

// ids of the auto lesson reminders (not in the dated schedule), so the other syncs never cancel them
let extraKeep = new Set<number>();
function otherIds(schedule: Schedulable, mine: 'rem' | 'chk' | 'pay'): Set<number> {
    const out = new Set<number>(extraKeep);
    for (const s of schedule.sessions) {
        if (mine !== 'rem') out.add(notifId(s));
        if (mine !== 'chk') out.add(notifIdCheck(s));
        if (mine !== 'pay') out.add(notifIdPay(s));
    }
    return out;
}

async function cancelExcept(keepIds: Set<number>): Promise<void> {
    const pending = await LocalNotifications.getPending();
    const doomed = pending.notifications.filter((n) => !keepIds.has(n.id));
    if (doomed.length > 0) await LocalNotifications.cancel({ notifications: doomed.map((n) => ({ id: n.id })) });
}

/** `minutes` before session start, interpreted as device-local wall-clock time. */
function fireDate(s: RealSession, minutes: number): Date {
    const [y, mo, da] = s.d.split('-').map(Number);
    const start = new Date(y, mo - 1, da, Math.floor(s.start / 60), s.start % 60, 0);
    return new Date(start.getTime() - minutes * 60 * 1000);
}

export async function syncLocalReminders(schedule: Schedulable, reminders: ReminderMap): Promise<string> {
    const chosen = schedule.sessions.filter((s) => reminders[sessionKey(s)] !== undefined);
    extraKeep = new Set(chosen.map(notifId));
    await cancelExcept(otherIds(schedule, 'rem'));
    if (chosen.length === 0) return '';
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return 'الإشعارات متاحةاش — فعّلها من إعدادات التطبيق في الموبايل.';
    const now = Date.now();
    const future = chosen
        .map((s) => ({ s, at: fireDate(s, reminders[sessionKey(s)]) }))
        .filter(({ at }) => at.getTime() > now + 60 * 1000);
    if (future.length > 0) {
        await LocalNotifications.schedule({
            notifications: future.map(({ s, at }) => ({
                id: notifId(s),
                title: `⏰ عندك حصة بعد ${toAr(reminders[sessionKey(s)])} ${minWord(reminders[sessionKey(s)])}`,
                body: `${s.name} · ${fmtTime(s.start)}${s.online ? ' (أونلاين)' : ''}`,
                schedule: { at, allowWhileIdle: true },
                smallIcon: 'ic_stat_notify',
            })),
        });
    }
    return `اتسجّل على موبايلك ${toAr(future.length)} تنبيه لحد ${toAr(schedule.lastDate)} ✅ التسجيل تم — وصولها في معادها بيعتمد على إعدادات البطارية.`;
}

export async function cancelLocalReminders(schedule: Schedulable): Promise<string> {
    extraKeep = new Set();
    await cancelExcept(otherIds(schedule, 'rem'));
    return 'اتمسحت تنبيهات الحصص — أسئلة قفل الحصة والتحصيل زي ما هي.';
}

/** إشعار بعد نهاية الحصة بخمس دقايق يسأل إيماد: بدأت ولا اتلغت؟ واتدفعت ولا لسه. */
function checkDate(s: RealSession): Date {
    const [y, mo, da] = s.d.split('-').map(Number);
    return new Date(y, mo - 1, da, Math.floor(s.end / 60), s.end % 60 + 5, 0);
}

export async function syncSessionChecks(schedule: Schedulable, state: SessionStateMap): Promise<void> {
    await cancelExcept(otherIds(schedule, 'chk'));
    const now = Date.now();
    const todo = schedule.sessions
        .filter((s) => { const v = state[sessionKey(s)]?.st; return v === undefined || v === 'running'; })
        .map((s) => ({ s, at: checkDate(s) }))
        .filter(({ at }) => at.getTime() > now + 30 * 1000 && at.getTime() < now + 21 * 24 * 3600 * 1000);
    if (todo.length === 0) return;
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;
    await LocalNotifications.schedule({
        notifications: todo.map(({ s, at }) => ({
            id: notifIdCheck(s),
            title: `خلصت حصة ${s.name}؟`,
            body: 'افتح البرنامج وسجّل: بدأت ولا اتلغت؟ واتدفعت ولا لسه 💰',
            schedule: { at, allowWhileIdle: true },
            smallIcon: 'ic_stat_notify',
        })),
    });
}

export async function cancelSessionChecks(schedule: Schedulable): Promise<void> {
    await cancelExcept(otherIds(schedule, 'chk'));
}

/** ميعاد إشعار التحصيل: ٣ ساعات بعد التسجيل/نهاية الحصة (أيهما أخر)، ولو هتيجي بعد ١٠ بالليل تتأجل لـ ١٠ الصبح. مرة واحدة بس. */
export function computeChaseAt(fromMs: number): Date {
    const at = new Date(fromMs + 3 * 3600 * 1000);
    const h = at.getHours();
    if (h >= 22) {
        at.setDate(at.getDate() + 1);
        at.setHours(10, 0, 0, 0);
    } else if (h < 8) {
        at.setHours(10, 0, 0, 0);
    }
    return at;
}

/** إشعار واحد لكل حصة بدأت ولسه متسجلتش مدفوعة — بيتلغي أول ما تتسجل مدفوعة أو تتلغي أو يتعملها تراجع. */
export async function syncPaymentChases(schedule: Schedulable, state: SessionStateMap): Promise<void> {
    await cancelExcept(otherIds(schedule, 'pay'));
    const now = Date.now();
    const todo = schedule.sessions
        .filter((s) => { const st = state[sessionKey(s)]; return st?.st === 'done' && st.paid !== true; })
        .map((s) => {
            const [y, mo, da] = s.d.split('-').map(Number);
            const endMs = new Date(y, mo - 1, da, Math.floor(s.end / 60), s.end % 60, 0).getTime();
            return { s, at: computeChaseAt(Math.max(now, endMs)) };
        })
        .filter(({ at }) => at.getTime() > now + 60 * 1000);
    if (todo.length === 0) return;
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;
    await LocalNotifications.schedule({
        notifications: todo.map(({ s, at }) => ({
            id: notifIdPay(s),
            title: `فلوس حصة ${s.name} لسه ما اتحصلتش 💰`,
            body: 'سجّلها مدفوعة من قفل الحصص لما تتحصل — الإشعار ده مرة واحدة بس.',
            schedule: { at, allowWhileIdle: true },
            smallIcon: 'ic_stat_notify',
        })),
    });
}
