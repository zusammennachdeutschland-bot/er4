/**
 * Native (Capacitor) layer: offline local reminders.
 * Emad controls each reminder himself: per session he toggles the bell and
 * picks how many minutes before the session the reminder fires. Choices live
 * in localStorage ('er4.reminders.map', sessionKey -> minutes) and are
 * scheduled ON the device, so they fire with no network. Re-synced on every
 * app open and on every change while reminders exist.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, Weekday } from '@capacitor/local-notifications';
import { MORNING, EVENING } from './adhkar';

export const isNative = Capacitor.isNativePlatform();

type RealSession = { d: string; name: string; start: number; end: number; online?: boolean };
export type Schedulable = { lastDate: string; sessions: RealSession[] };
/** sessionKey -> minutes before the session. Absent key = no reminder. */
export type ReminderMap = Record<string, number>;

export const sessionKey = (s: Pick<RealSession, 'd' | 'name' | 'start'>): string => `${s.d}|${s.name}|${s.start}`;

/** Per-session close-out state: did it happen, was it paid. Keyed by sessionKey. */
export type SessionStateMap = Record<string, { st?: 'done' | 'cancelled' | 'running'; paid?: boolean; zoom?: string; call?: string }>;

const toAr = (n: number | string) => String(n); // أرقام لاتينية زي باقي التطبيق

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
let duaActive = false; // dua ids must survive the other syncs, which replace extraKeep
/** adhan alert ids (8900000+), kept alive across the other syncs; set from the stored switch at load and by the عبادة tab. */
export const ADHAN_BASE = 8900000, ADHAN_N = 64;
let adhanActive = (() => { try { return localStorage.getItem('er4.adhan.on') === 'true'; } catch { return false; } })();
export const setAdhanActive = (v: boolean) => { adhanActive = v; };
function otherIds(schedule: Schedulable, mine: 'rem' | 'chk' | 'pay'): Set<number> {
    const out = new Set<number>(extraKeep);
    if (duaActive) for (let i = 0; i < 288; i++) out.add(8800000 + i);
    if (adhanActive) for (let i = 0; i < ADHAN_N; i++) out.add(ADHAN_BASE + i);
    for (let i = 0; i < HW_N; i++) out.add(HW_BASE + i);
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

/** تذكير بالواجب اللي اتكتب في التقرير — إشعار واحد لكل طالب في التقرير، في الوقت اللي تختاره. */
export async function scheduleHomeworkReminder(items: { name: string; text: string }[], at: Date): Promise<string> {
    if (!isNative) return 'التذكير ده بيشتغل على الموبايل.';
    if (!items.length || isNaN(at.getTime())) return '';
    const perm = await LocalNotifications.requestPermissions().catch(() => null);
    if (!perm || perm.display !== 'granted') return 'الإشعارات متاحةاش — فعّلها من إعدادات التطبيق في الموبايل.';
    const ids = Array.from({ length: HW_N }, (_, i) => HW_BASE + i);
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => undefined);
    if (at.getTime() <= Date.now() + 30000) return 'اختار وقت بعد دلوقتي.';
    await LocalNotifications.schedule({
        notifications: items.slice(0, HW_N).map((it, i) => ({
            id: HW_BASE + i,
            title: `📝 تذكير بالواجب — ${it.name}`,
            body: it.text.slice(0, 180),
            schedule: { at, allowWhileIdle: true },
            smallIcon: 'ic_stat_notify',
        })),
    });
    return 'اتسجّل التذكير على موبايلك ✅';
}

export async function cancelLocalReminders(schedule: Schedulable): Promise<string> {
    extraKeep = new Set();
    await cancelExcept(otherIds(schedule, 'rem'));
    return 'اتمسحت تنبيهات الحصص — أسئلة قفل الحصة والتحصيل زي ما هي.';
}

/** إشعار بعد نهاية الحصة بخمس دقايق يسأل عماد: بدأت ولا اتلغت؟ واتدفعت ولا لسه. */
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

/** منبّه سورة الكهف: كل جمعة ٩ الصبح، مرة واحدة في الأسبوع وثابت على الجهاز. */
const KAHF_ID = 2147000050;
export async function syncKahf(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;
        const pending = await LocalNotifications.getPending();
        if ((pending.notifications ?? []).some((n) => n.id === KAHF_ID)) return;
        await LocalNotifications.schedule({ notifications: [{
            id: KAHF_ID,
            title: '📖 سورة الكهف',
            body: 'النهاردة الجمعة — ما تنساش تقرا سورة الكهف.',
            channelId: 'dua',
            smallIcon: 'ic_stat_notify',
            schedule: { on: { weekday: Weekday.Friday, hour: 9, minute: 0 }, repeats: true, allowWhileIdle: true },
        }] });
    } catch { /* non-fatal */ }
}

