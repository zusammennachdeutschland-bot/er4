// تاب الكورس: تطبيق Deutsch mit Emad جوه ER4. بيتحمّل من نفس أصل البرنامج عشان تخزينه وتقدمه يفضلوا شغالين، وبياخد هوية الطالب من ER4 قبل ما يشتغل.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileButton, Header, Ic } from './kit';
import { T } from './i18n';

const EMBED: string = import.meta.env.VITE_COURSE_URL ?? (import.meta.env.BASE_URL + 'course/embed.html');
const HOST_KEY = 'er4.course.host';
const AUDIO_BASE = import.meta.env.VITE_COURSE_AUDIO ?? 'https://dme-course.pages.dev/audio/';
// لينك درس واحد لبره: بيفتح الكورس على الدرس ده بس.
const LESSON_BASE = import.meta.env.VITE_LESSON_URL ?? 'https://dme-course.pages.dev/?lesson=';

type CourseStudent = { id: string; name: string };
export type CourseRec = { xp: number; lessons: number; checks: number; sets: number; last: string; at: number; exact: boolean };

/** الهوية والثيم اللي الكورس بيقراهم قبل app.js، من غير ما نلمس كوده. */
function hostObject(st?: CourseStudent) {
    const root = document.documentElement;
    const accent = getComputedStyle(root).getPropertyValue('--accent').trim();
    return {
        v: 1,
        studentId: st?.id ?? '',
        studentName: st?.name ?? '',
        hideIdentityUi: true,
        hideBrandBar: true,
        hideMenu: true,
        audioBase: AUDIO_BASE,
        theme: { theme: root.dataset.theme === 'dark' ? 'dark' : 'light', accent: accent || '#2563eb', fs: 'm', ff: 'sans' },
    };
}

/** من لقطة الكورس لسجل ER4. لو الكورس بيبعت stats بنستخدمها، وإلا بنعد اللي خلصه من bests. */
function recFrom(snap: unknown): CourseRec | null {
    const s = snap as { save?: { xp?: number; last?: string; bests?: Record<string, number> }; stats?: { xp?: number; lessons?: number; checks?: number; sets?: number; last?: string } } | null;
    if (!s || !s.save) return null;
    const at = Date.now();
    if (s.stats) return { xp: s.stats.xp ?? 0, lessons: s.stats.lessons ?? 0, checks: s.stats.checks ?? 0, sets: s.stats.sets ?? 0, last: s.stats.last ?? '', at, exact: true };
    const bests = s.save.bests ?? {};
    const done = Object.keys(bests).filter((k) => (bests[k] ?? 0) > 0).length;
    return { xp: s.save.xp ?? 0, lessons: done, checks: 0, sets: 0, last: s.save.last ?? '', at, exact: false };
}

const same = (a?: CourseRec, b?: CourseRec) => !!a && !!b && a.xp === b.xp && a.lessons === b.lessons && a.checks === b.checks && a.sets === b.sets && a.last === b.last && a.exact === b.exact;

export function CoursePage({ students, course, onCourse }: { students: CourseStudent[]; course?: Record<string, CourseRec>; onCourse: (sid: string, rec: CourseRec) => void }) {
    const st = students[0];
    const navigate = useNavigate();
    const [nonce, setNonce] = useState(0);
    const frame = useRef<HTMLIFrameElement | null>(null);
    const [lesson, setLesson] = useState<string | null>(null);
    const [dl, setDl] = useState<Record<string, 'busy' | 'done' | 'part'>>({});
    const [copied, setCopied] = useState(false);

    /** بيقرا تقدم الكورس ويحطه في سجل الطالب، مرة عند الفتح ومرة بعد كل درس. */
    const mirror = useCallback(() => {
        const w = frame.current?.contentWindow as (Window & { __er4CourseSnapshot?: () => unknown }) | null;
        if (!w || !st?.id || typeof w.__er4CourseSnapshot !== 'function') return;
        try {
            const rec = recFrom(w.__er4CourseSnapshot());
            if (rec && !same(rec, course?.[st.id])) onCourse(st.id, rec);
        } catch { /* الكورس لسه بيفتح */ }
    }, [st?.id, course, onCourse]);

    useEffect(() => {
        try { sessionStorage.setItem(HOST_KEY, JSON.stringify(hostObject(st))); } catch { /* ignore */ }
        setNonce((n) => n + 1);
    }, [st?.id, st?.name]);

    const onLoad = () => {
        const w = frame.current?.contentWindow;
        if (!w) return;
        w.addEventListener('er4-course-save', mirror);
        w.addEventListener('er4-course-screen', (e: Event) => {
            const d = (e as CustomEvent<{ screen?: string; lesson?: string | null }>).detail;
            setLesson(d?.lesson ? String(d.lesson) : null);
        });
        w.addEventListener('er4-cache-done', (e: Event) => {
            const d = (e as CustomEvent<{ lesson: string; ok: boolean }>).detail;
            if (d?.lesson) setDl((m) => ({ ...m, [d.lesson]: d.ok ? 'done' : 'part' }));
        });
        setTimeout(mirror, 1500);
    };

    /** تنزيل صوت الدرس المفتوح للتشغيل بدون نت، عن طريق رسالة للكورس. */
    const download = () => {
        const w = frame.current?.contentWindow;
        if (!w || !lesson) return;
        setDl((m) => ({ ...m, [lesson]: 'busy' }));
        w.postMessage({ t: 'er4-cache', lesson }, '*');
    };

    /** لينك الدرس المفتوح: بيتنسخ عشان يبعته لأي حد، واللي يفتحه يشوف الدرس ده بس. */
    const shareLesson = async () => {
        if (!lesson) return;
        const url = LESSON_BASE + encodeURIComponent(lesson);
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
    };

    /** بنبعت للكورس أمر فتح شاشة جوه الإطار، بدل ما نلمس الـDOM بتاعه. */
    const open = (screen: 'settings' | 'levels') => {
        const w = frame.current?.contentWindow;
        if (!w) return;
        w.postMessage({ t: 'er4-open', screen }, '*');
    };

    if (!st) return <div className="cr-page">
        <Header title={T('الكورس')} />
        <div className="cr-empty"><FileButton variant="primary" onClick={() => navigate('/students')}>{T('ضيف طالب')}</FileButton></div>
    </div>;

    const dstate = lesson ? dl[lesson] : undefined;
    return <div className="cr-page">
        <div className="cr-head">
            <Header title={T('الكورس')} />
            <div className="cr-acts">
                {lesson ? <button type="button" className="cr-act" disabled={dstate === 'busy'} onClick={download}><Ic n="down" s={18} />{dstate === 'busy' ? '...' : dstate === 'done' ? T('✓ اتنزّل') : T('نزّل الدرس')}</button> : null}
                {lesson ? <button type="button" className="cr-act" onClick={() => void shareLesson()}><Ic n="link" s={18} />{copied ? T('✓ اتنسخ') : T('لينك الدرس')}</button> : null}
                <button type="button" className="cr-act" onClick={() => open('levels')}><Ic n="chart" s={18} />{T('المستوى')}</button>
                <button type="button" className="cr-act" onClick={() => open('settings')}><Ic n="gear" s={18} />{T('إعدادات الكورس')}</button>
            </div>
        </div>
        <div className="cr-frame">
            <iframe key={nonce} ref={frame} className="cr-if" src={EMBED} title={T('الكورس')} allow="autoplay; fullscreen" onLoad={onLoad} />
        </div>
    </div>;
}
