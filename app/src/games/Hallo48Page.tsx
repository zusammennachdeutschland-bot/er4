// لعبة صفحة ٤٨ (Hallo Deutsch · Seite 48) جوه البرنامج: نفس ملف اللعبة اللي على /g/hallo48،
// بيتشغّل أوفلاين جوه iframe، والنتيجة بتيجي منه كـobject منظّم (postMessage) وبتتحفظ على الطالب.
import { useEffect, useMemo, useRef, useState } from 'react';
import html from './hallo48.html?raw';
import { Group, Caption, Ic } from '../kit';
import { T, Tf } from '../i18n';
type Stu = { id: string; name: string };
type Data = { students: Stu[] };

export type GameRun = {
    id: string;
    studentId: string;
    studentName: string;
    game: string;
    topic: string;
    mode: string;
    correct: number;
    total: number;
    wrong: string[];
    date: string;
    at: number;
};

const RUNS_KEY = 'er4.games.v1';

export const loadRuns = (): GameRun[] => {
    try { const v = JSON.parse(localStorage.getItem(RUNS_KEY) || '[]'); return Array.isArray(v) ? (v as GameRun[]) : []; } catch { return []; }
};
export const saveRun = (r: GameRun) => {
    try { localStorage.setItem(RUNS_KEY, JSON.stringify([...loadRuns(), r].slice(-400))); } catch { /* التخزين مليان — مش مشكلة */ }
};
export const runsFor = (studentId: string, date?: string) =>
    loadRuns().filter((r) => r.studentId === studentId && (!date || r.date === date)).sort((a, b) => b.at - a.at);

// اسم اللعبة اللي بيتعرض في التقرير وملف الطالب.
export const GAME_NAMES: Record<string, string> = {
    hallo48: 'لعبة صفحة ٤٨',
    luecken: 'الحروف الناقصة',
    bild: 'اكتب الكلمة على الصورة',
    satz: 'اكتب جملة',
};
export const gameName = (id: string) => T(GAME_NAMES[id] ?? id);

// سطر «محتاج تدريب» في التقرير وملف الطالب. لعبة الجمل بتعدّ الجمل بصيغة عربية سليمة.
export const wrongLine = (r: GameRun): string => {
    if (r.game !== 'satz') return r.wrong.slice(0, 6).join(' · ');
    const n = r.wrong.length;
    return n === 1 ? T('جملة واحدة') : n === 2 ? T('جملتين') : Tf('{v0} جمل', { v0: n });
};

export function Hallo48Page({ data, onSelect, selected }: { data: Data; onSelect: (id: string) => void; selected: string }) {
    const [sid, setSid] = useState(selected || '');
    const [saved, setSaved] = useState<GameRun | null>(null);
    const [runs, setRuns] = useState<GameRun[]>(() => (selected ? runsFor(selected) : []));
    const frame = useRef<HTMLIFrameElement>(null);
    const students = useMemo(() => data.students.filter((s) => !!s.name), [data.students]);

    useEffect(() => {
        const onMsg = (e: MessageEvent) => {
            const d = e.data as { type?: string; game?: string; topic?: string; mode?: string; correct?: number; total?: number; wrong?: string[]; date?: string } | null;
            if (!d || d.type !== 'er4-game-result' || d.game !== 'hallo48') return;
            const st = students.find((s) => s.id === sid);
            if (!st) return; // من غير طالب مختار مفيش تسجيل — النتيجة تفضل على الشاشة بس
            const run: GameRun = {
                id: 'r' + Date.now().toString(36),
                studentId: st.id,
                studentName: st.name,
                game: 'hallo48',
                topic: String(d.topic ?? ''),
                mode: String(d.mode ?? 'solo'),
                correct: Number(d.correct ?? 0),
                total: Number(d.total ?? 0),
                wrong: Array.isArray(d.wrong) ? d.wrong.slice(0, 40).map(String) : [],
                date: String(d.date ?? new Date().toISOString().slice(0, 10)),
                at: Date.now(),
            };
            saveRun(run);
            setSaved(run);
            setRuns(runsFor(st.id));
        };
        window.addEventListener('message', onMsg);
        return () => window.removeEventListener('message', onMsg);
    }, [sid, students]);

    return <>
        <Group label={T('لعبة صفحة ٤٨')} heading>
            <Caption>{T('نفس اللعبة اللي على اللينك الخارجي، بتشتغل أوفلاين جوه البرنامج. اختار الطالب الأول عشان النتيجة تتسجل على اسمه.')}</Caption>
            <div className="em-chipbar" aria-label={T('اختار الطالب')}>
                {students.map((s) => (
                    <button key={s.id} type="button" className={'em-min-chip' + (s.id === sid ? ' is-on' : '')} aria-pressed={s.id === sid} onClick={() => { setSid(s.id); onSelect(s.id); setRuns(runsFor(s.id)); setSaved(null); }}>{s.name}</button>
                ))}
            </div>
            {!sid ? <Caption>{T('لسه مختارش طالب — اللعبة شغالة، بس النتيجة مش هتتسجل.')}</Caption> : null}
            <iframe ref={frame} title="Hallo Deutsch Seite 48" srcDoc={html} className="em-game-frame" sandbox="allow-scripts" />
            {saved ? <div className="em-item"><div className="em-item-main"><strong>{Tf('اتسجلت: {v0} من {v1}', { v0: saved.correct, v1: saved.total })}</strong><span className="em-item-sub">{saved.studentName}{saved.topic ? ' · ' + saved.topic : ''}{saved.wrong.length ? ' · ' + Tf('{v0} كلمة محتاجة تدريب', { v0: saved.wrong.length }) : ''}</span></div></div> : null}
        </Group>
        {sid && runs.length > 0 ? <Group label={T('نتايج اللعبة للطالب')} heading>
            {runs.slice(0, 12).map((r) => (
                <div key={r.id} className="em-item"><div className="em-item-main"><strong>{r.correct} / {r.total}</strong><span className="em-item-sub">{r.date}{r.topic ? ' · ' + r.topic : ''}{r.wrong.length ? ' · ' + r.wrong.slice(0, 4).join(' · ') : ''}</span></div></div>
            ))}
        </Group> : null}
    </>;
}
