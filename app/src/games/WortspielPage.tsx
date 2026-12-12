// ألعاب الصفوف جوه البرنامج (حروف ناقصة / كلمة على الصورة / اكتب جملة):
// نفس مسار صفحة ٤٨ — الملف بيتشغّل أوفلاين جوه iframe، والنتيجة بترجع postMessage وتتحفظ على الطالب.
import { useEffect, useMemo, useRef, useState } from 'react';
import raw from './wortspiel.html?raw';
import { Group, Caption } from '../kit';
import { T, Tf } from '../i18n';
import { GameRun, runsFor, saveRun, wrongLine } from './Hallo48Page';

type Stu = { id: string; name: string };
type Data = { students: Stu[] };
export type Mode = 'luecken' | 'bild' | 'satz';

const TITLES: Record<Mode, string> = {
    luecken: 'الحروف الناقصة',
    bild: 'اكتب الكلمة على الصورة',
    satz: 'اكتب جملة',
};

const CAPTIONS: Record<Mode, string> = {
    luecken: 'كلمة ناقصة حروف من درس الصف، والطالب يكتب الحروف الناقصة بالترتيب.',
    bild: 'صورة والطالب يكتب الكلمة الألمانية بتاعتها.',
    satz: 'كلمات مبعترة والطالب يكتب الجملة كاملة.',
};
void CAPTIONS;

export function WortspielPage({ mode, data, onSelect, selected }: { mode: Mode; data: Data; onSelect: (id: string) => void; selected: string }) {
    const [sid, setSid] = useState(selected || '');
    const [saved, setSaved] = useState<GameRun | null>(null);
    const [runs, setRuns] = useState<GameRun[]>(() => (selected ? runsFor(selected) : []));
    const frame = useRef<HTMLIFrameElement>(null);
    const students = useMemo(() => data.students.filter((s) => !!s.name), [data.students]);
    const doc = useMemo(() => raw.replace('"__MODE__"', JSON.stringify(mode)), [mode]);

    useEffect(() => {
        const onMsg = (e: MessageEvent) => {
            const d = e.data as { type?: string; game?: string; topic?: string; mode?: string; correct?: number; total?: number; wrong?: string[]; date?: string } | null;
            if (!d || d.type !== 'er4-game-result' || d.game !== mode) return;
            const st = students.find((s) => s.id === sid);
            if (!st) return; // من غير طالب مختار مفيش تسجيل — النتيجة تفضل على الشاشة بس
            const run: GameRun = {
                id: 'r' + Date.now().toString(36),
                studentId: st.id,
                studentName: st.name,
                game: mode,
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
    }, [mode, sid, students]);

    return <>
        <Group label={T(TITLES[mode])} heading>
            <div className="em-chipbar" aria-label={T('اختار الطالب')}>
                {students.map((s) => (
                    <button key={s.id} type="button" className={'em-min-chip' + (s.id === sid ? ' is-on' : '')} aria-pressed={s.id === sid} onClick={() => { setSid(s.id); onSelect(s.id); setRuns(runsFor(s.id)); setSaved(null); }}>{s.name}</button>
                ))}
            </div>
            {!sid ? <Caption>{T('لسه مختارش طالب — اللعبة شغالة، بس النتيجة مش هتتسجل.')}</Caption> : null}
            <iframe ref={frame} title={T(TITLES[mode])} srcDoc={doc} className="em-game-frame" sandbox="allow-scripts" />
            {saved ? <div className="em-item"><div className="em-item-main"><strong>{Tf('اتسجلت: {v0} من {v1}', { v0: saved.correct, v1: saved.total })}</strong><span className="em-item-sub">{saved.studentName}{saved.topic ? ' · ' + saved.topic : ''}{saved.wrong.length ? ' · ' + wrongLine(saved) : ''}</span></div></div> : null}
        </Group>
        {sid && runs.filter((r) => r.game === mode).length > 0 ? <Group label={T('نتايج اللعبة للطالب')} heading>
            {runs.filter((r) => r.game === mode).slice(0, 12).map((r) => (
                <div key={r.id} className="em-item"><div className="em-item-main"><strong><bdi dir="ltr">{r.correct + ' / ' + r.total}</bdi></strong><span className="em-item-sub">{r.date}{r.topic ? ' · ' + r.topic : ''}{r.wrong.length ? ' · ' + r.wrong.slice(0, 3).join(' · ') : ''}</span></div></div>
            ))}
        </Group> : null}
    </>;
}
