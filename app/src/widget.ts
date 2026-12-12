// لقطة للودجت: الصلاة الجاية + حصص ٣ أيام + اللي ناقص في متابعتي. بتتكتب على الموبايل والودجت بيقراها.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { upcomingPrayers, prayerName, ibadaMissingToday, ibadaEnabled, cairoYMD } from './ibada';

const W = registerPlugin<{ save(o: { json: string }): Promise<void> }>('Er4Widget');
export type WSession = { d: string; name: string; start: number; end: number };

function cairoOffsetHours(y: number, m: number, d: number): number {
    const t = new Date(Date.UTC(y, m - 1, d, 12));
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t);
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - t.getTime()) / 3600000;
}
const sessionMs = (d: string, mins: number): number => {
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd) + mins * 60000 - cairoOffsetHours(y, m, dd) * 3600000;
};
const WD = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

export const widgetAvailable = (): boolean => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export async function pushWidget(sessions: WSession[]): Promise<void> {
    if (!widgetAvailable()) return;
    try {
        const now = Date.now();
        const { y, m, d } = cairoYMD(now);
        const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const prayers = upcomingPrayers(now - 60000, 3).map((x) => ({ n: prayerName(x.key), t: x.at }));
        const lessons = sessions
            .map((s) => ({ s: sessionMs(s.d, s.start), e: sessionMs(s.d, s.end), n: s.name, w: WD[new Date(`${s.d}T12:00:00Z`).getUTCDay()] }))
            .filter((x) => x.e > now && x.s < now + 3 * 86400000)
            .sort((a, b) => a.s - b.s)
            .slice(0, 12);
        const missing = ibadaEnabled() ? ibadaMissingToday() : [];
        const SHORT: Record<string, string> = { 'أذكار الصباح': 'صباح', 'أذكار المساء': 'مساء', 'ورد القرآن': 'قرآن', 'التسبيح': 'تسبيح' };
        const short = missing.map((x) => SHORT[x] ?? x);
        await W.save({ json: JSON.stringify({ at: now, day, prayers, lessons, missing, short }) });
    } catch { /* non-fatal */ }
}