/** اختبار: بيطلب الإذن لو لازم وبيبعت إشعار بعد ٧ ثواني، وبيرجّع حالة الإذن بالعربي. */
export async function testNotification(): Promise<string> {
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return 'الإشعارات مقفولة للتطبيق. افتح إعدادات الموبايل ← التطبيقات ← ER4 ← الإشعارات وفعّلها، وبعدها جرّب تاني.';
    await LocalNotifications.schedule({ notifications: [{ id: 2147000001, title: '🔔 اختبار الإشعارات', body: 'لو شفت الرسالة دي، الإشعارات شغالة.', schedule: { at: new Date(Date.now() + 7000), allowWhileIdle: true }, smallIcon: 'ic_stat_notify' }] });
    let extra = '';
    try { const ex = await (LocalNotifications as unknown as { checkExactNotificationSetting?: () => Promise<{ exact_alarm: string }> }).checkExactNotificationSetting?.(); if (ex && ex.exact_alarm !== 'granted') extra = ' التنبيهات الدقيقة مش مفعّلة (إعدادات ← التطبيقات ← ER4 ← تنبيهات ومنبهات)، فالتنبيه ممكن يتأخر دقايق.'; } catch { /* non-fatal */ }
    return 'الإذن شغال. استنى حوالي ٧ ثواني (اقفل الشاشة أو اطلع للرئيسية) وهيجيلك إشعار.' + extra;
}

