// جدول المدرسة: حصص المدرسة بتاعة عماد النهاردة/طول الأسبوع، منفصلة عن مجموعات الدروس الخصوصية.
// كل خلية مفتاحها «اليوم-رقم الحصة»، وبتتحفظ على الجهاز مع باقي البيانات.
import { useState } from 'react';
import { Caption, FileButton, Group, Header, Ic } from './kit';
import { T, Tf } from './i18n';

export type SchoolLesson = { subject: string; klass: string; room?: string };
export type SchoolData = { periods?: { from: string; to: string }[]; lessons?: Record<string, SchoolLesson> };

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const DEFAULT_PERIODS = [
    { from: '08:00', to: '08:45' }, { from: '08:50', to: '09:35' }, { from: '09:45', to: '10:30' },
    { from: '10:40', to: '11:25' }, { from: '11:30', to: '12:15' }, { from: '12:30', to: '13:15' },
    { from: '13:20', to: '14:05' }, { from: '14:10', to: '14:55' },
];
const key = (dow: number, p: number): string => `${dow}-${p}`;

export function SchoolPage<T extends SchoolData>({ data, update }: { data: T; update: (fn: (d: T) => T) => void }) {
    const [dow, setDow] = useState(0);
    const periods = data.periods && data.periods.length ? data.periods : DEFAULT_PERIODS;
    const lessons = data.lessons ?? {};
    const setLesson = (p: number, patch: Partial<SchoolLesson>) => {
        update((d) => {
            const all = { ...(d.lessons ?? {}) };
            const k = key(dow, p);
            const cur = all[k] ?? { subject: '', klass: '' };
            const next = { ...cur, ...patch };
            if (!next.subject.trim() && !next.klass.trim() && !(next.room ?? '').trim()) delete all[k];
            else all[k] = next;
            return { ...d, lessons: all };
        });
    };
    const setPeriod = (p: number, patch: { from?: string; to?: string }) => {
        update((d) => {
            const list = (d.periods && d.periods.length ? d.periods : DEFAULT_PERIODS).map((x, i) => (i === p ? { ...x, ...patch } : x));
            return { ...d, periods: list };
        });
    };
    const addPeriod = () => update((d) => ({ ...d, periods: [...(d.periods && d.periods.length ? d.periods : DEFAULT_PERIODS), { from: '', to: '' }] }));
    const delPeriod = (p: number) => update((d) => {
        const list = (d.periods && d.periods.length ? d.periods : DEFAULT_PERIODS).filter((_, i) => i !== p);
        const all: Record<string, SchoolLesson> = {};
        Object.entries(d.lessons ?? {}).forEach(([k, v]) => {
            const [kd, kp] = k.split('-').map(Number);
            if (kd === dow && kp === p) return;
            if (kd === dow && kp > p) all[key(kd, kp - 1)] = v;
            else all[k] = v;
        });
        return { ...d, periods: list, lessons: all };
    });
    const filled = periods.filter((_, p) => lessons[key(dow, p)]).length;
    const filledLine = filled === 0 ? T('مفيش حصص في اليوم ده')
        : filled === 1 ? T('حصة واحدة في اليوم ده')
        : filled === 2 ? T('حصتين في اليوم ده')
        : filled <= 10 ? Tf('{v0} حصص في اليوم ده', { v0: String(filled) })
        : Tf('{v0} حصة في اليوم ده', { v0: String(filled) });
    return <div className="em-set2">
        <Header title={T('جدول المدرسة')} />
        <Group label={T('اليوم')} heading>
            <div className="ct-chips">{DAYS.map((d, i) => <button key={d} type="button" className={'ct-chip' + (dow === i ? ' is-on' : '')} onClick={() => setDow(i)}>{d}</button>)}</div>
            <Caption>{filledLine}</Caption>
        </Group>
        <Group label={T('الحصص')} heading>
            {periods.map((p, i) => {
                const l = lessons[key(dow, i)];
                return <div key={i} className="sc-row">
                    <div className="sc-head">
                        <b>{Tf('حصة {v0}', { v0: String(i + 1) })}</b>
                        <span className="sc-times">
                            <input className="em-input sc-time" dir="ltr" type="time" value={p.from} onChange={(e) => setPeriod(i, { from: e.target.value })} />
                            <input className="em-input sc-time" dir="ltr" type="time" value={p.to} onChange={(e) => setPeriod(i, { to: e.target.value })} />
                        </span>
                        <button type="button" className="em-icobtn" aria-label={T('احذف الحصة')} title={T('احذف الحصة')} onClick={() => delPeriod(i)}><Ic n="trash" s={16} /></button>
                    </div>
                    <div className="sc-fields">
                        <input className="em-input" placeholder={T('المادة')} value={l?.subject ?? ''} onChange={(e) => setLesson(i, { subject: e.target.value })} />
                        <input className="em-input" placeholder={T('الفصل')} value={l?.klass ?? ''} onChange={(e) => setLesson(i, { klass: e.target.value })} />
                        <input className="em-input sc-room" placeholder={T('القاعة')} value={l?.room ?? ''} onChange={(e) => setLesson(i, { room: e.target.value })} />
                    </div>
                </div>;
            })}
            <FileButton onClick={addPeriod}>{T('زود حصة')}</FileButton>
        </Group>
        <Caption>{T('الجدول ده للمدرسة بس — مجموعات الدروس الخصوصية ومواعيدها في الرئيسية.')}</Caption>
    </div>;
}

export function HomeSchoolCard() {
    return <a className="fd-home" href="#/school">
        <span className="fd-hw"><Ic n="clock" s={20} /><b>{T('جدول المدرسة')}</b>{T('حصص اليوم')}</span>
    </a>;
}