// Dua reminder every 5 minutes (device setting, off by default). Schedules the next 24 hours, skipping 23:00 to 07:00; re-run on every app open.
/** أدعية مشهورة من القرآن والسنة، بنصّها وأصلها. الكارت بيعرض النص والمصدر. */
export type Dua = { t: string; s: string; v?: string };
export const DUAS: Dua[] = [
    { t: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ', s: 'سيد الاستغفار · البخاري ٦٣٠٦' },
    { t: 'لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَالْأَرْضِ، رَبُّ الْعَرْشِ الْعَظِيمِ', s: 'دعاء الكرب · البخاري ٦٣٤٥' },
    { t: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْجُبْنِ وَالْبُخْلِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ', s: 'الهم والحزن · البخاري ٦٣٦٩' },
    { t: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي، وَاحْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي وَعَنْ يَمِينِي وَعَنْ شِمَالِي وَمِنْ فَوْقِي، وَأَعُوذُ بِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي', s: 'العفو والعافية · ابن ماجه ٣٨٧١' },
    { t: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى', s: 'مسلم ٢٧٢١' },
    { t: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ', s: 'الترمذي ٣٥٢٢' },
    { t: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ كَرِيمٌ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي', s: 'الترمذي ٣٥١٣' },
    { t: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', s: 'أبو داود ١٥٢٢', v: 'ad59' },
    { t: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', s: 'ابن ماجه ٩٢٥' },
    { t: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ زَوَالِ نِعْمَتِكَ، وَتَحَوُّلِ عَافِيَتِكَ، وَفُجَاءَةِ نِقْمَتِكَ، وَجَمِيعِ سَخَطِكَ', s: 'مسلم ٢٧٣٩' },
    { t: 'اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ', s: 'دعوات المكروب · أبو داود ٥٠٩٠' },
    { t: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ', s: 'أبو داود ٥٠٩٠' },
    { t: 'أَذْهِبِ الْبَاسَ رَبَّ النَّاسِ، اشْفِ وَأَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا', s: 'البخاري ٥٦٧٥' },
    { t: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ', s: 'الصلاة على النبي · البخاري ٣٣٧٠' },
    { t: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', s: 'البقرة ٢٠١', v: 'ad235' },
    { t: 'رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ', s: 'البقرة ١٢٧' },
    { t: 'رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَثَبِّتْ أَقْدَامَنَا وَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ', s: 'البقرة ٢٥٠' },
    { t: 'رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا، رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا، رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ، وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا، أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ', s: 'البقرة ٢٨٦' },
    { t: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ', s: 'آل عمران ٨' },
    { t: 'رَبَّنَا اغْفِرْ لَنَا ذُنُوبَنَا وَإِسْرَافَنَا فِي أَمْرِنَا وَثَبِّتْ أَقْدَامَنَا وَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ', s: 'آل عمران ١٤٧' },
    { t: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', s: 'آل عمران ١٧٣' },
    { t: 'رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ', s: 'الأعراف ٢٣' },
    { t: 'رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ', s: 'إبراهيم ٤١' },
    { t: 'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي', s: 'طه ٢٥-٢٦' },
    { t: 'رَبِّ زِدْنِي عِلْمًا', s: 'طه ١١٤', v: 'q020114' },
    { t: 'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ', s: 'الأنبياء ٨٧' },
    { t: 'رَبِّ اغْفِرْ وَارْحَمْ وَأَنْتَ خَيْرُ الرَّاحِمِينَ', s: 'المؤمنون ١١٨' },
    { t: 'رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا', s: 'الفرقان ٧٤', v: 'q025074' },
];
export const ADHKAR10: string[] = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'لَا إِلَٰهَ إِلَّا اللَّهُ', 'اللَّهُ أَكْبَرُ', 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'أَسْتَغْفِرُ اللَّهَ', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'حَسْبِيَ اللَّهُ وَنِعْمَ الْوَكِيلُ', 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ', 'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَٰهَ إِلَّا اللَّهُ وَاللَّهُ أَكْبَرُ'];
export const ADHKAR_PLUS: string[] = ['اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ ﷺ', 'اللَّهُمَّ اشْفِ وَالِدَيَّ شِفَاءً عَاجِلًا لَا يُغَادِرُ سَقَمًا', 'اللَّهُمَّ اغْفِرْ لِي ذَنْبِي وَيَسِّرْ لِي أَمْرِي وَبَارِكْ لِي فِي رِزْقِي وَوَسِّعْ لِي دَارِي'];
export const DUAS10: { t: string; s?: string; v?: string }[] = [
    { t: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', s: 'البقرة ٢٠١' },
    { t: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى', s: 'مسلم ٢٧٢١' },
    { t: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ', s: 'الترمذي ٣٥٢٢' },
    { t: 'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي', s: 'طه ٢٥ - ٢٦', v: 'q020025' },
    { t: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', s: 'أبو داود ١٥٢٢' },
    { t: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ' },
    { t: 'رَبِّ زِدْنِي عِلْمًا', s: 'طه ١١٤' },
    { t: 'رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا', s: 'الفرقان ٧٤' },
    { t: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي', s: 'الترمذي ٣٥١٣' },
    { t: 'اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ' },
];

const SALAWAT: { t: string; v: string }[] = [
    { t: ADHKAR_PLUS[0], v: 'dv_sal1' },
    { t: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ', v: 'dv_sal2' },
    { t: 'اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ', v: 'dv_sal3' },
];
/** ذِكر قصير، وحمد، وتسبيح — الكارت بيدوّر بينهم مع الأدعية والصلاة على النبي ودعاء الوالدين. */
const ZIKR_SHORT: string[] = [
    'سُبْحَانَ اللَّهِ',
    'الْحَمْدُ لِلَّهِ',
    'لَا إِلَٰهَ إِلَّا اللَّهُ',
    'اللَّهُ أَكْبَرُ',
    'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    'اللَّهُ أَكْبَرُ كَبِيرًا، وَالْحَمْدُ لِلَّهِ كَثِيرًا، وَسُبْحَانَ اللَّهِ بُكْرَةً وَأَصِيلًا',
];
const HAMD_SHORT: string[] = [
    'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
    'الْحَمْدُ لِلَّهِ عَلَى كُلِّ حَالٍ',
    'اللَّهُمَّ لَكَ الْحَمْدُ كَمَا يَنْبَغِي لِجَلَالِ وَجْهِكَ وَعَظِيمِ سُلْطَانِكَ',
    'الْحَمْدُ لِلَّهِ الَّذِي بِنِعْمَتِهِ تَتِمُّ الصَّالِحَاتُ',
    'اللَّهُمَّ لَكَ الْحَمْدُ، أَنْتَ نُورُ السَّمَاوَاتِ وَالْأَرْضِ',
];
const TASBIH_SHORT: string[] = [
    'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَٰهَ إِلَّا اللَّهُ وَاللَّهُ أَكْبَرُ',
    'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
    'سُبْحَانَ اللَّهِ ذِي الْجَلَالِ وَالْإِكْرَامِ',
];
/** آيات قصيرة معروفة بتدخل الدورة زي بقية الأنواع (النص من مصحف التطبيق نفسه، مفيش كتابة يدوية). */
const AYAH_PICKS: [number, number][] = [[2, 152], [3, 139], [94, 5], [94, 6], [29, 69], [13, 28], [51, 56]];
let AYAT: { t: string; s: string }[] = [];
let cardCache: { t: string; s: string; v: string }[] | null = null;
/** ترتيب الأنواع في الدورة: مفيش نوعين من نفس النوع ورا بعض، ومفيش نفس النص مرتين ورا بعض. */
const CARD_ORDER = ['zikr', 'dua', 'tasbih', 'hamd', 'ayah', 'salat', 'zikr', 'dua', 'hamd', 'ayah', 'tasbih', 'parents', 'zikr', 'dua', 'tasbih', 'hamd', 'ayah', 'salat'] as const;
const AR_D = '٠١٢٣٤٥٦٧٨٩';
const arDigits = (n: number): string => String(n).replace(/\d/g, (d) => AR_D[Number(d)]);
/** بيقرا مصحف التطبيق مرة واحدة ويسحب الآيات اللي في الدورة. */
export async function ensureAyat(): Promise<void> {
    if (AYAT.length > 0) return;
    try {
        const m = await import('./quran.json');
        const q = (m as unknown as { default: { sn: string[]; p: [number, number, string][][] } }).default;
        const out: { t: string; s: string }[] = [];
        for (const [sn, an] of AYAH_PICKS) {
            for (const page of q.p) {
                const hit = page.find((x) => x[0] === sn && x[1] === an);
                if (hit) { out.push({ t: hit[2], s: `${q.sn[sn - 1]} ${arDigits(an)}` }); break; }
            }
        }
        if (out.length > 0) { AYAT = out; cardCache = null; }
    } catch { /* من غير آيات الدورة بتشتغل عادي */ }
}
/** دورة الكارت: أنواع متبدّلة، ومفيش نص متكرر ورا بعضه. */
function cards(): { t: string; s: string; v: string }[] {
    if (cardCache) return cardCache;
    const pools: Record<string, { t: string; s: string; v?: string }[]> = {
        zikr: ZIKR_SHORT.map((t) => ({ t, s: '' })),
        hamd: HAMD_SHORT.map((t) => ({ t, s: '' })),
        tasbih: TASBIH_SHORT.map((t) => ({ t, s: '' })),
        dua: DUAS.map((d) => ({ t: d.t, s: d.s })),
        ayah: AYAT.length > 0 ? AYAT.map((a) => ({ t: a.t, s: a.s })) : DUAS.slice(0, 4).map((d) => ({ t: d.t, s: d.s })),
        salat: SALAWAT.map((w) => ({ t: w.t, s: '', v: '' })),
        parents: [{ t: ADHKAR_PLUS[1], s: '', v: 'dv_parents' }],
    };
    const at: Record<string, number> = {};
    const out: { t: string; s: string; v: string }[] = [];
    for (let round = 0; round < 4; round++) {
        for (const k of CARD_ORDER) {
            const pool = pools[k];
            if (!pool || pool.length === 0) continue;
            at[k] = ((at[k] ?? -1) + 1) % pool.length;
            const c = pool[at[k]];
            if (out.length > 0 && out[out.length - 1].t === c.t) continue; // مفيش تكرار ورا بعض
            out.push({ t: c.t, s: c.s, v: c.v ?? '' });
        }
    }
    cardCache = out;
    return out;
}
/** نص الكارت رقم i في الدورة (بيتلف على الأول لما يخلص). */
export const dhikrCard = (i: number): { t: string; s: string; v: string } => {
    const list = cards();
    return list[((i % list.length) + list.length) % list.length];
};
/** كل قد إيه بيتغيّر الكارت: ٥ أو ١٠ أو ١٥ دقيقة (نفس إعداد التنبيه). */
/** إيقاع واحد للدورة كلها: ٥ أو ١٠ أو ١٥ أو ٣٠ دقيقة، والافتراضي ١٠. */
export const ROT_MINUTES = [5, 10, 15, 30];
export const rotMinutes = (): number => {
    try {
        const raw = String(localStorage.getItem('er4.rot.min') ?? '10').replace(/"/g, '');
        const v = Number(raw);
        return ROT_MINUTES.includes(v) ? v : 10;
    } catch { return 10; }
};
export const duaIntervalMs = (): number => rotMinutes() * 60000;
export const duaAt = (ms: number): Dua => { const list = cards(); return list[Math.round(ms / duaIntervalMs()) % list.length]; };
const DUA_BASE = 8800000, DUA_N = 288;
const HW_BASE = 2150000000, HW_N = 40;
type DuaNative = { slot?(o: { minutes: number }): Promise<unknown>; quiet?(o: { on: boolean; minutes?: number }): Promise<{ on?: boolean; left?: number }>; quietStatus?(): Promise<{ on?: boolean; left?: number }>; salawatTest?(): Promise<{ ok?: boolean }>; start(o: { duas: string[]; srcs?: string[]; voices?: string[]; m?: string[]; e?: string[]; madhv?: string[]; eadhv?: string[]; fajr?: number; asr?: number }): Promise<unknown>; stop(): Promise<unknown>; status(): Promise<{ on: boolean; next: number; fired: number }>; salawat?(o: { on: boolean }): Promise<unknown>; window?(o: { from: number; to: number }): Promise<unknown> };
const DuaN = registerPlugin<DuaNative>('Dua');
type AdhAudioNative = { play(o: { clips: string[] }): Promise<unknown>; stop(): Promise<unknown>; speak(o: { text: string }): Promise<{ started?: boolean }>; hasArabic?(): Promise<{ ar?: boolean }>; setPlay?(o: { url: string; set: string }): Promise<{ started?: boolean }>; setStop?(): Promise<unknown>; setStatus?(): Promise<{ playing?: boolean; pos?: number; set?: string }>; addListener(e: 'ended', cb: () => void): Promise<{ remove: () => void }> };
const AdhAudio = registerPlugin<AdhAudioNative>('AdhkarAudio');

// كارت الأذكار العايم (أذكار الصباح/المساء): بيطلع في ميعاد الفجر والعصر وبيفضل لحد ما يتدوس عليه.
type AdhNative = {
    setData(o: { m: string; e: string }): Promise<void>;
    schedule(o: { on: boolean; fajr: number; asr: number }): Promise<void>;
    show(o: { which: string; at: number }): Promise<void>;
    hide(): Promise<void>;
    pendingOpen(): Promise<{ set: string; at: number }>;
};
const AdhN = registerPlugin<AdhNative>('Adhkar');
export const hasAdhOverlay = (): boolean => isNative && Capacitor.isPluginAvailable('Adhkar');
const packAdh = (items: { t: string; n: number; a?: string }[]): string =>
    items.map((d) => [d.t, String(d.n), d.a ?? ''].join('\u0002')).join('\u0001');
export async function syncAdhOverlay(on: boolean, fajrMs: number, asrMs: number): Promise<void> {
    if (!hasAdhOverlay()) return;
    await AdhN.setData({ m: packAdh(MORNING), e: packAdh(EVENING) }).catch(() => undefined);
    await AdhN.schedule({ on, fajr: fajrMs, asr: asrMs }).catch(() => undefined);
}
/** زرار التجربة: بيطلع شريط الأذكار فوراً، وبيرجع لو الإذن ناقص. */
export async function adhOverlayTest(): Promise<{ shown: boolean; overlay: boolean } | null> {
    if (!hasAdhOverlay()) return null;
    const p = AdhN as unknown as { test?: () => Promise<{ shown?: boolean; overlay?: boolean }> };
    if (typeof p.test !== 'function') return null;
    try { const r = await p.test(); return { shown: !!r?.shown, overlay: !!r?.overlay }; } catch { return null; }
}
/** اسم الصوت العربي اللي المحرك بيستخدمه فعلاً — بيتعرض تحت زرار التجربة. */
export async function adhVoiceName(): Promise<string> {
    const p = AdhN as unknown as { voice?: () => Promise<{ name?: string }> };
    if (typeof p.voice !== 'function') return '';
    try { const r = await p.voice(); return String(r?.name ?? ''); } catch { return ''; }
}

/** حالة الأذون من ناحية الموبايل نفسه. */
export async function adhOverlayStatus(): Promise<{ overlay: boolean; notif: boolean; exact: boolean } | null> {
    if (!hasAdhOverlay()) return null;
    const p = AdhN as unknown as { status?: () => Promise<{ overlay?: boolean; notif?: boolean; exact?: boolean }> };
    if (typeof p.status !== 'function') return null;
    try { const r = await p.status(); return { overlay: !!r?.overlay, notif: !!r?.notif, exact: !!r?.exact }; } catch { return null; }
}
export async function previewAdhOverlay(which: 'm' | 'e'): Promise<void> {
    if (!hasAdhOverlay()) return;
    await AdhN.show({ which, at: 0 }).catch(() => undefined);
}
export async function pendingAdhOpen(): Promise<{ set: string; at: number } | null> {
    if (!hasAdhOverlay()) return null;
    try {
        const r = await AdhN.pendingOpen();
        if (r && (r.set === 'm' || r.set === 'e')) return { set: r.set, at: Math.max(0, r.at | 0) };
    } catch { /* ignore */ }
    return null;
}
/** صوت الأذكار: نفس مشغّل الصلاة على النبي ونفس قناة الصوت، بس جوه التطبيق من غير إشعار. */
export const hasAdhAudio = (): boolean => isNative && Capacitor.isPluginAvailable('AdhkarAudio');
export async function playAdhkarAudio(clips: string[]): Promise<void> {
    if (!hasAdhAudio() || !clips.length) return;
    await AdhAudio.play({ clips }).catch(() => undefined);
}
/** مقطع أذكار من السيرفر (بيتحفظ على الجهاز أول مرة) — بيتشغّل في الخدمة الأمامية عشان يكمل والشاشة مقفولة. */
export async function playAdhkarRemote(url: string, cache: string, title?: string): Promise<boolean> {
    if (!hasAdhAudio()) return false;
    const p = AdhAudio as unknown as { playRemote?: (o: { url: string; cache: string; title?: string }) => Promise<{ started?: boolean }> };
    if (typeof p.playRemote !== 'function') return false;
    try { const r = await p.playRemote({ url, cache, ...(title ? { title } : {}) }); return !!r?.started; } catch { return false; }
}
export async function stopAdhkarAudio(): Promise<void> {
    if (!hasAdhAudio()) return;
    await AdhAudio.stop().catch(() => undefined);
}
/** هل الموبايل فيه صوت عربي؟ null يعني الـ APK ده قديم ومفيهوش الفحص. */
export async function adhArabicVoice(): Promise<boolean | null> {
    if (!hasAdhAudio()) return null;
    const p = AdhAudio as unknown as { hasArabic?: () => Promise<{ ar?: boolean }> };
    if (typeof p.hasArabic !== 'function') return null;
    try { const r = await p.hasArabic(); return !!r?.ar; } catch { return null; }
}
/** قراية الذكر بصوت جوجل اللي في الموبايل (من غير تسجيل). false يعني مفيش صوت عربي فمنقراش. */
export async function speakAdhkar(text: string): Promise<boolean> {
    if (!hasAdhAudio() || !text || !text.trim()) return false;
    try { const r = await AdhAudio.speak({ text }); return !!r?.started; } catch { return false; }
}
/** تشغيل الطقم كله في الخلفية من الخدمة الأمامية (APK جديد بس). */
export const hasAdhSet = (): boolean => hasAdhAudio() && typeof (AdhAudio as unknown as { setPlay?: unknown }).setPlay === 'function';
export async function playAdhSet(url: string, set: string, cache?: string): Promise<boolean> {
    const p = AdhAudio as unknown as { setPlay?: (o: { url: string; set: string; cache?: string }) => Promise<{ started?: boolean }> };
    if (!p.setPlay) return false;
    try { const r = await p.setPlay({ url, set, cache }); return !!r?.started; } catch { return false; }
}
export async function stopAdhSet(): Promise<void> {
    const p = AdhAudio as unknown as { setStop?: () => Promise<unknown> };
    try { await p.setStop?.(); } catch { /* ignore */ }
}
export async function adhSetStatus(): Promise<{ playing: boolean; pos: number; set: string } | null> {
    const p = AdhAudio as unknown as { setStatus?: () => Promise<{ playing?: boolean; pos?: number; set?: string }> };
    if (!p.setStatus) return null;
    try { const r = await p.setStatus(); return { playing: !!r?.playing, pos: r?.pos ?? 0, set: r?.set ?? '' }; } catch { return null; }
}
export function onAdhkarAudioEnded(cb: () => void): () => void {
    if (!hasAdhAudio()) return () => undefined;
    const h = AdhAudio.addListener('ended', cb);
    return () => { h.then((x) => x.remove()).catch(() => undefined); };
}
/** The alarm-clock plugin only exists in the APK built from 1.14.90-dua on; older installs (e.g. Boda's) keep the notification fallback below. */
export const hasDuaNative = (): boolean => isNative && Capacitor.isPluginAvailable('Dua');
/** نافذة ظهور الكروت: من ساعة لساعة، والافتراضي ٠٧:٠٠ - ٢٣:٠٠. */
export const WIN_FROM_DEFAULT = 7 * 60, WIN_TO_DEFAULT = 23 * 60;
const winNum = (key: string, def: number): number => {
    try { const v = Number(String(localStorage.getItem(key) ?? def).replace(/"/g, '')); return v >= 0 && v < 1440 ? v : def; } catch { return def; }
};
export const winFrom = (): number => winNum('er4.win.from', WIN_FROM_DEFAULT);
export const winTo = (): number => winNum('er4.win.to', WIN_TO_DEFAULT);
/** بيحفظ النافذة في الجهاز ويظبط منبه الكارت عليها على طول. */
export async function duaWindow(from: number, to: number): Promise<void> {
    const f = Math.max(0, Math.min(1439, Math.round(from)));
    const t = Math.max(0, Math.min(1439, Math.round(to)));
    try { localStorage.setItem('er4.win.from', String(f)); localStorage.setItem('er4.win.to', String(t)); } catch { /* ignore */ }
    if (!hasDuaNative()) return;
    try { await (DuaN as unknown as { window?: (o: { from: number; to: number }) => Promise<unknown> }).window?.({ from: f, to: t }); } catch { /* older installs */ }
}

export async function syncDua(on: boolean, win?: { fajr: number; asr: number }): Promise<void> {
    if (!isNative) return;
    const ids = Array.from({ length: DUA_N }, (_, i) => DUA_BASE + i);
    if (hasDuaNative()) {
        duaActive = false;
        await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => undefined);
        if (on) { await LocalNotifications.requestPermissions().catch(() => undefined); await DuaN.start({
            duas: cards().map((d) => d.t),
            srcs: cards().map((d) => d.s), voices: cards().map((d) => d.v),
            m: MORNING.map((x) => x.t), e: EVENING.map((x) => x.t),
            madhv: MORNING.map((x) => x.a ?? ''), eadhv: EVENING.map((x) => x.a ?? ''),
            fajr: win?.fajr ?? -1, asr: win?.asr ?? -1,
        }).catch(() => undefined); } else await DuaN.stop().catch(() => undefined);
        return;
    }
    duaActive = on;
    if (!on) { ids.forEach((i) => extraKeep.delete(i)); await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => undefined); return; }
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;
    try { await LocalNotifications.createChannel({ id: 'dua', name: 'الأدعية', description: 'تذكير بالأدعية', importance: 5, visibility: 1, vibration: true }); } catch { /* older Android */ }
    const now = Date.now(), notifications = [];
    for (let i = 0; i < DUA_N; i++) {
        const at = new Date(Math.ceil((now + 60000) / 300000) * 300000 + i * 300000);
        const h = at.getHours();
        if (h >= 23 || h < 7) continue;
        notifications.push({ id: DUA_BASE + i, title: '🤍 دعاء', channelId: 'dua', body: duaAt(at.getTime()).t, schedule: { at, allowWhileIdle: true }, smallIcon: 'ic_stat_notify' });
    }
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => undefined);
    if (notifications.length) await LocalNotifications.schedule({ notifications });
}

/** الصلاة على النبي كل ١٠ دقايق بصوت: منبه مستقل في الموبايل، بيفضل شغال والتطبيق مقفول. */
/** وضع الهدوء: بيوقف كروت الأذكار والدعاء والصلاة على النبي وصوتها، وبيرجع لوحده بعد ٣٠ دقيقة. */
export async function setQuiet(on: boolean, minutes = 30): Promise<{ on: boolean; left: number }> {
    const p = DuaN as unknown as { quiet?: (o: { on: boolean; minutes?: number }) => Promise<{ on?: boolean; left?: number }> };
    if (!p.quiet) return { on: false, left: 0 };
    try { const r = await p.quiet({ on, minutes }); return { on: !!r?.on, left: r?.left ?? 0 }; } catch { return { on: false, left: 0 }; }
}
export async function quietStatus(): Promise<{ on: boolean; left: number }> {
    const p = DuaN as unknown as { quietStatus?: () => Promise<{ on?: boolean; left?: number }> };
    if (!p.quietStatus) return { on: false, left: 0 };
    try { const r = await p.quietStatus(); return { on: !!r?.on, left: r?.left ?? 0 }; } catch { return { on: false, left: 0 }; }
}

/** زرار التجربة: بيشغّل نفس التسجيل ونفس قناة صوت المنبه اللي بيطلع في الميعاد. */
export async function salawatTest(): Promise<boolean> {
    if (!hasDuaNative()) return false;
    const p = DuaN as unknown as { salawatTest?: () => Promise<{ ok?: boolean }> };
    if (typeof p.salawatTest !== 'function') return false;
    try { const r = await p.salawatTest(); return !!r?.ok; } catch { return false; }
}

export async function syncSalawat(on: boolean, minutes = 10): Promise<void> {
    if (!hasDuaNative()) return;
    const p = DuaN as unknown as { salawat?: (o: { on: boolean; minutes?: number }) => Promise<unknown> };
    if (typeof p.salawat !== 'function') return;
    if (on) await LocalNotifications.requestPermissions().catch(() => undefined);
    try { await p.salawat({ on, minutes }); } catch { /* ignore */ }
}

/** الإشعار الثابت للصلاة: الصلاة الجاية ووقتها والوقت الباقي، وبيتحدّث لوحده. */
export async function syncPrayerOngoing(on: boolean, times: { fajr: number; dhuhr: number; asr: number; maghrib: number; isha: number }): Promise<void> {
    if (!hasDuaNative()) return;
    const p = DuaN as unknown as { prayerOngoing?: (o: { on: boolean; fajr: number; dhuhr: number; asr: number; maghrib: number; isha: number }) => Promise<unknown> };
    if (typeof p.prayerOngoing !== 'function') return;
    try { await p.prayerOngoing({ on, ...times }); } catch { /* ignore */ }
}

/** منبه السحور: قبل الفجر بالمدة اللي اختارها، وميعاد الفجر بالدقايق من نص الليل. */
export async function syncSuhoor(on: boolean, minutes: number, fajrMinute: number): Promise<void> {
    try { localStorage.setItem('er4.suhoor.on', on ? 'true' : 'false'); localStorage.setItem('er4.suhoor.min', String(minutes)); } catch { /* ignore */ }
    if (!hasDuaNative()) return;
    const p = DuaN as unknown as { suhoor?: (o: { on: boolean; minutes: number; fajr: number }) => Promise<unknown> };
    if (typeof p.suhoor !== 'function') return;
    try { await p.suhoor({ on, minutes, fajr: fajrMinute }); } catch { /* ignore */ }
}

/** فاصل كارت الدعاء: ٥/١٠/١٥ دقيقة، وبيتعاد الجدول فورًا. */
export async function duaSlot(minutes: number): Promise<void> {
    try { localStorage.setItem('er4.dua.min', String(minutes)); } catch { /* ignore */ }
    if (!hasDuaNative()) return;
    const p = DuaN as unknown as { slot?: (o: { minutes: number }) => Promise<unknown> };
    if (typeof p.slot !== 'function') return;
    try { await p.slot({ minutes }); } catch { /* ignore */ }
}

type AyahStatus = { on: boolean; index: number; khatmas: number; read?: number; readDay?: number; pages?: number; doneToday?: number[] };
type AyahNative = { start(): Promise<AyahStatus>; stop(): Promise<unknown>; status(): Promise<AyahStatus>; pageDone?(o: { page: number }): Promise<unknown>; khatma?(): Promise<unknown>; seek?(o: { surah: number; ayah: number }): Promise<unknown>; resetCounter?(): Promise<unknown>; overlay(): Promise<{ granted: boolean }>; openOverlaySettings(): Promise<void>; battery(): Promise<{ ignoring: boolean }>; openBatterySettings(): Promise<void> };
const AyahN = registerPlugin<AyahNative>('Ayah');
/** آية على شاشة القفل بتحتاج الـ APK الجديد؛ النسخ القديمة مش هتلاقي الplugin فبتتجاهله. */
const FAKE_NATIVE = String(import.meta.env.VITE_FAKE_NATIVE ?? '') === '1'; // للتصوير في المتصفح بس، مش بيتظبط في أي بناء حقيقي
export const hasAyahNative = (): boolean => (isNative && Capacitor.isPluginAvailable('Ayah')) || FAKE_NATIVE;
/** تقدّم القراءة من كارت الآية: آيات النهاردة، الإجمالي، وصفحات خلصت النهاردة. */
export type AyahProgress = { day: number; total: number; pages: number; doneToday: number[] };
export async function ayahProgress(): Promise<AyahProgress> {
    if (!hasAyahNative()) return { day: 0, total: 0, pages: 0, doneToday: [] };
    try {
        const st = await AyahN.status();
        return { day: st.readDay ?? 0, total: st.read ?? 0, pages: st.pages ?? 0, doneToday: st.doneToday ?? [] };
    } catch { return { day: 0, total: 0, pages: 0, doneToday: [] }; }
}

/** قسم القرآن علّم صفحة «خلصت»: آيات الصفحة تتسجل في العدّاد (اللي اتسجل قبل كده مابيتعدّش تاني). */
export async function ayahPageDone(page: number): Promise<void> {
    if (!hasAyahNative() || !(page >= 1 && page <= 604)) return;
    try { await AyahN.pageDone?.({ page }); } catch { /* ignore */ }
}
/** الموبايل فيه خدمات جوجل؟ (زرار جوجل بيحتاجها). */
const EnvN = registerPlugin<{ playServices(): Promise<{ ok: boolean }>; netType?(): Promise<{ type?: string }> }>('Er4Env');
export async function playServicesOk(): Promise<boolean> {
    if (!isNative) return false;
    try { const r = await EnvN.playServices(); return !!r.ok; } catch { return false; }
}

/** «ابدأ من آية»: الكارت يبدأ من الآية المختارة ويكمّل بالترتيب. مابيلمسش أي عدّاد. */
export async function ayahSeek(surah: number, ayah: number): Promise<boolean> {
    if (!hasAyahNative()) return false;
    try { await AyahN.seek?.({ surah, ayah }); return true; } catch { return false; }
}
/** تصفير عدّاد الآيات بس (النهاردة والكل). */
export async function ayahResetCounter(): Promise<void> {
    if (!hasAyahNative()) return;
    try { await AyahN.resetCounter?.(); } catch { /* ignore */ }
}

/** ختمة جديدة: عدّ الصفحات يبدأ من أول وجديد. */
export async function ayahKhatma(): Promise<void> {
    if (!hasAyahNative()) return;
    try { await AyahN.khatma?.(); } catch { /* ignore */ }
}

export async function syncAyah(on: boolean): Promise<void> {
    if (!hasAyahNative()) return;
    try {
        if (on) {
            await LocalNotifications.requestPermissions().catch(() => undefined);
            await AyahN.start();
            // الآية مالهاش مؤقت لوحدها: الإيقاع الموحّد هو اللي بيظهرها، وكمان بتطلع كل مرة الشاشة تولّع.
            const p = AyahN as unknown as { setInterval?: (o: { minutes: number }) => Promise<unknown> };
            try { await p.setInterval?.({ minutes: 0 }); } catch { /* older installs */ }
        }
        else await AyahN.stop();
    } catch { /* ignore */ }
}
export async function ayahOverlay(): Promise<boolean> {
    if (!hasAyahNative()) return false;
    try { return (await AyahN.overlay()).granted; } catch { return false; }
}
export async function ayahOpenOverlay(): Promise<void> {
    if (!hasAyahNative()) return;
    try { await AyahN.openOverlaySettings(); } catch { /* ignore */ }
}

/** نفس إذن الظهور فوق التطبيقات اللي بيحتاجه كارت الأذكار وآية القفل. */
export async function overlayAllowed(): Promise<boolean> {
    if (!isNative) return true;
    if (!hasAyahNative()) return true;
    return ayahOverlay();
}
export async function openOverlayPref(): Promise<void> {
    if (!isNative) return;
    if (hasAyahNative()) await ayahOpenOverlay();
}
export async function notifAllowed(): Promise<boolean> {
    if (!isNative) return true;
    try { const p = await LocalNotifications.checkPermissions(); return p.display === 'granted'; } catch { return true; }
}
export async function notifAsk(): Promise<void> {
    if (!isNative) return;
    try { await LocalNotifications.requestPermissions(); } catch { /* refused */ }
}
export async function exactAlarmAllowed(): Promise<boolean> {
    if (!isNative) return true;
    return duaExactOk();
}
export async function openExactAlarmPref(): Promise<void> {
    if (!isNative) return;
    await duaOpenExact();
}

export async function ayahBattery(): Promise<boolean> {
    if (!hasAyahNative()) return true;
    try { return (await AyahN.battery()).ignoring; } catch { return true; }
}
export async function ayahOpenBattery(): Promise<void> {
    if (!hasAyahNative()) return;
    try { await AyahN.openBatterySettings(); } catch { /* ignore */ }
}

export async function ayahStatus(): Promise<{ on: boolean; index: number; native: boolean }> {
    if (!hasAyahNative()) return { on: false, index: 0, native: false };
    try { const s = await AyahN.status(); return { on: s.on, index: s.index, native: true }; } catch { return { on: false, index: 0, native: false }; }
}

export async function duaExactOk(): Promise<boolean> {
    if (!isNative) return true;
    try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch { return true; }
}
export async function duaOpenExact(): Promise<void> {
    try { await LocalNotifications.changeExactNotificationSetting(); } catch { /* not available */ }
}

export async function duaStatus(): Promise<{ n: number; next: number; perm: string }> {
    if (!isNative) return { n: 0, next: 0, perm: 'web' };
    const perm = (await LocalNotifications.checkPermissions()).display;
    if (hasDuaNative()) { const s = await DuaN.status(); return { n: s.on ? -1 : 0, next: s.next, perm }; }
    const p = await LocalNotifications.getPending();
    const mine = p.notifications.filter((x) => x.id >= 8800000 && x.id < 8800288);
    const ts = mine.map((x) => (x.schedule?.at ? new Date(x.schedule.at as unknown as string).getTime() : 0)).filter(Boolean).sort((a, b) => a - b);
    return { n: mine.length, next: ts[0] || 0, perm };
}

// ---------- الباقة: التطبيق مينزّلش على بيانات الموبايل غير لما عماد يختار كده ----------
export type NetKind = 'wifi' | 'mobile' | 'other' | 'none' | 'unknown';
/** نوع الاتصال الحالي من أندرويد نفسه (مش من متصفح). */
export async function netType(): Promise<NetKind> {
    if (isNative) {
        try {
            const r = await EnvN.netType?.();
            const t = r?.type;
            if (t === 'wifi' || t === 'mobile' || t === 'other' || t === 'none') return t;
        } catch { /* نكمل على المتصفح */ }
    }
    const c = (navigator as unknown as { connection?: { type?: string } }).connection;
    const t = c?.type;
    if (t === 'wifi' || t === 'ethernet') return 'wifi';
    if (t === 'cellular') return 'mobile';
    if (t) return 'other';
    return 'unknown';
}
const WIFI_ONLY_KEY = 'er4.net.wifiOnly';
/** مينزّلش على الباقة (افتراضي شغال). عماد يقدر يطفي القيد من الشاشة. */
export const wifiOnlyOn = (): boolean => { try { return localStorage.getItem(WIFI_ONLY_KEY) !== '0'; } catch { return true; } };
export const setWifiOnly = (on: boolean): void => { try { localStorage.setItem(WIFI_ONLY_KEY, on ? '1' : '0'); } catch { /* ignore */ } };
/** هل مسموح ننزّل دلوقتي؟ force = عماد داس بنفسه «نزّل على الباقة». */
export async function netAllows(force = false): Promise<{ ok: boolean; net: NetKind }> {
    const net = await netType();
    if (net === 'none') return { ok: false, net };
    if (force || !wifiOnlyOn()) return { ok: true, net };
    return { ok: net !== 'mobile', net };
}
